import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSearchText, matchesSearchText, formatSearchDuration, buildSearchExcerpt } from "../js/global-search-utils.mjs";

test("normalizes accents, case and repeated whitespace", () => {
  assert.equal(normalizeSearchText("  Revisão   ESPAÇADA  "), "revisao espacada");
});

test("matches every query term across indexed record text", () => {
  assert.equal(matchesSearchText("Matemática · Funções · 90 minutos", "matematica 90"), true);
  assert.equal(matchesSearchText("Matemática · Funções · 90 minutos", "matematica física"), false);
});

test("formats study durations into searchable time units", () => {
  assert.equal(formatSearchDuration(5400), "90min 1h 30min 5400s");
  assert.equal(formatSearchDuration(45), "45s");
});

test("builds a bounded excerpt around a matching term", () => {
  const excerpt = buildSearchExcerpt("Introdução extensa sobre funções quadráticas e suas aplicações.", "quadraticas", 34);
  assert.match(excerpt, /quadráticas/i);
  assert.ok(excerpt.length <= 34);
});
