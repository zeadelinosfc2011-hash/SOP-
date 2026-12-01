export function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchesSearchText(recordText, query) {
  const haystack = normalizeSearchText(recordText);
  const terms = normalizeSearchText(query).split(" ").filter(Boolean);
  return terms.length > 0 && terms.every(term => haystack.includes(term));
}

export function formatSearchDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  if (!seconds) return "0s";
  const parts = [];
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60);
  if (minutes) parts.push(`${minutes}min`);
  if (hours) parts.push(`${hours}h ${Math.floor(seconds % 3600 / 60)}min`);
  parts.push(`${seconds}s`);
  return [...new Set(parts)].join(" ");
}

export function buildSearchExcerpt(value, query, maxLength = 150) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const normalized = normalizeSearchText(text);
  const term = normalizeSearchText(query).split(" ").find(Boolean);
  const index = term ? normalized.indexOf(term) : -1;
  const start = Math.max(0, Math.min(index < 0 ? 0 : index - Math.floor(maxLength / 3), text.length - maxLength));
  const prefix = start > 0 ? "…" : "";
  const suffix = start + maxLength - prefix.length < text.length ? "…" : "";
  const budget = Math.max(0, maxLength - prefix.length - suffix.length);
  return prefix + text.slice(start, start + budget).trim() + suffix;
}
