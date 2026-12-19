/**
 * Deprecated compatibility facade for older tests and external imports.
 * Runtime application code must use MoneyTransaction and exact Money balances.
 */
export type {
  Transaction,
  TransactionDraft,
  TransactionType,
  MoneyTransaction,
  MoneyTransactionDraft,
} from "../../domain/transactions/types.ts";

export {
  calculateAccountBalance,
  calculateAccountBalanceMoney,
} from "../../domain/accounts/accountBalance.ts";
