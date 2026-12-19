import assert from "node:assert/strict";
import test from "node:test";

import {
  AsyncStorageTransactionRepository,
} from "../../src/infrastructure/repositories/asyncStorageTransactionRepository.ts";

const transaction = (overrides = {}) => ({
  id: "transaction-1",
  type: "expense",
  amount: 10,
  toAmount: null,
  accountId: "cash",
  categoryId: "food",
  toAccountId: null,
  date: "2026-12-19",
  note: "",
  ...overrides,
});

function createStorage(initialValue = null) {
  let value = initialValue;
  const writes = [];
  return {
    writes,
    get value() {
      return value;
    },
    async getItem() {
      return value;
    },
    async setItem(_key, nextValue) {
      writes.push(nextValue);
      value = nextValue;
    },
  };
}

test("repository loads valid transactions and skips malformed records", async () => {
  const storage = createStorage(JSON.stringify([
    transaction(),
    { id: "broken", type: "expense", amount: "10" },
  ]));
  const repository = new AsyncStorageTransactionRepository(storage);

  const loaded = await repository.loadAll();

  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, "transaction-1");
});

test("repository preserves the legacy transfer destination fallback", async () => {
  const storage = createStorage(JSON.stringify([
    transaction({
      type: "transfer",
      toAccountId: "bank",
      toAmount: null,
    }),
  ]));
  const repository = new AsyncStorageTransactionRepository(storage);

  const [loaded] = await repository.loadAll();

  assert.equal(loaded.toAmount, 10);
});

test("repository returns an empty collection for invalid JSON", async () => {
  const repository = new AsyncStorageTransactionRepository(createStorage("{"));

  assert.deepEqual(await repository.loadAll(), []);
});

test("repository serializes writes and persists the newest snapshot last", async () => {
  const writeOrder = [];
  let releaseFirstWrite;
  const firstWriteGate = new Promise((resolve) => {
    releaseFirstWrite = resolve;
  });

  const storage = {
    async getItem() {
      return null;
    },
    async setItem(_key, value) {
      writeOrder.push(value);
      if (writeOrder.length === 1) await firstWriteGate;
    },
  };
  const repository = new AsyncStorageTransactionRepository(storage);

  const first = repository.saveAll([transaction({ id: "first" })]);
  const second = repository.saveAll([transaction({ id: "second" })]);

  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(writeOrder.length, 1);

  releaseFirstWrite();
  await Promise.all([first, second]);

  assert.equal(writeOrder.length, 2);
  assert.equal(JSON.parse(writeOrder[1])[0].id, "second");
});
