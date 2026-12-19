import type { Transaction } from "../../domain/transactions/types";

const TRANSACTION_STORAGE_KEY = "@finora/transactions";

type AsyncKeyValueStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

function isTransactionType(
  value: unknown,
): value is Transaction["type"] {
  return value === "expense" || value === "income" || value === "transfer";
}

function isStoredTransaction(value: unknown): value is Transaction {
  if (!value || typeof value !== "object") return false;

  const item = value as Partial<Transaction>;
  return (
    typeof item.id === "string" &&
    isTransactionType(item.type) &&
    typeof item.amount === "number" &&
    Number.isFinite(item.amount) &&
    item.amount > 0 &&
    (item.toAmount === null ||
      item.toAmount === undefined ||
      (typeof item.toAmount === "number" &&
        Number.isFinite(item.toAmount) &&
        item.toAmount > 0)) &&
    typeof item.accountId === "string" &&
    typeof item.date === "string" &&
    (typeof item.note === "string" || item.note === undefined) &&
    (item.categoryId === null ||
      item.categoryId === undefined ||
      typeof item.categoryId === "string") &&
    (item.toAccountId === null ||
      item.toAccountId === undefined ||
      typeof item.toAccountId === "string")
  );
}

/**
 * AsyncStorage implementation of the transaction persistence boundary.
 * Writes are serialized so rapid consecutive updates cannot finish out of
 * order and leave an older snapshot as the persisted state.
 */
export class AsyncStorageTransactionRepository {
  private writeQueue: Promise<void> = Promise.resolve();
  private readonly storage: AsyncKeyValueStorage;

  constructor(storage: AsyncKeyValueStorage) {
    this.storage = storage;
  }

  async loadAll(): Promise<Transaction[]> {
    try {
      const saved = await this.storage.getItem(TRANSACTION_STORAGE_KEY);
      if (!saved) return [];

      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];

      return parsed.filter(isStoredTransaction).map((transaction) => ({
        ...transaction,
        // Older transfers had one amount; retain the legacy destination fallback.
        toAmount:
          transaction.type === "transfer"
            ? (transaction.toAmount ?? transaction.amount)
            : null,
      }));
    } catch (error) {
      console.warn("Failed to load transactions", error);
      return [];
    }
  }

  saveAll(transactions: readonly Transaction[]): Promise<void> {
    const snapshot = JSON.stringify(transactions);
    this.writeQueue = this.writeQueue
      .catch(() => undefined)
      .then(() => this.storage.setItem(TRANSACTION_STORAGE_KEY, snapshot));

    return this.writeQueue;
  }
}
