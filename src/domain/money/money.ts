export type Money = {
  /** Signed integer amount in the currency's minor units, serialized as a string. */
  amountMinor: string;
  /** ISO 4217 currency code. */
  currency: string;
};

export type ExcessPrecisionPolicy = "reject" | "half-up";

const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;
const INTEGER_PATTERN = /^-?\d+$/;
const DECIMAL_PATTERN = /^([+-]?)(\d*)(?:\.(\d*))?$/;

function assertCurrency(currency: string): void {
  if (!CURRENCY_CODE_PATTERN.test(currency)) {
    throw new Error(`Invalid currency code: ${currency}`);
  }
}

function assertFractionDigits(fractionDigits: number): void {
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 6) {
    throw new Error(`Invalid currency fraction digits: ${fractionDigits}`);
  }
}

function normalizeMinorUnits(amountMinor: string | bigint): string {
  const value = typeof amountMinor === "bigint" ? amountMinor.toString() : amountMinor;
  if (!INTEGER_PATTERN.test(value)) {
    throw new Error(`Invalid minor-unit amount: ${value}`);
  }

  return BigInt(value).toString();
}

export function createMoney(amountMinor: string | bigint, currency: string): Money {
  assertCurrency(currency);

  return {
    amountMinor: normalizeMinorUnits(amountMinor),
    currency,
  };
}

/**
 * Parses a decimal major-unit amount without passing through JavaScript number.
 *
 * Excess fractional digits are rejected by default. The optional half-up mode
 * exists for explicit legacy-data conversion, not ordinary user input.
 */
export function parseMoney(
  value: string,
  currency: string,
  fractionDigits: number,
  excessPrecision: ExcessPrecisionPolicy = "reject",
): Money {
  assertCurrency(currency);
  assertFractionDigits(fractionDigits);

  const normalized = value.trim();
  const match = DECIMAL_PATTERN.exec(normalized);

  if (!match || (!match[2] && !match[3])) {
    throw new Error(`Invalid monetary amount: ${value}`);
  }

  const sign = match[1] === "-" ? -1n : 1n;
  const wholePart = match[2] || "0";
  const fractionPart = match[3] ?? "";

  if (fractionPart.length > fractionDigits && excessPrecision === "reject") {
    throw new Error(
      `Amount ${value} exceeds ${fractionDigits} fractional digits for ${currency}`,
    );
  }

  const keptFraction = fractionPart.slice(0, fractionDigits).padEnd(fractionDigits, "0");
  const scale = 10n ** BigInt(fractionDigits);
  let minor = BigInt(wholePart) * scale + BigInt(keptFraction || "0");

  if (
    excessPrecision === "half-up" &&
    fractionPart.length > fractionDigits &&
    Number(fractionPart[fractionDigits]) >= 5
  ) {
    minor += 1n;
  }

  return createMoney(sign * minor, currency);
}

/** Converts a legacy floating-point value using an explicit half-up policy. */
export function fromLegacyNumber(
  value: number,
  currency: string,
  fractionDigits: number,
): Money {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid legacy monetary amount: ${value}`);
  }

  return parseMoney(
    value.toString(),
    currency,
    fractionDigits,
    "half-up",
  );
}

function assertSameCurrency(left: Money, right: Money): void {
  if (left.currency !== right.currency) {
    throw new Error(
      `Currency mismatch: ${left.currency} and ${right.currency}`,
    );
  }
}

export function addMoney(left: Money, right: Money): Money {
  assertSameCurrency(left, right);
  return createMoney(
    BigInt(left.amountMinor) + BigInt(right.amountMinor),
    left.currency,
  );
}

export function subtractMoney(left: Money, right: Money): Money {
  assertSameCurrency(left, right);
  return createMoney(
    BigInt(left.amountMinor) - BigInt(right.amountMinor),
    left.currency,
  );
}

export function negateMoney(value: Money): Money {
  return createMoney(-BigInt(value.amountMinor), value.currency);
}

export function compareMoney(left: Money, right: Money): -1 | 0 | 1 {
  assertSameCurrency(left, right);
  const leftMinor = BigInt(left.amountMinor);
  const rightMinor = BigInt(right.amountMinor);

  if (leftMinor < rightMinor) return -1;
  if (leftMinor > rightMinor) return 1;
  return 0;
}

/** Returns an exact decimal string in major units, without locale formatting. */
export function moneyToDecimalString(value: Money, fractionDigits: number): string {
  assertCurrency(value.currency);
  assertFractionDigits(fractionDigits);

  const minor = BigInt(value.amountMinor);
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const scale = 10n ** BigInt(fractionDigits);
  const whole = absolute / scale;
  const fraction = absolute % scale;

  if (fractionDigits === 0) {
    return `${negative ? "-" : ""}${whole}`;
  }

  return `${negative ? "-" : ""}${whole}.${fraction
    .toString()
    .padStart(fractionDigits, "0")}`;
}
