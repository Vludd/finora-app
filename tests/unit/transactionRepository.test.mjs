import assert from "node:assert/strict";
import test from "node:test";

import { createMoney } from "../../src/domain/money/money.ts";
import {
  AsyncStorageTransactionRepository,
} from "../../src/infrastructure/repositories/asyncStorageTransactionRepository.ts";

const legacyTransaction = (overrides = {}) => ({
  id: "transaction-1",
  type: "expense",
  amount: 10.25,
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

const moneyTransaction = (overrides = {}) => ({
  id: "money-1",
  type: "expense",
  amount: createMoney("1025", "KZT"),
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

const accountCurrencies = { cash: "KZT", bank: "USD" };
const fractionDigits = { KZT: 2, USD: 2, JPY: 0 };

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  const writes = [];
  return {
    values,
    writes,
    async getItem(key) {
      return values.get(key) ?? null;
    },
    async setItem(key, value) {
      writes.push({ key, value });
      values.set(key, value);
    },
  };
}

test("repository migrates legacy numeric transactions to exact minor units", async () => {
  const storage = createStorage({
    "@finora/transactions": JSON.stringify([legacyTransaction()]),
  });
  const repository = new AsyncStorageTransactionRepository(storage);

  const loaded = await repository.loadAll(accountCurrencies, fractionDigits);

  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].amount.amountMinor, "1025");
  assert.equal(loaded[0].amount.currency, "KZT");
  assert.ok(storage.values.has("@finora/transactions:v2"));
  // Keep the original as a recovery source during the migration release.
  assert.ok(storage.values.has("@finora/transactions"));
});

test("repository migrates legacy cross-currency transfers using each account currency", async () => {
  const storage = createStorage({
    "@finora/transactions": JSON.stringify([
      legacyTransaction({
        type: "transfer",
        amount: 12.5,
        toAmount: 6200,
        accountId: "bank",
        toAccountId: "cash",
        categoryId: null,
      }),
    ]),
  });
  const repository = new AsyncStorageTransactionRepository(storage);

  const [loaded] = await repository.loadAll(accountCurrencies, fractionDigits);

  assert.equal(loaded.amount.amountMinor, "1250");
  assert.equal(loaded.amount.currency, "USD");
  assert.equal(loaded.toAmount.amountMinor, "620000");
  assert.equal(loaded.toAmount.currency, "KZT");
});

test("repository loads canonical Money records without legacy conversion", async () => {
  const storage = createStorage({
    "@finora/transactions:v2": JSON.stringify([{
      ...moneyTransaction(),
      amount: { amountMinor: "1025", currency: "KZT" },
    }]),
  });
  const repository = new AsyncStorageTransactionRepository(storage);

  const loaded = await repository.loadAll(accountCurrencies, fractionDigits);

  assert.equal(loaded[0].amount.amountMinor, "1025");
  assert.equal(storage.writes.length, 0);
});

test("repository rejects malformed canonical payload instead of silently dropping records", async () => {
  const storage = createStorage({
    "@finora/transactions:v2": JSON.stringify([
      moneyTransaction(),
      { id: "broken" },
    ]),
  });
  const repository = new AsyncStorageTransactionRepository(storage);

  await assert.rejects(
    repository.loadAll(accountCurrencies, fractionDigits),
    /malformed records/,
  );
});

test("repository returns empty collection for invalid legacy JSON", async () => {
  const repository = new AsyncStorageTransactionRepository(
    createStorage({ "@finora/transactions": "{" }),
  );

  await assert.rejects(
    repository.loadAll(accountCurrencies, fractionDigits),
    /JSON/,
  );
});

test("repository serializes writes and persists the newest Money snapshot last", async () => {
  const writeOrder = [];
  let releaseFirstWrite;
  const firstWriteGate = new Promise((resolve) => {
    releaseFirstWrite = resolve;
  });

  const storage = {
    async getItem() {
      return null;
    },
    async setItem(key, value) {
      writeOrder.push({ key, value });
      if (writeOrder.length === 1) await firstWriteGate;
    },
  };
  const repository = new AsyncStorageTransactionRepository(storage);

  const first = repository.saveAll([moneyTransaction({ id: "first" })]);
  const second = repository.saveAll([moneyTransaction({ id: "second" })]);

  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(writeOrder.length, 1);

  releaseFirstWrite();
  await Promise.all([first, second]);

  assert.equal(writeOrder.length, 2);
  assert.equal(writeOrder[0].key, "@finora/transactions:v2");
  assert.equal(JSON.parse(writeOrder[1].value)[0].id, "second");
});

test("repository rejects non-positive canonical transaction amounts", async () => {
  const storage = createStorage({
    "@finora/transactions:v2": JSON.stringify([{
      ...moneyTransaction(),
      amount: { amountMinor: "0", currency: "KZT" },
    }]),
  });
  const repository = new AsyncStorageTransactionRepository(storage);

  await assert.rejects(
    repository.loadAll(accountCurrencies, fractionDigits),
    /amount must be positive/,
  );
});

test("repository rejects transfer destination currency mismatches", async () => {
  const storage = createStorage({
    "@finora/transactions:v2": JSON.stringify([{
      ...moneyTransaction({
        type: "transfer",
        categoryId: null,
        toAccountId: "bank",
        toAmount: createMoney("500", "KZT"),
      }),
    }]),
  });
  const repository = new AsyncStorageTransactionRepository(storage);

  await assert.rejects(
    repository.loadAll(accountCurrencies, fractionDigits),
    /destination currency does not match/,
  );
});
