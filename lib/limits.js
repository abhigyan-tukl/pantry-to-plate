import { tidyItem } from './pantry.js';
// Shared limits and a light, best-effort rate limit per server instance.

export const CUISINES = ['Indian', 'Italian', 'Mexican', 'Chinese', 'Thai', 'Mediterranean', 'Middle Eastern', 'American'];
export const MAX_TEXT = 600;
export const MAX_ITEMS = 25;
export const MAX_ITEM_LEN = 40;
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 240;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const hits = new Map();

export function rateLimited(request) {
  const ip = (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

export function cleanItems(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const item = tidyItem(raw.replace(/\s+/g, ' ').trim().toLowerCase()).slice(0, MAX_ITEM_LEN);
    if (item.length < 2 || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

export function cleanMinutes(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(n)));
}

export function cleanCuisines(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((c) => CUISINES.includes(c)))].slice(0, 2);
}

export function cleanServings(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(12, Math.max(1, Math.round(n)));
}
