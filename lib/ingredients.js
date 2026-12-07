// Safety net for ingredient lines: name without amounts or brackets, quantity
// without the name or preparation, so a line reads "2 cloves garlic, minced".
const AMOUNT = /^(?:about\s+)?[\d½¼¾⅓⅔.,/\s-]+(?:\s*(?:g|gm|gms|grams?|kg|ml|l|litres?|liters?|tbsp|tsp|cups?|cloves?|pieces?|pcs?|medium|large|small|whole|pinch|handful|bunch|slices?|cans?)\b)*\s*(?:of\s+)?/i;

export function cleanIngredient(i) {
  let name = String(i?.name || '').replace(/\(.*?\)/g, ' ').replace(AMOUNT, '').replace(/\s+/g, ' ').trim();
  let quantity = String(i?.quantity || '').trim();
  let prep = String(i?.prep || '').trim();
  // "2 cloves, minced" -> quantity "2 cloves", prep "minced"
  const comma = quantity.indexOf(',');
  if (comma !== -1) {
    prep = prep || quantity.slice(comma + 1).trim();
    quantity = quantity.slice(0, comma).trim();
  }
  // "100 g chicken breast" -> keep "100 g"; the name already says chicken
  const words = name.toLowerCase().split(' ').filter(Boolean);
  if (words.length) {
    const qWords = quantity.split(' ');
    const cut = qWords.findIndex((w) => words.includes(w.toLowerCase().replace(/[^a-z]/g, '')) || words.includes(w.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '')));
    if (cut > 0) quantity = qWords.slice(0, cut).join(' ');
  }
  // "to taste salt" -> "salt, to taste"
  if (/^(to taste|as needed|as required|as per taste|optional|for garnish|for serving|a little|some)$/i.test(quantity)) {
    prep = prep ? `${quantity}, ${prep}` : quantity;
    quantity = '';
  }
  if (!name) name = String(i?.name || '').trim();
  return { quantity: quantity.slice(0, 30), name: name.slice(0, 50), prep: prep.slice(0, 40) };
}

