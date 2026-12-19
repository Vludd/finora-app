import type { TransactionType } from "../../domain/transactions/types";

/** Persisted pre-Money transaction DTO. Used only by the one-way migration path. */
export type LegacyTransaction = {
  id: string;
  type: TransactionType;
  amount: number;
  /** Legacy destination credit; null/absent means the source amount was reused. */
  toAmount: number | null;
  accountId: string;
  categoryId: string | null;
  toAccountId: string | null;
  date: string;
  note: string;
};

export type LegacyTransactionDraft = Omit<LegacyTransaction, "id">;
