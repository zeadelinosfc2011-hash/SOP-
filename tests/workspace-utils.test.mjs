import test from "node:test";
import assert from "node:assert/strict";
import { escapeHTML, formatBRL, localDateTimeInput, parseAmount } from "../js/modules/workspace-utils.mjs";

test("escapeHTML neutralizes markup characters", () => {
  assert.equal(escapeHTML('<script x="1">'), '&lt;script x=&quot;1&quot;&gt;');
});
test("parseAmount accepts Brazilian decimal input and rejects invalid or non-positive values", () => {
  assert.equal(parseAmount("1.234,56"), 1234.56);
  assert.equal(parseAmount("0"), null);
  assert.equal(parseAmount("abc"), null);
});
test("localDateTimeInput returns an empty value for invalid dates", () => {
  assert.equal(localDateTimeInput("not-a-date"), "");
  assert.equal(localDateTimeInput(null), "");
});
test("formatBRL formats numeric values safely", () => {
  assert.match(formatBRL(12.5), /12,50/);
  assert.match(formatBRL("invalid"), /0,00/);
});
