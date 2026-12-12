/// <reference types="node" />
// #22: когда показывать микротизер первого открытия.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { deepLinkTarget, teaserMode } from '../src/core/teaser';

const clean = { seen: false, existingInstall: false, initialUrl: null, reduceMotion: false };

test('тизер: чистая установка — анимация; «уменьшить движение» — статичный кадр', () => {
  assert.equal(teaserMode(clean), 'animated');
  assert.equal(teaserMode({ ...clean, reduceMotion: true }), 'static');
});

test('тизер: повторные запуски и обновление поверх прежней версии — сразу в приложение', () => {
  assert.equal(teaserMode({ ...clean, seen: true }), 'skip');
  assert.equal(teaserMode({ ...clean, existingInstall: true }), 'skip');
  assert.equal(teaserMode({ ...clean, seen: true, reduceMotion: true }), 'skip');
});

test('тизер: открытие по ссылке (например, сразу в SOS) не задерживается', () => {
  assert.equal(teaserMode({ ...clean, initialUrl: 'nomadmechanics://rider/new' }), 'skip');
  assert.equal(teaserMode({ ...clean, initialUrl: 'nomadmechanics://' }), 'animated');
  assert.equal(teaserMode({ ...clean, initialUrl: 'nomadmechanics:///' }), 'animated');
  assert.equal(deepLinkTarget('nomadmechanics://rider/sos/abc?x=1'), 'rider/sos/abc');
  assert.equal(deepLinkTarget('http://localhost:8081/'), '');
  assert.equal(deepLinkTarget('http://localhost:8081/rider/new'), 'rider/new');
  assert.equal(deepLinkTarget(null), '');
});
