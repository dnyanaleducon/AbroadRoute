// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { templateText, toWhatsAppNumber } from "../src/lib/whatsapp/format.ts";

test("Indian mobiles get the 91 country code", () => {
  assert.equal(toWhatsAppNumber("9876543210"), "919876543210");
  assert.equal(toWhatsAppNumber("98765 43210"), "919876543210");
  assert.equal(toWhatsAppNumber("09876543210"), "919876543210");
  assert.equal(toWhatsAppNumber("+91 98765-43210"), "919876543210");
});

test("numbers with a country code are kept as digits", () => {
  assert.equal(toWhatsAppNumber("+44 7700 900123"), "447700900123");
  assert.equal(toWhatsAppNumber("+1 (415) 555-0100"), "14155550100");
});

test("unusable numbers are refused", () => {
  assert.equal(toWhatsAppNumber(""), null);
  assert.equal(toWhatsAppNumber(null), null);
  assert.equal(toWhatsAppNumber("12345"), null);
  assert.equal(toWhatsAppNumber("+0 123 456 789"), null);
  assert.equal(toWhatsAppNumber("+1234567890123456"), null);
});

test("template variables are made safe for WhatsApp", () => {
  assert.equal(templateText("Line one\nline two\tend"), "Line one line two end");
  assert.equal(templateText("a     b"), "a b");
  assert.equal(templateText("   "), "-");
  assert.equal(templateText(null, "none"), "none");
  assert.equal(templateText("x".repeat(2000)).length, 1024);
});
