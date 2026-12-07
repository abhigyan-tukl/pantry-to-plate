import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanIngredient } from '../lib/ingredients.js';

const line = (i) => {
  const c = cleanIngredient(i);
  return [c.quantity, c.name].filter(Boolean).join(' ') + (c.prep ? `, ${c.prep}` : '');
};

test('the messy lines from testing come out clean', () => {
  assert.equal(line({ quantity: '4 medium, sliced', name: '4 onions', prep: '' }), '4 medium onions, sliced');
  assert.equal(line({ quantity: '2 cloves, minced', name: '2 garlic', prep: '' }), '2 cloves garlic, minced');
  assert.equal(line({ quantity: '100 g, thinly sliced', name: '100 g chicken', prep: '' }), '100 g chicken, thinly sliced');
  assert.equal(line({ quantity: '2, beaten', name: '2 eggs', prep: '' }), '2 eggs, beaten');
  assert.equal(line({ quantity: '200 g, for serving', name: '200 g cooked rice', prep: '' }), '200 g cooked rice, for serving');
  assert.equal(line({ quantity: '100 g chicken breast, diced', name: '100 g chicken', prep: '' }), '100 g chicken, diced');
  assert.equal(line({ quantity: '200 g cooked rice', name: 'cooked rice', prep: '' }), '200 g cooked rice');
  assert.equal(line({ quantity: '2 cloves', name: 'garlic (2 cloves)', prep: 'minced' }), '2 cloves garlic, minced');
});

test('clean lines stay as they are', () => {
  assert.equal(line({ quantity: '2 tbsp', name: 'oil', prep: '' }), '2 tbsp oil');
  assert.equal(line({ quantity: '½ tsp', name: 'turmeric', prep: '' }), '½ tsp turmeric');
  assert.equal(line({ quantity: '2 large', name: 'eggs', prep: 'beaten' }), '2 large eggs, beaten');
});

test('"to taste" goes after the name', () => {
  assert.equal(line({ quantity: 'to taste', name: 'salt', prep: '' }), 'salt, to taste');
  assert.equal(line({ quantity: 'as needed', name: 'coriander', prep: 'chopped' }), 'coriander, as needed, chopped');
});
