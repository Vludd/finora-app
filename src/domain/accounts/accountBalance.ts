import {
  addMoney,
  createMoney,
  negateMoney,
  type Money,
} from "../money/money.ts";
import type { MoneyTransaction, Transaction } from "../transactions/types";

/**
 * Transitional calculator preserving the existing number-based application
 * behavior while screens and persistence are migrated incrementally.
 */
export function calculateAccountBalance(
  accountId: string,
  transactions: Transaction[],
): number {
  return transactions.reduce((balance, transaction) => {
    if (transaction.type === "transfer") {
      if (transaction.accountId === accountId) return balance - transaction.amount;
      if (transaction.toAccountId === accountId) {
        return balance + (transaction.toAmount ?? transaction.amount);
      }
      return balance;
    }

    if (transaction.accountId !== accountId) return balance;
    return balance + (transaction.type === "income" ? transaction.amount : -transaction.amount);
  }, 0);
}

/**
 * Calculates an account balance using exact minor-unit amounts.
 *
 * The account currency is explicit so incoming and outgoing transfer entries
 * cannot accidentally mix values from different currencies.
 */
export function calculateAccountBalanceMoney(
  accountId: string,
  accountCurrency: string,
  transactions: MoneyTransaction[],
): Money {
  return transactions.reduce((balance, transaction) => {
    if (transaction.type === "transfer") {
      if (!transaction.toAccountId) {
        throw new Error(`Transfer ${transaction.id} has no destination account`);
      }
      if (transaction.accountId === transaction.toAccountId) {
        throw new Error(`Transfer ${transaction.id} cannot target its source account`);
      }
      if (BigInt(transaction.amount.amountMinor) <= 0n) {
        throw new Error(`Transfer ${transaction.id} must have a positive source amount`);
      }

      if (transaction.toAmount && BigInt(transaction.toAmount.amountMinor) <= 0n) {
        throw new Error(`Transfer ${transaction.id} must have a positive destination amount`);
      }

      if (transaction.accountId === accountId) {
        return addMoney(balance, negateMoney(transaction.amount));
      }

      if (transaction.toAccountId === accountId) {
        const creditedAmount = transaction.toAmount ?? transaction.amount;
        return addMoney(balance, creditedAmount);
      }

      return balance;
    }

    if (BigInt(transaction.amount.amountMinor) <= 0n) {
      throw new Error(`Transaction ${transaction.id} must have a positive amount`);
    }
    if (transaction.accountId !== accountId) return balance;

    return transaction.type === "income"
      ? addMoney(balance, transaction.amount)
      : addMoney(balance, negateMoney(transaction.amount));
  }, createMoney("0", accountCurrency));
}
