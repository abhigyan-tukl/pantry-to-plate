import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, covers, alsoNeeded, splitPantryText, minutesFromText } from '../lib/pantry.js';

test('normalize strips descriptors, plurals and aliases', () => {
  assert.equal(normalize('2 Fresh Tomatoes'), 'tomato');
  assert.equal(normalize('Eggs'), 'egg');
  assert.equal(normalize('cooked rice'), 'rice');
  assert.equal(normalize('Capsicum'), 'bell pepper');
  assert.equal(normalize('Cilantro'), 'coriander');
  assert.equal(normalize('Curd'), 'yogurt');
  assert.equal(normalize('spinach leaves'), 'spinach leaf');
});

test('covers: same thing in different words', () => {
  assert.ok(covers('eggs', 'egg'));
  assert.ok(covers('oil', 'olive oil'));
  assert.ok(covers('olive oil', 'oil'));
  assert.ok(covers('rice', 'basmati rice'));
  assert.ok(covers('chicken', 'chicken breast'));
  assert.ok(covers('garlic', 'garlic cloves'));
  assert.ok(covers('spinach', 'spinach leaves'));
  assert.ok(covers('capsicum', 'bell pepper'));
});

test('covers: different things stay different', () => {
  assert.ok(!covers('rice', 'rice vinegar'));
  assert.ok(!covers('chicken', 'chicken stock'));
  assert.ok(!covers('egg', 'eggplant'));
  assert.ok(!covers('pepper', 'peppermint'));
  assert.ok(!covers('', 'salt'));
});

test('alsoNeeded lists only what the pantry lacks, once, never water', () => {
  const pantry = ['cooked rice', 'eggs', 'spinach'];
  const recipe = ['rice', 'egg', 'spinach leaves', 'oil', 'cumin seeds', 'salt', 'water', 'Salt'];
  assert.deepEqual(alsoNeeded(recipe, pantry), ['oil', 'cumin seeds', 'salt']);
});

test('alsoNeeded with a full pantry is empty', () => {
  assert.deepEqual(alsoNeeded(['pasta', 'olive oil', 'garlic cloves'], ['pasta', 'oil', 'garlic']), []);
});

test('splitPantryText fallback', () => {
  const items = splitPantryText('I have cooked rice, eggs and spinach. I have 25 minutes.');
  assert.deepEqual(items, ['cooked rice', 'eggs', 'spinach']);
});

test('minutesFromText', () => {
  assert.equal(minutesFromText('I have 25 minutes'), 25);
  assert.equal(minutesFromText('about 1 hour'), 60);
  assert.equal(minutesFromText('no time given'), null);
});

import { notUsed, servingsFromText } from '../lib/pantry.js';

test('amounts and units do not break matching', () => {
  assert.ok(covers('200 g paneer', 'paneer'));
  assert.ok(covers('4 eggs', 'egg'));
  assert.ok(covers('2 cups rice', 'basmati rice'));
});

test('notUsed lists pantry items the recipe left out', () => {
  assert.deepEqual(notUsed(['rice', 'eggs', 'amla', 'coconut'], ['rice', 'egg', 'oil']), ['amla', 'coconut']);
});

test('servingsFromText reads people counts', () => {
  assert.equal(servingsFromText('cooking for 4 tonight'), 4);
  assert.equal(servingsFromText('we are 3 people'), 3);
  assert.equal(servingsFromText('family of 5'), 5);
  assert.equal(servingsFromText('I have 25 minutes'), null);
});

test('basic split leaves out people counts', () => {
  assert.deepEqual(
    splitPantryText('rice, 6 eggs, amla, onion. Cooking for 4, 30 minutes'),
    ['rice', '6 eggs', 'amla', 'onion'],
  );
});
