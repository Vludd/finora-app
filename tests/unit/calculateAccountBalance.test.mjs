import assert from "node:assert/strict";
import test from "node:test";

import { calculateAccountBalance } from "../../src/domain/accounts/accountBalance.ts";
import {
  calculateAccountBalance as calculateAccountBalanceFromLegacyPath,
} from "../../src/shared/transactions/transactionTypes.ts";

const transaction = (overrides) => ({
  id: "transaction-1",
  type: "expense",
  amount: 0,
  toAmount: null,
  accountId: "account-a",
  categoryId: null,
  toAccountId: null,
  date: "2026-12-19T12:00:00.000Z",
  note: "",
  ...overrides,
});

test("income increases the selected account balance", () => {
  const transactions = [
    transaction({ type: "income", amount: 125_000 }),
  ];

  assert.equal(calculateAccountBalance("account-a", transactions), 125_000);
});

test("expense decreases the selected account balance", () => {
  const transactions = [
    transaction({ type: "income", amount: 200_000 }),
    transaction({ type: "expense", amount: 35_500 }),
  ];

  assert.equal(calculateAccountBalance("account-a", transactions), 164_500);
});

test("same-currency transfer debits source and credits destination", () => {
  const transfer = transaction({
    type: "transfer",
    amount: 25_000,
    toAmount: 25_000,
    accountId: "account-a",
    toAccountId: "account-b",
  });

  assert.equal(calculateAccountBalance("account-a", [transfer]), -25_000);
  assert.equal(calculateAccountBalance("account-b", [transfer]), 25_000);
});

test("cross-currency transfer uses the separately entered destination amount", () => {
  const transfer = transaction({
    type: "transfer",
    amount: 10_000,
    toAmount: 9_250,
    accountId: "account-kzt",
    toAccountId: "account-usd",
  });

  assert.equal(calculateAccountBalance("account-kzt", [transfer]), -10_000);
  assert.equal(calculateAccountBalance("account-usd", [transfer]), 9_250);
});

test("legacy transfer without toAmount credits the original amount", () => {
  const legacyTransfer = transaction({
    type: "transfer",
    amount: 7_500,
    toAmount: null,
    accountId: "account-a",
    toAccountId: "account-b",
  });

  assert.equal(calculateAccountBalance("account-b", [legacyTransfer]), 7_500);
});

test("transactions unrelated to the selected account do not affect its balance", () => {
  const transactions = [
    transaction({ type: "income", amount: 50_000, accountId: "account-b" }),
    transaction({
      type: "transfer",
      amount: 12_000,
      toAmount: 11_000,
      accountId: "account-b",
      toAccountId: "account-c",
    }),
  ];

  assert.equal(calculateAccountBalance("account-a", transactions), 0);
});

test("multiple transaction types are aggregated for one account", () => {
  const transactions = [
    transaction({ type: "income", amount: 100_000 }),
    transaction({ type: "expense", amount: 24_000 }),
    transaction({
      type: "transfer",
      amount: 15_000,
      toAmount: 14_500,
      accountId: "account-a",
      toAccountId: "account-b",
    }),
    transaction({
      type: "transfer",
      amount: 8_000,
      toAmount: 8_000,
      accountId: "account-c",
      toAccountId: "account-a",
    }),
  ];

  assert.equal(calculateAccountBalance("account-a", transactions), 69_000);
});



test("legacy shared import path remains backward compatible", () => {
  const transactions = [
    transaction({ type: "income", amount: 12_345 }),
  ];

  assert.equal(
    calculateAccountBalanceFromLegacyPath("account-a", transactions),
    calculateAccountBalance("account-a", transactions),
  );
});
