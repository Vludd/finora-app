import type { Money } from "../money/money";

export type TransactionType = "expense" | "income" | "transfer";

/** Canonical transaction model using exact minor-unit amounts. */
export type MoneyTransaction = {
  id: string;
  type: TransactionType;
  /** Income/expense amount or transfer debit in the source account currency. */
  amount: Money;
  /** Transfer credit in the destination account currency. */
  toAmount: Money | null;
  accountId: string;
  categoryId: string | null;
  toAccountId: string | null;
  date: string;
  note: string;
};

export type MoneyTransactionDraft = Omit<MoneyTransaction, "id">;
