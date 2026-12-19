import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import {
  createMoneyTransaction,
  deleteMoneyTransaction,
  updateMoneyTransaction,
} from "@/application/transactions/transactionUseCases";
import type {
  MoneyTransaction,
  MoneyTransactionDraft,
  Transaction,
} from "@/domain/transactions/types";
import {
  moneyTransactionToLegacy,
  type AccountCurrencyMap,
  type CurrencyFractionDigits,
} from "@/infrastructure/adapters/legacyTransactionAdapter";
import { AsyncStorageTransactionRepository } from "@/infrastructure/repositories/asyncStorageTransactionRepository";
import type { Account } from "@/shared/accounts/accountTypes";
import { CURRENCIES, DEFAULT_CURRENCY_CODE } from "@/shared/lib/currencies";

const transactionRepository = new AsyncStorageTransactionRepository(AsyncStorage);
const currencyFractionDigits: CurrencyFractionDigits = Object.fromEntries(
  CURRENCIES.map((currency) => [currency.code, currency.fractionDigits]),
);

function getAccountCurrencyMap(accounts: readonly Account[]): AccountCurrencyMap {
  return Object.fromEntries(
    accounts.map((account) => [
      account.id,
      account.currencyCode ?? DEFAULT_CURRENCY_CODE,
    ]),
  );
}

export async function loadSavedTransactions(
  accounts: readonly Account[],
): Promise<MoneyTransaction[]> {
  return transactionRepository.loadAll(
    getAccountCurrencyMap(accounts),
    currencyFractionDigits,
  );
}

type TransactionContextValue = {
  /** Compatibility projection for existing screens; never persist this array. */
  transactions: Transaction[];
  /** Canonical exact-money transaction collection. */
  moneyTransactions: MoneyTransaction[];
  addMoneyTransaction: (draft: MoneyTransactionDraft) => void;
  updateMoneyTransaction: (id: string, draft: MoneyTransactionDraft) => void;
  deleteTransaction: (id: string) => void;
};

const TransactionContext = createContext<TransactionContextValue | null>(null);

function createTransactionId(): string {
  return `transaction-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function TransactionProvider({
  initialTransactions,
  children,
}: PropsWithChildren<{ initialTransactions: MoneyTransaction[] }>) {
  const [moneyTransactions, setMoneyTransactions] =
    useState<MoneyTransaction[]>(initialTransactions);
  const transactionsRef = useRef(initialTransactions);

  const commitTransactions = useCallback(
    (nextTransactions: MoneyTransaction[]) => {
      transactionsRef.current = nextTransactions;
      setMoneyTransactions(nextTransactions);

      void transactionRepository.saveAll(nextTransactions).catch((error) => {
        console.warn("Failed to save exact-money transactions", error);
      });
    },
    [],
  );

  const addMoneyTransaction = useCallback(
    (draft: MoneyTransactionDraft) => {
      commitTransactions(
        createMoneyTransaction(
          transactionsRef.current,
          draft,
          createTransactionId(),
        ),
      );
    },
    [commitTransactions],
  );

  const updateMoneyTransactionCommand = useCallback(
    (id: string, draft: MoneyTransactionDraft) => {
      commitTransactions(
        updateMoneyTransaction(transactionsRef.current, id, draft),
      );
    },
    [commitTransactions],
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      commitTransactions(
        deleteMoneyTransaction(transactionsRef.current, id),
      );
    },
    [commitTransactions],
  );

  const transactions = useMemo(
    () =>
      moneyTransactions.map((transaction) =>
        moneyTransactionToLegacy(transaction, currencyFractionDigits),
      ),
    [moneyTransactions],
  );

  const value = useMemo(
    () => ({
      transactions,
      moneyTransactions,
      addMoneyTransaction,
      updateMoneyTransaction: updateMoneyTransactionCommand,
      deleteTransaction,
    }),
    [
      transactions,
      moneyTransactions,
      addMoneyTransaction,
      updateMoneyTransactionCommand,
      deleteTransaction,
    ],
  );

  return (
    <TransactionContext.Provider value={value}>
      {children}
    </TransactionContext.Provider>
  );
}

export function useTransactions(): TransactionContextValue {
  const context = useContext(TransactionContext);
  if (!context) {
    throw new Error("useTransactions must be used inside TransactionProvider");
  }
  return context;
}
