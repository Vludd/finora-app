import assert from "node:assert/strict";
import test from "node:test";

import { createMoney } from "../../src/domain/money/money.ts";
import {
  createMoneyTransaction,
  deleteMoneyTransaction,
  updateMoneyTransaction,
} from "../../src/application/transactions/transactionUseCases.ts";

const draft = (overrides = {}) => ({
  type: "expense",
  amount: createMoney("1250", "KZT"),
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

test("creates exact-money transactions without mutating the existing collection", () => {
  const current = [];
  const next = createMoneyTransaction(current, draft(), "money-1");

  assert.equal(next[0].amount.amountMinor, "1250");
  assert.equal(next[0].amount.currency, "KZT");
  assert.equal(current.length, 0);
});

test("rejects non-positive Money amounts", () => {
  assert.throws(
    () => createMoneyTransaction([], draft({
      amount: createMoney("0", "KZT"),
    }), "money-1"),
    /must be positive/,
  );
});

test("transfer requires a destination and credited amount", () => {
  assert.throws(
    () => createMoneyTransaction([], draft({
      type: "transfer",
      toAccountId: "bank",
      toAmount: null,
      categoryId: null,
    }), "money-1"),
    /destination amount must be positive/,
  );
});

test("transfer source and destination must differ", () => {
  assert.throws(
    () => createMoneyTransaction([], draft({
      type: "transfer",
      toAccountId: "cash",
      toAmount: createMoney("1250", "KZT"),
      categoryId: null,
    }), "money-1"),
    /accounts must differ/,
  );
});

test("updates and deletes exact-money transactions by id", () => {
  const current = createMoneyTransaction([], draft(), "money-1");
  const updated = updateMoneyTransaction(
    current,
    "money-1",
    draft({ amount: createMoney("9900", "KZT") }),
  );

  assert.equal(updated[0].amount.amountMinor, "9900");
  assert.deepEqual(deleteMoneyTransaction(updated, "money-1"), []);
});

test("rejects malformed Money values and empty account/date fields", () => {
  assert.throws(
    () => createMoneyTransaction([], draft({
      amount: { amountMinor: "1.5", currency: "KZT" },
    }), "money-1"),
    /valid Money value/,
  );
  assert.throws(
    () => createMoneyTransaction([], draft({ accountId: " " }), "money-1"),
    /account is required/,
  );
  assert.throws(
    () => createMoneyTransaction([], draft({ date: "" }), "money-1"),
    /date is required/,
  );
});

test("non-transfer transactions reject undefined transfer fields", () => {
  assert.throws(
    () => createMoneyTransaction([], draft({ toAmount: undefined }), "money-1"),
    /cannot have transfer fields/,
  );
});

test("transfer requires a positive destination amount and rejects self-transfer", () => {
  assert.throws(
    () => createMoneyTransaction([], draft({
      type: "transfer",
      toAccountId: "bank",
      toAmount: createMoney("0", "USD"),
    }), "money-1"),
    /destination amount must be positive/,
  );
  assert.throws(
    () => createMoneyTransaction([], draft({
      type: "transfer",
      toAccountId: "cash",
      toAmount: createMoney("100", "KZT"),
    }), "money-1"),
    /accounts must differ/,
  );
});
