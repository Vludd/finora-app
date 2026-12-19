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
  createTransaction as createTransactionUseCase,
  deleteTransaction as deleteTransactionUseCase,
  updateTransaction as updateTransactionUseCase,
} from "@/application/transactions/transactionUseCases";
import type {
  Transaction,
  TransactionDraft,
} from "@/domain/transactions/types";
import { AsyncStorageTransactionRepository } from "@/infrastructure/repositories/asyncStorageTransactionRepository";

const transactionRepository = new AsyncStorageTransactionRepository(AsyncStorage);

export async function loadSavedTransactions(): Promise<Transaction[]> {
  return transactionRepository.loadAll();
}

type TransactionContextValue = {
  transactions: Transaction[];
  addTransaction: (draft: TransactionDraft) => void;
  updateTransaction: (id: string, draft: TransactionDraft) => void;
  deleteTransaction: (id: string) => void;
};

const TransactionContext = createContext<TransactionContextValue | null>(null);

function createTransactionId(): string {
  return `transaction-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function TransactionProvider({
  initialTransactions,
  children,
}: PropsWithChildren<{ initialTransactions: Transaction[] }>) {
  const [transactions, setTransactions] =
    useState<Transaction[]>(initialTransactions);
  const transactionsRef = useRef(initialTransactions);

  const commitTransactions = useCallback((nextTransactions: Transaction[]) => {
    // Keep commands based on the latest snapshot, even when invoked rapidly.
    transactionsRef.current = nextTransactions;
    setTransactions(nextTransactions);

    void transactionRepository.saveAll(nextTransactions).catch((error) => {
      console.warn("Failed to save transactions", error);
    });
  }, []);

  const addTransaction = useCallback((draft: TransactionDraft) => {
    commitTransactions(
      createTransactionUseCase(
        transactionsRef.current,
        draft,
        createTransactionId(),
      ),
    );
  }, [commitTransactions]);

  const updateTransaction = useCallback(
    (id: string, draft: TransactionDraft) => {
      commitTransactions(
        updateTransactionUseCase(transactionsRef.current, id, draft),
      );
    },
    [commitTransactions],
  );

  const deleteTransaction = useCallback((id: string) => {
    commitTransactions(
      deleteTransactionUseCase(transactionsRef.current, id),
    );
  }, [commitTransactions]);

  const value = useMemo(
    () => ({
      transactions,
      addTransaction,
      updateTransaction,
      deleteTransaction,
    }),
    [transactions, addTransaction, updateTransaction, deleteTransaction],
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
