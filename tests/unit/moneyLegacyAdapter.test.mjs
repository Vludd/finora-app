import assert from "node:assert/strict";
import test from "node:test";

import {
  adaptLegacyTransactions,
} from "../../src/infrastructure/adapters/legacyTransactionAdapter.ts";

const currencies = { cash: "KZT", bank: "USD", yen: "JPY" };
const fractionDigits = { KZT: 2, USD: 2, JPY: 0 };

const legacy = (overrides = {}) => ({
  id: "legacy-1",
  type: "expense",
  amount: 123.45,
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

test("migrates a legacy amount into exact minor units", () => {
  const [transaction] = adaptLegacyTransactions(
    [legacy()],
    currencies,
    fractionDigits,
  );

  assert.equal(transaction.amount.amountMinor, "12345");
  assert.equal(transaction.amount.currency, "KZT");
  assert.equal(transaction.toAmount, null);
});

test("migrates cross-currency transfer debit and credit in their own currencies", () => {
  const [transaction] = adaptLegacyTransactions(
    [legacy({
      type: "transfer",
      amount: 12.5,
      toAmount: 6200,
      accountId: "bank",
      toAccountId: "cash",
      categoryId: null,
    })],
    currencies,
    fractionDigits,
  );

  assert.equal(transaction.amount.amountMinor, "1250");
  assert.equal(transaction.amount.currency, "USD");
  assert.equal(transaction.toAmount.amountMinor, "620000");
  assert.equal(transaction.toAmount.currency, "KZT");
});

test("supports zero-fraction destination and source currencies", () => {
  const [transaction] = adaptLegacyTransactions(
    [legacy({
      amount: 1200,
      accountId: "yen",
    })],
    currencies,
    fractionDigits,
  );

  assert.equal(transaction.amount.amountMinor, "1200");
  assert.equal(transaction.amount.currency, "JPY");
});

test("preserves legacy fallback for transfer without toAmount", () => {
  const [transaction] = adaptLegacyTransactions(
    [legacy({
      type: "transfer",
      amount: 12.5,
      accountId: "bank",
      toAccountId: "cash",
      categoryId: null,
    })],
    currencies,
    fractionDigits,
  );

  assert.equal(transaction.amount.amountMinor, "1250");
  assert.equal(transaction.toAmount.amountMinor, "1250");
  assert.equal(transaction.toAmount.currency, "KZT");
});

test("rejects missing source account currency", () => {
  assert.throws(
    () => adaptLegacyTransactions([legacy()], {}, fractionDigits),
    /source account currency is missing/,
  );
});

test("rejects missing currency precision metadata", () => {
  assert.throws(
    () => adaptLegacyTransactions([legacy()], currencies, {}),
    /Missing fraction digits for currency KZT/,
  );
});
