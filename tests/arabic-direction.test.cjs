'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../dist/i18n.js');

test('Arabic display isolates Latin names, times, and complete numeric runs', () => {
  assert.equal(i18n.display('ar','metroClosed',{rail:'Exhibition GO'}),
    'محطة \u2066Exhibition GO\u2069 مغلقة');
  assert.equal(i18n.isolate('ar','22:25:11'),'\u206622:25:11\u2069');
  assert.equal(i18n.isolate('ar','5 / 2 / 1'),'\u20665 / 2 / 1\u2069');
  assert.equal(i18n.display('ar','metreRange',{range:'237–1,221'}),
    '\u2066237–1,221\u2069 م');
  assert.equal(i18n.isolate('ar','البوابة الشرقية'),'\u2067البوابة الشرقية\u2069');
});

test('Editable Arabic prompts and non-Arabic display retain ordinary text', () => {
  const params={site:'Exhibition Place',rail:'Exhibition GO'};
  assert.doesNotMatch(i18n.message('ar','scenarioSample',params),/[\u2066-\u2069]/u);
  for(const lang of Object.keys(i18n.names).filter(lang=>lang!=='ar')){
    assert.equal(i18n.display(lang,'metroClosed',params),i18n.message(lang,'metroClosed',params));
  }
});
