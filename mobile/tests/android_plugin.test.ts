/// <reference types="node" />
// #20, раунд 2: вставка плагина withImmersiveNavigationBar в MainActivity.kt (шаблон Expo SDK 58).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const plugin = require('../plugins/withImmersiveNavigationBar.js') as { apply: (s: string) => string; MARK: string };

const TEMPLATE = `package kz.nomadmechanics.dev

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(R.style.AppTheme);
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

test('плагин: режим свайпа и скрытие — сразу после super.onCreate и при возврате фокуса окну', () => {
  const out = plugin.apply(TEMPLATE);
  for (const i of ['import androidx.core.view.WindowCompat', 'import androidx.core.view.WindowInsetsCompat', 'import androidx.core.view.WindowInsetsControllerCompat'])
    assert.ok(out.includes(i), i);
  assert.match(out, /systemBarsBehavior = WindowInsetsControllerCompat\.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE\n\s+hide\(WindowInsetsCompat\.Type\.navigationBars\(\)\)/);
  assert.match(out, /super\.onCreate\(null\)\n\s+nomadHideNavigationBar\(\)/);
  assert.match(out, /override fun onWindowFocusChanged\(hasFocus: Boolean\) \{\n\s+super\.onWindowFocusChanged\(hasFocus\)\n\s+if \(hasFocus\) nomadHideNavigationBar\(\)/);
  assert.ok(!out.includes('statusBars'), 'строка состояния не трогается');
  // импорты — до объявления класса, методы — внутри класса
  assert.ok(out.indexOf('import androidx.core.view.WindowCompat') < out.indexOf('class MainActivity'));
  assert.ok(out.indexOf('private fun nomadHideNavigationBar') > out.indexOf('class MainActivity'));
});

test('плагин: повторный prebuild не дублирует вставку', () => {
  const once = plugin.apply(TEMPLATE);
  assert.equal(plugin.apply(once), once);
  assert.equal(once.split('override fun onWindowFocusChanged').length, 2);
});

test('плагин: неожиданный шаблон — явная ошибка вместо тихого пропуска', () => {
  assert.throws(() => plugin.apply(TEMPLATE.replace('super.onCreate(null)', 'super.onCreate(x)')), /super\.onCreate not found/);
  assert.throws(() => plugin.apply('class Foo {}'), /imports not found/);
});
