import type {
  Transaction,
  TransactionDraft,
} from "../../domain/transactions/types";

/**
 * Application-level transaction commands.
 *
 * These functions are deliberately pure: they validate a command and return
 * the next collection. Persistence and UI state remain outside this layer.
 */

function assertPositiveAmount(amount: number, fieldName: string): void {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`${fieldName} must be a finite positive amount`);
  }
}

function assertValidDraft(draft: TransactionDraft): void {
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
  current: readonly Transaction[],
  draft: TransactionDraft,
  id: string,
): Transaction[] {
  if (!id.trim()) {
    throw new Error("Transaction id is required");
  }
  assertValidDraft(draft);

  const transaction: Transaction = { ...draft, id };
  return [transaction, ...current];
}

export function updateTransaction(
  current: readonly Transaction[],
  id: string,
  draft: TransactionDraft,
): Transaction[] {
  assertValidDraft(draft);

  return current.map((transaction) =>
    transaction.id === id ? { ...draft, id } : transaction,
  );
}

export function deleteTransaction(
  current: readonly Transaction[],
  id: string,
): Transaction[] {
  return current.filter((transaction) => transaction.id !== id);
}
