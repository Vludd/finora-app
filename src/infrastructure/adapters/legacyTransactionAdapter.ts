import { fromLegacyNumber } from "../../domain/money/money.ts";
import type { MoneyTransaction } from "../../domain/transactions/types";
import type { LegacyTransaction } from "../legacy/legacyTransactionTypes";

export type CurrencyFractionDigits = Readonly<Record<string, number>>;
export type AccountCurrencyMap = Readonly<Record<string, string>>;

/**
 * Converts the persisted AsyncStorage transaction shape into the exact-money
 * domain model without changing the stored data.
 *
 * For legacy transfers without `toAmount`, the old behavior is preserved:
 * the source numeric amount is interpreted in the destination account currency.
 */
export function adaptLegacyTransactions(
  transactions: LegacyTransaction[],
  accountCurrencies: AccountCurrencyMap,
  currencyFractionDigits: CurrencyFractionDigits,
): MoneyTransaction[] {
  return transactions.map((transaction) => {
    const sourceCurrency = accountCurrencies[transaction.accountId];
    if (!sourceCurrency) {
      throw new Error(
        `Cannot migrate transaction ${transaction.id}: source account currency is missing`,
      );
    }

    const sourceFractionDigits = currencyFractionDigits[sourceCurrency];
    if (sourceFractionDigits === undefined) {
      throw new Error(`Missing fraction digits for currency ${sourceCurrency}`);
    }

    if (!Number.isFinite(transaction.amount) || transaction.amount <= 0) {
      throw new Error(`Invalid amount in transaction ${transaction.id}`);
    }

    if (transaction.type !== "transfer") {
      return {
        ...transaction,
        amount: fromLegacyNumber(
          transaction.amount,
          sourceCurrency,
          sourceFractionDigits,
        ),
        toAmount: null,
      };
    }

    if (!transaction.toAccountId) {
      if (transaction.toAmount !== null) {
        throw new Error(
          `Cannot migrate transaction ${transaction.id}: destination account is missing`,
        );
      }

      return {
        ...transaction,
        amount: fromLegacyNumber(
          transaction.amount,
          sourceCurrency,
          sourceFractionDigits,
        ),
        toAmount: null,
      };
    }

    const destinationCurrency = accountCurrencies[transaction.toAccountId];
    if (!destinationCurrency) {
      throw new Error(
        `Cannot migrate transaction ${transaction.id}: destination account currency is missing`,
      );
    }

    const destinationFractionDigits =
      currencyFractionDigits[destinationCurrency];
    if (destinationFractionDigits === undefined) {
      throw new Error(`Missing fraction digits for currency ${destinationCurrency}`);
    }

    const creditedAmount = transaction.toAmount ?? transaction.amount;
    if (!Number.isFinite(creditedAmount) || creditedAmount <= 0) {
      throw new Error(`Invalid destination amount in transaction ${transaction.id}`);
    }

    return {
      ...transaction,
      amount: fromLegacyNumber(
        transaction.amount,
        sourceCurrency,
        sourceFractionDigits,
      ),
      toAmount: fromLegacyNumber(
        creditedAmount,
        destinationCurrency,
        destinationFractionDigits,
      ),
    };
  });
}

