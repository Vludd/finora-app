import type { MoneyTransaction } from "../../domain/transactions/types";
import type { LegacyTransaction } from "../legacy/legacyTransactionTypes";
import { adaptLegacyTransactions, type AccountCurrencyMap, type CurrencyFractionDigits } from "../adapters/legacyTransactionAdapter.ts";

const MONEY_STORAGE_KEY = "@finora/transactions:v2";
const LEGACY_STORAGE_KEY = "@finora/transactions";

type AsyncKeyValueStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

function isMoney(value: unknown): value is MoneyTransaction["amount"] {
  if (!value || typeof value !== "object") return false;
  const item = value as { amountMinor?: unknown; currency?: unknown };
  return (
    typeof item.amountMinor === "string" &&
    /^-?\d+$/.test(item.amountMinor) &&
    typeof item.currency === "string" &&
    /^[A-Z]{3}$/.test(item.currency)
  );
}

function isMoneyTransaction(value: unknown): value is MoneyTransaction {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<MoneyTransaction>;
  return (
    typeof item.id === "string" &&
    (item.type === "expense" || item.type === "income" || item.type === "transfer") &&
    isMoney(item.amount) &&
    (item.toAmount === null || item.toAmount === undefined || isMoney(item.toAmount)) &&
    typeof item.accountId === "string" &&
    (typeof item.categoryId === "string" || item.categoryId === null) &&
    (typeof item.toAccountId === "string" || item.toAccountId === null) &&
    typeof item.date === "string" &&
    typeof item.note === "string"
  );
}

function isLegacyTransaction(value: unknown): value is LegacyTransaction {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LegacyTransaction>;
  return (
    typeof item.id === "string" &&
    (item.type === "expense" || item.type === "income" || item.type === "transfer") &&
    typeof item.amount === "number" &&
    Number.isFinite(item.amount) &&
    item.amount > 0 &&
    (item.toAmount === null || item.toAmount === undefined ||
      (typeof item.toAmount === "number" && Number.isFinite(item.toAmount) && item.toAmount > 0)) &&
    typeof item.accountId === "string" &&
    (typeof item.categoryId === "string" || item.categoryId === null || item.categoryId === undefined) &&
    (typeof item.toAccountId === "string" || item.toAccountId === null || item.toAccountId === undefined) &&
    typeof item.date === "string" &&
    (typeof item.note === "string" || item.note === undefined)
  );
}

function assertMoneyTransactionCurrencies(
  transactions: readonly MoneyTransaction[],
  accountCurrencies: AccountCurrencyMap,
): void {
  for (const transaction of transactions) {
    if (BigInt(transaction.amount.amountMinor) <= 0n) {
      throw new Error(`Transaction ${transaction.id} amount must be positive`);
    }

    const sourceCurrency = accountCurrencies[transaction.accountId];
    if (!sourceCurrency || transaction.amount.currency !== sourceCurrency) {
      throw new Error(
        `Transaction ${transaction.id} source currency does not match its account`,
      );
    }

    if (transaction.type === "transfer") {
      if (!transaction.toAccountId || !transaction.toAmount) {
        throw new Error(`Transfer ${transaction.id} is missing its destination or credited amount`);
      }
      if (transaction.accountId === transaction.toAccountId) {
        throw new Error(`Transfer ${transaction.id} source and destination accounts must differ`);
      }
      if (BigInt(transaction.toAmount.amountMinor) <= 0n) {
        throw new Error(`Transfer ${transaction.id} destination amount must be positive`);
      }
      const destinationCurrency = accountCurrencies[transaction.toAccountId];
      if (!destinationCurrency || transaction.toAmount.currency !== destinationCurrency) {
        throw new Error(
          `Transfer ${transaction.id} destination currency does not match its account`,
        );
      }
    } else if (transaction.toAccountId !== null || transaction.toAmount !== null) {
      throw new Error(`Non-transfer transaction ${transaction.id} has transfer fields`);
    }
  }
}

/**
 * Canonical persistence is MoneyTransaction with integer minor units encoded
 * as strings. Legacy numeric records are read once and copied to the v2 key;
 * the old key is intentionally retained as a recovery source for this release.
 */
export class AsyncStorageTransactionRepository {
  private writeQueue: Promise<void> = Promise.resolve();
  private readonly storage: AsyncKeyValueStorage;

  constructor(storage: AsyncKeyValueStorage) {
    this.storage = storage;
  }

  async loadAll(
    accountCurrencies: AccountCurrencyMap,
    currencyFractionDigits: CurrencyFractionDigits,
  ): Promise<MoneyTransaction[]> {
    const current = await this.storage.getItem(MONEY_STORAGE_KEY);
    if (current) {
      const parsed: unknown = JSON.parse(current);
      if (!Array.isArray(parsed)) throw new Error("Invalid v2 transaction payload");
      const valid = parsed.filter(isMoneyTransaction);
      if (valid.length !== parsed.length) {
        throw new Error("V2 transaction storage contains malformed records");
      }
      assertMoneyTransactionCurrencies(valid, accountCurrencies);
      return valid;
    }

    const legacy = await this.storage.getItem(LEGACY_STORAGE_KEY);
    if (!legacy) return [];
    const parsedLegacy: unknown = JSON.parse(legacy);
    if (!Array.isArray(parsedLegacy)) {
      throw new Error("Invalid legacy transaction payload");
    }

    const validLegacy = parsedLegacy.filter(isLegacyTransaction).map((item) => ({
      ...item,
      toAmount: item.type === "transfer" ? (item.toAmount ?? item.amount) : null,
      categoryId: item.categoryId ?? null,
      toAccountId: item.toAccountId ?? null,
      note: item.note ?? "",
    }));

    if (validLegacy.length !== parsedLegacy.length) {
      throw new Error("Legacy transaction storage contains malformed records");
    }

    const migrated = adaptLegacyTransactions(
      validLegacy,
      accountCurrencies,
      currencyFractionDigits,
    );
    assertMoneyTransactionCurrencies(migrated, accountCurrencies);
    await this.enqueueWrite(migrated);
    return migrated;
  }

  saveAll(transactions: readonly MoneyTransaction[]): Promise<void> {
    return this.enqueueWrite(transactions);
  }

  private enqueueWrite(transactions: readonly MoneyTransaction[]): Promise<void> {
    const snapshot = JSON.stringify(transactions);
    this.writeQueue = this.writeQueue
      .catch(() => undefined)
      .then(() => this.storage.setItem(MONEY_STORAGE_KEY, snapshot));
    return this.writeQueue;
  }
}
