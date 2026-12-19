import assert from "node:assert/strict";
import test from "node:test";

import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "../../src/application/transactions/transactionUseCases.ts";

const existing = {
  id: "existing",
  type: "expense",
  amount: 12.5,
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "Lunch",
};

const draft = (overrides = {}) => ({
  type: "income",
  amount: 100,
  toAmount: null,
  accountId: "card",
  categoryId: "salary",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

test("create transaction prepends a generated transaction without mutating input", () => {
  const current = [existing];
  const next = createTransaction(current, draft(), "new-1");

  assert.equal(next.length, 2);
  assert.equal(next[0].id, "new-1");
  assert.equal(next[1], existing);
  assert.equal(current.length, 1);
});

test("create transaction rejects empty ids and non-positive amounts", () => {
  assert.throws(() => createTransaction([], draft(), " "), /id is required/);
  assert.throws(
    () => createTransaction([], draft({ amount: 0 }), "new-1"),
    /finite positive amount/,
  );
  assert.throws(
    () => createTransaction([], draft({ amount: Number.NaN }), "new-1"),
    /finite positive amount/,
  );
});

test("transfer commands require a destination different from the source", () => {
  const transfer = draft({
    type: "transfer",
    accountId: "cash",
    toAccountId: null,
    toAmount: null,
  });

  assert.throws(
    () => createTransaction([], transfer, "transfer-1"),
    /destination account is required/,
  );
  assert.throws(
    () => createTransaction(
      [],
      { ...transfer, toAccountId: "cash" },
      "transfer-1",
    ),
    /accounts must differ/,
  );
});

test("transfer destination amount must be positive when supplied", () => {
  assert.throws(
    () => createTransaction(
      [],
      draft({
        type: "transfer",
        toAccountId: "bank",
        toAmount: 0,
      }),
      "transfer-1",
    ),
    /destination amount must be a finite positive amount/,
  );
});

test("income and expense cannot contain transfer-only fields", () => {
  assert.throws(
    () => createTransaction(
      [],
      draft({ toAccountId: "bank" }),
      "new-1",
    ),
    /cannot have transfer fields/,
  );
});

test("update changes only the matching transaction and preserves its id", () => {
  const next = updateTransaction(
    [existing],
    "existing",
    draft({ amount: 50 }),
  );

  assert.equal(next[0].id, "existing");
  assert.equal(next[0].amount, 50);
  assert.equal(existing.amount, 12.5);
});

test("update leaves the collection unchanged when id is absent", () => {
  const next = updateTransaction([existing], "missing", draft());
  assert.deepEqual(next, [existing]);
});

test("delete removes only the matching transaction", () => {
  const other = { ...existing, id: "other" };
  const next = deleteTransaction([existing, other], "existing");

  assert.deepEqual(next, [other]);
  assert.equal(deleteTransaction([existing], "missing").length, 1);
});
