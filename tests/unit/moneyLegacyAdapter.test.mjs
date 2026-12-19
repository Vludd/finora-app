import assert from "node:assert/strict";
import test from "node:test";

import { createMoney } from "../../src/domain/money/money.ts";
import {
  moneyTransactionDraftToLegacy,
} from "../../src/infrastructure/adapters/legacyTransactionAdapter.ts";

const currencies = { KZT: 2, JPY: 0, USD: 2 };

const baseDraft = (overrides = {}) => ({
  type: "expense",
  amount: createMoney("12345", "KZT"),
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

test("converts exact minor units to the legacy transaction draft at the boundary", () => {
  const legacy = moneyTransactionDraftToLegacy(baseDraft(), currencies);

  assert.equal(legacy.amount, 123.45);
  assert.equal(legacy.toAmount, null);
  assert.equal(legacy.accountId, "cash");
});

test("converts transfer debit and credit using their own currencies", () => {
  const legacy = moneyTransactionDraftToLegacy(
    baseDraft({
      type: "transfer",
      amount: createMoney("12345", "USD"),
      toAmount: createMoney("18450", "KZT"),
      toAccountId: "tenge-card",
      categoryId: null,
    }),
    currencies,
  );

  assert.equal(legacy.amount, 123.45);
  assert.equal(legacy.toAmount, 184.5);
});

test("supports zero-fraction currencies", () => {
  const legacy = moneyTransactionDraftToLegacy(
    baseDraft({
      amount: createMoney("1200", "JPY"),
    }),
    currencies,
  );

  assert.equal(legacy.amount, 1200);
});

test("rejects amounts outside the safe legacy minor-unit range", () => {
  assert.throws(
    () =>
      moneyTransactionDraftToLegacy(
        baseDraft({
          amount: createMoney("9007199254740992", "KZT"),
        }),
        currencies,
      ),
    /safe legacy range/,
  );
});

test("rejects missing currency precision metadata", () => {
  assert.throws(
    () =>
      moneyTransactionDraftToLegacy(
        baseDraft({ amount: createMoney("100", "EUR") }),
        currencies,
      ),
    /Missing fraction digits for currency EUR/,
  );
});
