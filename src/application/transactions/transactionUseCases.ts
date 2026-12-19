import type {
  MoneyTransaction,
  MoneyTransactionDraft,
} from "../../domain/transactions/types";

function assertValidMoney(value: unknown, fieldName: string): asserts value is {
  amountMinor: string;
  currency: string;
} {
  if (!value || typeof value !== "object") {
    throw new Error(`${fieldName} must be a valid Money value`);
  }
  const money = value as { amountMinor?: unknown; currency?: unknown };
  if (
    typeof money.amountMinor !== "string" ||
    !/^-?\d+$/.test(money.amountMinor) ||
    typeof money.currency !== "string" ||
    !/^[A-Z]{3}$/.test(money.currency)
  ) {
    throw new Error(`${fieldName} must be a valid Money value`);
  }
  if (BigInt(money.amountMinor) <= 0n) {
    throw new Error(`${fieldName} must be positive`);
  }
}

function assertMoneyDraft(draft: MoneyTransactionDraft): void {
  if (!draft.accountId?.trim()) throw new Error("Transaction account is required");
  if (!draft.date?.trim()) throw new Error("Transaction date is required");
  if (typeof draft.note !== "string") throw new Error("Transaction note must be a string");
  if (draft.type !== "income" && draft.type !== "expense" && draft.type !== "transfer") {
    throw new Error("Invalid transaction type");
  }

  assertValidMoney(draft.amount, "Transaction amount");

  if (draft.type === "transfer") {
    if (!draft.toAccountId?.trim()) {
      throw new Error("Transfer destination account is required");
    }
    if (draft.toAccountId === draft.accountId) {
      throw new Error("Transfer source and destination accounts must differ");
    }
    if (!draft.toAmount) {
      throw new Error("Transfer destination amount must be positive");
    }
    assertValidMoney(draft.toAmount, "Transfer destination amount");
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
  if (!id.trim()) throw new Error("Transaction id is required");
  assertMoneyDraft(draft);
  return current.map((item) => item.id === id ? { ...draft, id } : item);
}

export function deleteMoneyTransaction(
  current: readonly MoneyTransaction[],
  id: string,
): MoneyTransaction[] {
  return current.filter((item) => item.id !== id);
}
