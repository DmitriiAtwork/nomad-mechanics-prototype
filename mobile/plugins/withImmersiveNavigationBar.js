// #20, раунд 2: скрытая панель навигации Android с режимом «показ по свайпу и автоскрытие».
//
// Где терялся режим временного показа (по исходникам SDK 58, раунд 2):
// 1) expo-navigation-bar скрывает панель из темы в onCreate (NavigationBarReactActivityLifecycleListener)
//    БЕЗ systemBarsBehavior — до вызова из JS окно живёт с BEHAVIOR_DEFAULT: панель, вызванная свайпом,
//    остаётся на экране. Режим «по свайпу» ставит только JS-вызов setHidden, а его ошибка глушится (.catch(() => {})).
// 2) JS-обёртка NavigationBar.setHidden не вызывает натив, если значение не изменилось, поэтому повторное
//    скрытие из JS при возврате из фона (раунд 1) фактически ничего не делало.
//
// Исправление — в нативном слое, не зависящем от JS: MainActivity задаёт режим
// BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE и скрывает navigationBars() сразу после super.onCreate и каждый раз,
// когда окно получает фокус (запуск, возврат из фона, закрытие системного диалога). Строку состояния не трогает.
const { withMainActivity } = require('expo/config-plugins');

const MARK = 'nomad:immersive-navigation-bar';
const IMPORTS = [
  'import androidx.core.view.WindowCompat',
  'import androidx.core.view.WindowInsetsCompat',
  'import androidx.core.view.WindowInsetsControllerCompat',
];
const METHODS = `
  // ${MARK} (#20): панель навигации скрыта, показ по свайпу снизу — временный, с автоскрытием
  private fun nomadHideNavigationBar() {
    WindowCompat.getInsetsController(window, window.decorView).apply {
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      hide(WindowInsetsCompat.Type.navigationBars())
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) nomadHideNavigationBar()
  }
`;

function apply(src) {
  if (src.includes(MARK)) return src;
  let out = src;
  const lastImport = out.lastIndexOf('\nimport ');
  if (lastImport < 0) throw new Error(`${MARK}: imports not found in MainActivity`);
  const eol = out.indexOf('\n', lastImport + 1);
  const missing = IMPORTS.filter((i) => !out.includes(i));
  out = out.slice(0, eol + 1) + missing.map((i) => i + '\n').join('') + out.slice(eol + 1);
  const superCall = /super\.onCreate\((null|savedInstanceState)\)\n/;
  if (!superCall.test(out)) throw new Error(`${MARK}: super.onCreate not found in MainActivity`);
  out = out.replace(superCall, (m) => `${m}    nomadHideNavigationBar() // ${MARK}\n`);
  const cls = out.indexOf('class MainActivity');
  const brace = out.indexOf('{', cls);
  if (cls < 0 || brace < 0) throw new Error(`${MARK}: class MainActivity not found`);
  out = out.slice(0, brace + 1) + METHODS + out.slice(brace + 1);
  return out;
}

module.exports = function withImmersiveNavigationBar(config) {
  return withMainActivity(config, (c) => {
    if (c.modResults.language !== 'kt') throw new Error(`${MARK}: expected Kotlin MainActivity`);
    c.modResults.contents = apply(c.modResults.contents);
    return c;
  });
};
module.exports.apply = apply;
module.exports.MARK = MARK;
