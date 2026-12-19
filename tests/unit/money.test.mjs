import assert from "node:assert/strict";
import test from "node:test";

import {
  addMoney,
  compareMoney,
  createMoney,
  fromLegacyNumber,
  moneyToDecimalString,
  negateMoney,
  parseMoney,
  subtractMoney,
} from "../../src/domain/money/money.ts";
import {
  calculateAccountBalanceMoney,
} from "../../src/domain/accounts/accountBalance.ts";

test("parses decimal amounts into integer minor units", () => {
  assert.deepEqual(parseMoney("1234.56", "KZT", 2), {
    amountMinor: "123456",
    currency: "KZT",
  });
});

test("supports currencies with zero and three fractional digits", () => {
  assert.equal(parseMoney("1250", "JPY", 0).amountMinor, "1250");
  assert.equal(parseMoney("12.345", "KWD", 3).amountMinor, "12345");
});

test("rejects excess fractional precision by default", () => {
  assert.throws(() => parseMoney("10.001", "KZT", 2), /exceeds 2 fractional digits/);
});

test("rejects malformed decimal strings instead of silently coercing them", () => {
  for (const value of ["", " ", "1,25", "1.2.3", "abc", ".", "1e3"]) {
    assert.throws(() => parseMoney(value, "KZT", 2));
  }
});

test("supports signed values", () => {
  assert.equal(parseMoney("-12.34", "KZT", 2).amountMinor, "-1234");
  assert.equal(parseMoney("+12.34", "KZT", 2).amountMinor, "1234");
});

test("adds and subtracts minor units without floating-point drift", () => {
  const left = parseMoney("0.10", "USD", 2);
  const right = parseMoney("0.20", "USD", 2);

  assert.equal(addMoney(left, right).amountMinor, "30");
  assert.equal(subtractMoney(right, left).amountMinor, "10");
});

test("supports amounts beyond JavaScript's safe integer range", () => {
  const left = createMoney("900719925474099312345", "KZT");
  const right = createMoney("5", "KZT");

  assert.equal(addMoney(left, right).amountMinor, "900719925474099312350");
});

test("rejects arithmetic across different currencies", () => {
  assert.throws(
    () => addMoney(parseMoney("1.00", "USD", 2), parseMoney("1.00", "EUR", 2)),
    /Currency mismatch/,
  );
});

test("compares money values exactly", () => {
  const one = parseMoney("1.00", "EUR", 2);
  const two = parseMoney("2.00", "EUR", 2);

  assert.equal(compareMoney(one, two), -1);
  assert.equal(compareMoney(two, one), 1);
  assert.equal(compareMoney(one, one), 0);
});

test("negates a value without changing its currency", () => {
  assert.deepEqual(negateMoney(parseMoney("10.25", "KZT", 2)), {
    amountMinor: "-1025",
    currency: "KZT",
  });
});

test("serializes minor units to an exact major-unit decimal string", () => {
  assert.equal(moneyToDecimalString(createMoney("-123456", "KZT"), 2), "-1234.56");
  assert.equal(moneyToDecimalString(createMoney("1250", "JPY"), 0), "1250");
});

test("legacy number conversion uses explicit half-up rounding", () => {
  assert.equal(fromLegacyNumber(1.005, "KZT", 2).amountMinor, "101");
  assert.equal(fromLegacyNumber(12.345, "KWD", 3).amountMinor, "12345");
});

test("rejects invalid currencies, fraction digits, and non-finite legacy values", () => {
  assert.throws(() => createMoney("100", "US"), /Invalid currency code/);
  assert.throws(() => parseMoney("1.00", "KZT", -1), /Invalid currency fraction digits/);
  assert.throws(() => fromLegacyNumber(Number.NaN, "KZT", 2), /Invalid legacy monetary amount/);
});


const moneyTransaction = (overrides) => ({
  id: "money-transaction-1",
  type: "expense",
  amount: parseMoney("0.00", "KZT", 2),
  toAmount: null,
  accountId: "account-a",
  categoryId: null,
  toAccountId: null,
  date: "2026-12-19T12:00:00.000Z",
  note: "",
  ...overrides,
});

test("exact balance calculator aggregates income, expense, and transfers", () => {
  const transactions = [
    moneyTransaction({ type: "income", amount: parseMoney("100.00", "KZT", 2) }),
    moneyTransaction({ type: "expense", amount: parseMoney("24.50", "KZT", 2) }),
    moneyTransaction({
      type: "transfer",
      amount: parseMoney("15.00", "KZT", 2),
      toAmount: parseMoney("14.75", "USD", 2),
      accountId: "account-a",
      toAccountId: "account-b",
    }),
    moneyTransaction({
      type: "transfer",
      amount: parseMoney("8.00", "USD", 2),
      toAmount: parseMoney("8.25", "KZT", 2),
      accountId: "account-c",
      toAccountId: "account-a",
    }),
  ];

  assert.deepEqual(
    calculateAccountBalanceMoney("account-a", "KZT", transactions),
    createMoney("6875", "KZT"),
  );
  assert.deepEqual(
    calculateAccountBalanceMoney("account-b", "USD", transactions),
    createMoney("1475", "USD"),
  );
});

test("exact balance calculator rejects a transfer amount in the wrong account currency", () => {
  const invalidTransfer = moneyTransaction({
    type: "transfer",
    amount: parseMoney("10.00", "KZT", 2),
    toAmount: null,
    accountId: "account-a",
    toAccountId: "account-b",
  });

  assert.throws(
    () => calculateAccountBalanceMoney("account-b", "USD", [invalidTransfer]),
    /Currency mismatch/,
  );
});

test("exact balance calculator returns a zero balance in the requested currency", () => {
  assert.deepEqual(
    calculateAccountBalanceMoney("account-empty", "JPY", []),
    createMoney("0", "JPY"),
  );
});


import {
  adaptLegacyTransactions,
} from "../../src/infrastructure/adapters/legacyTransactionAdapter.ts";

test("legacy transaction adapter preserves currencies and converts amounts to minor units", () => {
  const legacyTransactions = [
    {
      id: "income-1",
      type: "income",
      amount: 1234.56,
      toAmount: null,
      accountId: "kzt-account",
      categoryId: "salary",
      toAccountId: null,
      date: "2026-12-19T12:00:00.000Z",
      note: "Salary",
    },
    {
      id: "transfer-1",
      type: "transfer",
      amount: 10_000,
      toAmount: 9.25,
      accountId: "kzt-account",
      categoryId: null,
      toAccountId: "usd-account",
      date: "2026-12-19T12:00:00.000Z",
      note: "Exchange",
    },
  ];

  const adapted = adaptLegacyTransactions(
    legacyTransactions,
    { "kzt-account": "KZT", "usd-account": "USD" },
    { KZT: 2, USD: 2 },
  );

  assert.equal(adapted[0].amount.amountMinor, "123456");
  assert.equal(adapted[0].amount.currency, "KZT");
  assert.equal(adapted[0].toAmount, null);
  assert.equal(adapted[1].amount.amountMinor, "1000000");
  assert.equal(adapted[1].amount.currency, "KZT");
  assert.equal(adapted[1].toAmount.amountMinor, "925");
  assert.equal(adapted[1].toAmount.currency, "USD");
});

test("legacy adapter preserves the old fallback for transfers without destination amount", () => {
  const [adapted] = adaptLegacyTransactions(
    [{
      id: "legacy-transfer",
      type: "transfer",
      amount: 100,
      toAmount: null,
      accountId: "kzt-account",
      categoryId: null,
      toAccountId: "usd-account",
      date: "2026-12-19T12:00:00.000Z",
      note: "",
    }],
    { "kzt-account": "KZT", "usd-account": "USD" },
    { KZT: 2, USD: 2 },
  );

  assert.equal(adapted.toAmount.amountMinor, "10000");
  assert.equal(adapted.toAmount.currency, "USD");
});

test("legacy adapter fails closed when account currency metadata is missing", () => {
  assert.throws(
    () => adaptLegacyTransactions(
      [{
        id: "orphan",
        type: "expense",
        amount: 10,
        toAmount: null,
        accountId: "missing-account",
        categoryId: null,
        toAccountId: null,
        date: "2026-12-19T12:00:00.000Z",
        note: "",
      }],
      {},
      { KZT: 2 },
    ),
    /source account currency is missing/,
  );
});


test("exact balance calculator rejects transfers without a destination or to the same account", () => {
  const missingDestination = moneyTransaction({
    type: "transfer",
    amount: parseMoney("10.00", "KZT", 2),
    toAmount: null,
    accountId: "account-a",
    toAccountId: null,
  });
  const selfTransfer = moneyTransaction({
    type: "transfer",
    amount: parseMoney("10.00", "KZT", 2),
    toAmount: parseMoney("10.00", "KZT", 2),
    accountId: "account-a",
    toAccountId: "account-a",
  });

  assert.throws(
    () => calculateAccountBalanceMoney("account-a", "KZT", [missingDestination]),
    /has no destination account/,
  );
  assert.throws(
    () => calculateAccountBalanceMoney("account-a", "KZT", [selfTransfer]),
    /cannot target its source account/,
  );
});

test("exact balance calculator rejects non-positive transaction amounts", () => {
  const invalidExpense = moneyTransaction({
    type: "expense",
    amount: createMoney("0", "KZT"),
  });

  assert.throws(
    () => calculateAccountBalanceMoney("account-a", "KZT", [invalidExpense]),
    /must have a positive amount/,
  );
});
