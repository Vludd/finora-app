import type {
  MoneyTransaction,
  MoneyTransactionDraft,
} from "../../domain/transactions/types";

/**
 * Transitional legacy commands retained for characterization tests only.
 * The application UI must use the MoneyTransaction commands below.
 */
function assertPositiveAmount(amount: number, fieldName: string): void {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`${fieldName} must be a finite positive amount`);
  }
}

export type LegacyTransactionDraft = {
  type: "expense" | "income" | "transfer";
  amount: number;
  toAmount: number | null;
  accountId: string;
  categoryId: string | null;
  toAccountId: string | null;
  date: string;
  note: string;
};

export type LegacyTransaction = LegacyTransactionDraft & { id: string };

function assertValidLegacyDraft(draft: LegacyTransactionDraft): void {
  assertPositiveAmount(draft.amount, "Transaction amount");

  if (draft.type === "transfer") {
    if (!draft.toAccountId) {
      throw new Error("Transfer destination account is required");
    }
    if (draft.accountId === draft.toAccountId) {
      throw new Error("Transfer source and destination accounts must differ");
    }
    if (draft.toAmount !== null) {
      assertPositiveAmount(draft.toAmount, "Transfer destination amount");
    }
    return;
  }

  if (draft.toAccountId !== null || draft.toAmount !== null) {
    throw new Error("Income and expense transactions cannot have transfer fields");
  }
}

export function createTransaction(
  current: readonly LegacyTransaction[],
  draft: LegacyTransactionDraft,
  id: string,
): LegacyTransaction[] {
  if (!id.trim()) throw new Error("Transaction id is required");
  assertValidLegacyDraft(draft);
  return [{ ...draft, id }, ...current];
}

export function updateTransaction(
  current: readonly LegacyTransaction[],
  id: string,
  draft: LegacyTransactionDraft,
): LegacyTransaction[] {
  assertValidLegacyDraft(draft);
  return current.map((item) => item.id === id ? { ...draft, id } : item);
}

export function deleteTransaction(
  current: readonly LegacyTransaction[],
  id: string,
): LegacyTransaction[] {
  return current.filter((item) => item.id !== id);
}

/**
 * Application-level transaction commands.
 *
 * These functions are deliberately pure: they validate a command and return
 * the next collection. Persistence and UI state remain outside this layer.
 */

function assertMoneyDraft(draft: MoneyTransactionDraft): void {
  if (BigInt(draft.amount.amountMinor) <= 0n) {
    throw new Error("Transaction amount must be positive");
  }
  if (draft.type === "transfer") {
    if (!draft.toAccountId) throw new Error("Transfer destination account is required");
    if (draft.toAccountId === draft.accountId) {
      throw new Error("Transfer source and destination accounts must differ");
    }
    if (!draft.toAmount || BigInt(draft.toAmount.amountMinor) <= 0n) {
      throw new Error("Transfer destination amount must be positive");
    }
  } else if (draft.toAccountId !== null || draft.toAmount !== null) {
    throw new Error("Income and expense transactions cannot have transfer fields");
  }
}

export function createMoneyTransaction(
  current: readonly MoneyTransaction[],
  draft: MoneyTransactionDraft,
  id: string,
): MoneyTransaction[] {
  if (!id.trim()) throw new Error("Transaction id is required");
  assertMoneyDraft(draft);
  return [{ ...draft, id }, ...current];
}

export function updateMoneyTransaction(
  current: readonly MoneyTransaction[],
  id: string,
  draft: MoneyTransactionDraft,
): MoneyTransaction[] {
  assertMoneyDraft(draft);
  return current.map((item) => item.id === id ? { ...draft, id } : item);
}

export function deleteMoneyTransaction(
  current: readonly MoneyTransaction[],
  id: string,
): MoneyTransaction[] {
  return current.filter((item) => item.id !== id);
}
