/**
 * Backward-compatible exports for existing screens and contexts.
 *
 * New domain code should import transaction types and calculations from
 * `src/domain` directly. This facade can be removed after consumers migrate.
 */
export type {
  Transaction,
  TransactionDraft,
  TransactionType,
} from "../../domain/transactions/types.ts";

export { calculateAccountBalance } from "../../domain/accounts/accountBalance.ts";
