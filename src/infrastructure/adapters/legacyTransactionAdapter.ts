import { fromLegacyNumber, moneyToDecimalString } from "../../domain/money/money.ts";
import type {
  MoneyTransaction,
  MoneyTransactionDraft,
  Transaction,
  TransactionDraft,
} from "../../domain/transactions/types";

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
  transactions: Transaction[],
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


/**
 * Transitional boundary used by the current UI/context API.
 *
 * The domain and input parsing remain exact in minor units. The existing
 * TransactionContext and persisted legacy schema still use numbers, so this
 * adapter converts only at that boundary. Minor-unit values outside the
 * safe-integer range are rejected rather than silently losing precision.
 */
function moneyToLegacyNumber(
  amount: MoneyTransaction["amount"],
  fractionDigits: number,
): number {
  const minor = BigInt(amount.amountMinor);
  const absoluteMinor = minor < 0n ? -minor : minor;

  if (absoluteMinor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(
      `Amount ${amount.amountMinor} ${amount.currency} exceeds the safe legacy range`,
    );
  }

  const legacyValue = Number(
    moneyToDecimalString(amount, fractionDigits),
  );

  if (!Number.isFinite(legacyValue)) {
    throw new Error(`Cannot convert ${amount.currency} amount to legacy number`);
  }

  return legacyValue;
}

export function moneyTransactionDraftToLegacy(
  draft: MoneyTransactionDraft,
  currencyFractionDigits: CurrencyFractionDigits,
): TransactionDraft {
  const sourceDigits = currencyFractionDigits[draft.amount.currency];
  if (sourceDigits === undefined) {
    throw new Error(`Missing fraction digits for currency ${draft.amount.currency}`);
  }

  let toAmount: number | null = null;
  if (draft.toAmount) {
    const destinationDigits =
      currencyFractionDigits[draft.toAmount.currency];
    if (destinationDigits === undefined) {
      throw new Error(
        `Missing fraction digits for currency ${draft.toAmount.currency}`,
      );
    }
    toAmount = moneyToLegacyNumber(draft.toAmount, destinationDigits);
  }

  return {
    ...draft,
    amount: moneyToLegacyNumber(draft.amount, sourceDigits),
    toAmount,
  };
}


/** Read-only compatibility projection for screens not yet migrated to Money. */
export function moneyTransactionToLegacy(
  transaction: MoneyTransaction,
  currencyFractionDigits: CurrencyFractionDigits,
): Transaction {
  const sourceDigits = currencyFractionDigits[transaction.amount.currency];
  if (sourceDigits === undefined) {
    throw new Error(`Missing fraction digits for currency ${transaction.amount.currency}`);
  }

  let toAmount: number | null = null;
  if (transaction.toAmount) {
    const destinationDigits =
      currencyFractionDigits[transaction.toAmount.currency];
    if (destinationDigits === undefined) {
      throw new Error(
        `Missing fraction digits for currency ${transaction.toAmount.currency}`,
      );
    }
    toAmount = moneyToLegacyNumber(transaction.toAmount, destinationDigits);
  }

  return {
    ...transaction,
    amount: moneyToLegacyNumber(transaction.amount, sourceDigits),
    toAmount,
  };
}
