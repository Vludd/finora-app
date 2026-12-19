import assert from "node:assert/strict";
import test from "node:test";

import { createMoney } from "../../src/domain/money/money.ts";
import { formatMoneyExact } from "../../src/shared/lib/moneyFormatter.ts";

const currency = (code, symbol, fractionDigits) => ({
  code,
  symbol,
  fractionDigits,
});

test("formats large amounts exactly without Number precision loss", () => {
  const value = createMoney("900719925474099312345", "KZT");
  const result = formatMoneyExact(
    value,
    currency("KZT", "₸", 2),
    "en-US",
  );

  assert.match(result, /9,007,199,254,740,993,123\.45/);
  assert.ok(result.includes("₸"));
});

test("formats zero-fraction currencies without a decimal separator", () => {
  const result = formatMoneyExact(
    createMoney("123456", "JPY"),
    currency("JPY", "¥", 0),
    "en-US",
  );

  assert.match(result, /123,456/);
  assert.ok(!result.includes("."));
});

test("formats three-fraction currencies and trims insignificant trailing zeros", () => {
  const threeDecimals = formatMoneyExact(
    createMoney("12345", "KWD"),
    currency("KWD", "د.ك", 3),
    "en-US",
  );
  const trimmed = formatMoneyExact(
    createMoney("1200", "KWD"),
    currency("KWD", "د.ك", 3),
    "en-US",
  );

  assert.match(threeDecimals, /12\.345/);
  assert.match(trimmed, /1\.2/);
  assert.ok(!trimmed.includes("1.200"));
});

test("preserves negative sign for values smaller than one major unit", () => {
  const result = formatMoneyExact(
    createMoney("-1", "USD"),
    currency("USD", "$", 2),
    "en-US",
  );

  assert.match(result, /-\$?0\.01|\$-?0\.01/);
});

test("uses locale-specific separators and localized digits", () => {
  const value = createMoney("123456789", "KZT");
  const result = formatMoneyExact(
    value,
    currency("KZT", "₸", 2),
    "ru-RU",
  );

  assert.match(result, /1[\u00A0\u202F ]234[\u00A0\u202F ]567,89/);
  assert.ok(result.includes("₸"));
});

test("masks amount while preserving currency placement", () => {
  const result = formatMoneyExact(
    createMoney("123456", "USD"),
    currency("USD", "$", 2),
    "en-US",
    true,
  );

  assert.ok(result.includes("••••••••"));
  assert.ok(result.includes("$"));
  assert.ok(!result.includes("1,234.56"));
});

test("rejects currency metadata that does not match the Money value", () => {
  assert.throws(
    () => formatMoneyExact(
      createMoney("100", "USD"),
      currency("KZT", "₸", 2),
      "en-US",
    ),
    /Currency mismatch/,
  );
});
