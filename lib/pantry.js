// Pantry matching: decides, in plain code, which recipe ingredients the user
// already has and which are "Also needed". The AI writes recipes; this file
// checks them, so a missing ingredient is never left to the model to mention.

const DESCRIPTORS = new Set([
  'fresh', 'chopped', 'diced', 'sliced', 'minced', 'grated', 'cooked', 'leftover',
  'raw', 'dried', 'frozen', 'large', 'small', 'medium', 'whole', 'boneless',
  'skinless', 'ripe', 'finely', 'roughly', 'some', 'a', 'an', 'the', 'of', 'few',
  'handful', 'handfuls', 'bunch', 'pinch', 'organic', 'plain', 'unsalted', 'salted',
  'canned', 'tinned', 'boiled', 'peeled', 'crushed', 'ground', 'shredded', 'optional',
  // units and amounts people type ("200 g paneer", "2 cups rice", "1 pack tofu")
  'g', 'gm', 'gms', 'gram', 'kg', 'kilo', 'ml', 'l', 'litre', 'liter', 'cup', 'tbsp', 'tsp',
  'tablespoon', 'teaspoon', 'pack', 'packet', 'can', 'tin', 'pc', 'pcs', 'x', 'about', 'around',
  'half', 'one', 'two', 'three', 'four', 'five', 'six', 'dozen', 'bag', 'bowl', 'box',
]);

// Words that name a part or form of something the user may list on its own:
// "chicken" covers "chicken breast", "garlic" covers "garlic cloves".
const PARTS = new Set([
  'breast', 'thigh', 'fillet', 'leg', 'wing', 'drumstick', 'piece', 'cube',
  'slice', 'leaf', 'clove', 'floret', 'stalk', 'sprig', 'wedge', 'strip', 'chunk',
]);

const ALIASES = {
  capsicum: 'bell pepper',
  cilantro: 'coriander',
  'coriander leaf': 'coriander',
  scallion: 'spring onion',
  'green onion': 'spring onion',
  curd: 'yogurt',
  yoghurt: 'yogurt',
  aubergine: 'eggplant',
  brinjal: 'eggplant',
  courgette: 'zucchini',
  garbanzo: 'chickpea',
  'garbanzo bean': 'chickpea',
  chana: 'chickpea',
  mince: 'minced meat',
  prawn: 'shrimp',
  'all purpose flour': 'flour',
  maida: 'flour',
  atta: 'whole wheat flour',
};

// Never shown as "Also needed".
const ALWAYS_AVAILABLE = new Set(['water', 'ice', 'hot water', 'cold water', 'boiling water']);

const IRREGULAR = { leaves: 'leaf', halves: 'half', loaves: 'loaf', knives: 'knife' };

function singular(word) {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.endsWith('oes')) return word.slice(0, -2);
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.endsWith('ches') || word.endsWith('shes')) return word.slice(0, -2);
  if (word.endsWith('ss') || word.endsWith('us')) return word;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function normalize(name) {
  if (typeof name !== 'string') return '';
  const words = name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !DESCRIPTORS.has(w))
    .map(singular)
    .filter((w) => !DESCRIPTORS.has(w));
  const joined = words.join(' ');
  return ALIASES[joined] || joined;
}

function words(n) {
  return n.split(' ').filter(Boolean);
}

// True when a pantry item covers a recipe ingredient.
export function covers(pantryItem, recipeIngredient) {
  const p = normalize(pantryItem);
  const r = normalize(recipeIngredient);
  if (!p || !r) return false;
  if (p === r) return true;

  const pw = words(p);
  const rw = words(r);
  const [short, long] = pw.length <= rw.length ? [pw, rw] : [rw, pw];
  if (short.length === long.length) return false;
  const allIn = short.every((w) => long.includes(w));
  if (!allIn) return false;

  // Same head noun: "oil" ~ "olive oil", "rice" ~ "basmati rice".
  if (short[short.length - 1] === long[long.length - 1]) return true;

  // A part of the same thing: "chicken" ~ "chicken breast", "garlic" ~ "garlic clove".
  const lastLong = long[long.length - 1];
  if (PARTS.has(lastLong) && short[short.length - 1] === long[long.length - 2]) return true;

  // Otherwise different things: "rice" is not "rice vinegar", "chicken" is not "chicken stock".
  return false;
}

export function alsoNeeded(recipeIngredientNames, pantryItems) {
  const missing = [];
  const seen = new Set();
  for (const name of recipeIngredientNames) {
    const n = normalize(name);
    if (!n || ALWAYS_AVAILABLE.has(n) || seen.has(n)) continue;
    seen.add(n);
    const have = pantryItems.some((p) => covers(p, name));
    if (!have) missing.push(name.trim());
  }
  return missing;
}

// Fallback when the parse service is unavailable: split free text into items.
export function splitPantryText(text) {
  if (typeof text !== 'string') return [];
  const cleaned = text
    .replace(/\b(cooking|cook)\s+for\s+\d{1,2}\b|\bfor\s+\d{1,2}\s*(people|persons|person|of us|pax)?\b|\b(serves?|feeds?)\s+\d{1,2}\b|\bfamily of\s+\d{1,2}\b|\b\d{1,2}\s*(people|persons|servings|portions|adults)\b/gi, ',')
    .replace(/\bi (have|got)\b/gi, ',')
    .replace(/\b\d+\s*(min|mins|minutes|hours?)\b/gi, ',')
    .replace(/\b(and|plus|also|some|left ?over|in the (fridge|pantry))\b/gi, ',');
  const items = cleaned
    .split(/[,.;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length <= 40);
  const out = [];
  const seen = new Set();
  for (const item of items) {
    const key = normalize(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(item.toLowerCase());
    }
  }
  return out.slice(0, 25);
}

export function minutesFromText(text) {
  if (typeof text !== 'string') return null;
  const m = text.match(/(\d{1,3})\s*(min|mins|minutes)\b/i);
  if (m) return Number(m[1]);
  const h = text.match(/(\d(?:\.\d)?)\s*(hour|hours|hr|hrs)\b/i);
  if (h) return Math.round(Number(h[1]) * 60);
  return null;
}

// Pantry items the recipe does not use, shown as "Not used" so people see the
// app left them out on purpose.
export function notUsed(pantryItems, recipeIngredientNames) {
  return pantryItems.filter((p) => !recipeIngredientNames.some((r) => covers(p, r)));
}

export function servingsFromText(text) {
  if (typeof text !== 'string') return null;
  const m =
    text.match(/\b(?:for|feed|feeds|serve|serves)\s+(\d{1,2})\b/i) ||
    text.match(/\b(\d{1,2})\s*(?:people|persons|person|servings|portions|adults|of us|pax)\b/i) ||
    text.match(/\bfamily of\s+(\d{1,2})\b/i);
  return m ? Number(m[1]) : null;
}
