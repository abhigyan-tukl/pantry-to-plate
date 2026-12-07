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
    .replace(/\b(half|quarter)\s+(of\s+)?(an?\s+)?hour\b|\b(an?|one|two|\d+(\.\d)?)\s*(hours?|hrs?)\b|\b(\d+|ten|fifteen|twenty|thirty|forty|fifty|sixty)\s*(min|mins|minutes)\b/gi, ',')
    .replace(/\b(just me|only me|for me|for myself|me and my \w+|two of us|the two of us|for two|for three|for four|for five|for six)\b/gi, ',')
    .replace(/\b(i have|i've got|i got|we have|time|about|around|only|left|in the fridge|in the pantry|tonight|today)\b/gi, ',')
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
      out.push(tidyItem(item.toLowerCase()));
    }
  }
  return out.slice(0, 25);
}

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fortyfive: 45,
  fifty: 50, sixty: 60, ninety: 90, a: 1, an: 1, couple: 2, few: 3,
};
const NUM = '(\\d{1,3}(?:\\.\\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty-five|fortyfive|forty|fifty|sixty|ninety|an?)';

function toNumber(token) {
  if (token == null) return null;
  const t = String(token).toLowerCase();
  if (/^\d/.test(t)) return Number(t);
  return NUMBER_WORDS[t] ?? null;
}

export function minutesFromText(text) {
  if (typeof text !== 'string') return null;
  const t = text.toLowerCase();
  if (/\b(an?|one)\s+hour\s+and\s+(a\s+)?half\b|\b1\.5\s*(hours?|hrs?)\b|\bhour and a half\b/.test(t)) return 90;
  if (/\bhalf\s+(an?\s+)?hour\b/.test(t)) return 30;
  if (/\bquarter\s+(of\s+)?(an?\s+)?hour\b/.test(t)) return 15;
  if (/\bthree\s+quarters?\s+(of\s+)?(an?\s+)?hour\b/.test(t)) return 45;
  let m = t.match(new RegExp(NUM + '\\s*(?:-|to)?\\s*(?:min|mins|minute|minutes)\\b'));
  if (m) return toNumber(m[1]);
  m = t.match(new RegExp(NUM + '\\s*(?:hour|hours|hr|hrs)\\b'));
  if (m) {
    const n = toNumber(m[1]);
    return n ? Math.round(n * 60) : null;
  }
  return null;
}

// Pantry items the recipe does not use, shown as "Not used" so people see the
// app left them out on purpose.
export function notUsed(pantryItems, recipeIngredientNames) {
  return pantryItems.filter((p) => !recipeIngredientNames.some((r) => covers(p, r)));
}

export function servingsFromText(text) {
  if (typeof text !== 'string') return null;
  const t = text.toLowerCase();
  if (/\b(just me|only me|for me|for myself|just myself|cooking alone|by myself)\b/.test(t)) return 1;
  if (/\b(me and my|my (wife|husband|partner|girlfriend|boyfriend) and (i|me)|the two of us|two of us|for us two|for a couple|for two)\b/.test(t)) {
    const kids = t.match(new RegExp(NUM + '\\s*(?:kids|children|child|kid)\\b'));
    if (kids && /\b(me and my|and (i|me))\b/.test(t)) return 2 + (toNumber(kids[1]) || 0);
    return 2;
  }
  const patterns = [
    new RegExp('\\bfamily of\\s+' + NUM + '\\b'),
    new RegExp('\\b(?:for|feed|feeds|serve|serves|cooking for|cook for)\\s+' + NUM + '(?:\\s*(?:people|persons|person|adults|guests|of us|pax))?\\b'),
    new RegExp('\\b' + NUM + '\\s*(?:people|persons|person|servings|portions|adults|guests|of us|pax)\\b'),
    new RegExp('\\bwe are\\s+' + NUM + '\\b'),
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const n = toNumber(m[1]);
      if (n && n <= 12 && !/^an?$/.test(m[1])) return n;
    }
  }
  return null;
}

// "100g chicken 100 gms" -> "100 g chicken": drop an amount repeated in one item.
export function tidyItem(item) {
  if (typeof item !== 'string') return item;
  let t = item.replace(/\s+/g, ' ').trim();
  const nums = t.match(/\d+(?:\.\d+)?/g) || [];
  for (const n of new Set(nums)) {
    if (nums.filter((x) => x === n).length > 1) {
      const unit = '(?:\\s*(?:g|gm|gms|grams?|kg|kgs|ml|l|litres?|liters?|pcs?|pieces?|cups?|tbsp|tsp))?';
      const re = new RegExp('\\s*\\b' + n.replace('.', '\\.') + unit + '\\b\\s*$', 'i');
      const shorter = t.replace(re, '').trim();
      if (shorter && shorter !== t) t = shorter;
    }
  }
  return t.replace(/(\d)(g|kg|ml|gm|gms)\b/gi, '$1 $2');
}
