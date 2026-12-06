import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGE_TABLE, MESSAGE_KEYS, LANGS, t } from '../js/i18n.js';

test('all 20 languages have exactly the same keys', () => {
  assert.equal(LANGS.length, 20);
  const enKeys = Object.keys(MESSAGE_TABLE.en).sort();
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(MESSAGE_TABLE[lang]).sort(), enKeys, lang);
  }
});

test('every key has a non-empty value in all 20 languages', () => {
  for (const lang of LANGS) {
    for (const key of MESSAGE_KEYS) {
      assert.ok(String(MESSAGE_TABLE[lang][key]).trim().length > 0, `${lang}.${key}`);
    }
  }
});

test('default language is English and placeholders are filled', () => {
  assert.equal(t('connectBtn'), 'Connect & Continue');
  assert.equal(t('errGeneric', { status: 500 }), 'GitHub error 500');
});
