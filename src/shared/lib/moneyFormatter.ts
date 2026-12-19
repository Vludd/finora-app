import type { Money } from "../../domain/money/money";
import type { CurrencyDefinition } from "./currencies";

/**
 * Formats a Money value without converting its amount through JavaScript number.
 * Intl is used only for locale-specific grouping, digits, separators and symbol
 * placement; the monetary magnitude remains a BigInt/string throughout.
 */
export function formatMoneyExact(
  value: Money,
  currency: CurrencyDefinition,
  locale: string,
  spoiler = false,
): string {
  if (value.currency !== currency.code) {
    throw new Error(
      `Currency mismatch: ${value.currency} and ${currency.code}`,
    );
  }

  const fractionDigits = currency.fractionDigits;
  const minor = BigInt(value.amountMinor);
  const negative = minor < 0n;
  const absolute = negative ? -minor : minor;
  const scale = 10n ** BigInt(fractionDigits);
  const whole = absolute / scale;
  const fraction = fractionDigits === 0
    ? ""
    : (absolute % scale).toString().padStart(fractionDigits, "0").replace(/0+$/, "");

  const currencyParts = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.code,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).formatToParts(negative ? -1n : 1n);

  const groupedIntegerParts = new Intl.NumberFormat(locale, {
    useGrouping: true,
    maximumFractionDigits: 0,
  })
    .formatToParts(whole)
    .filter((part) => part.type === "integer" || part.type === "group");

  const localizedFraction = fraction
    ? new Intl.NumberFormat(locale, {
        useGrouping: false,
        minimumIntegerDigits: fraction.length,
        maximumFractionDigits: 0,
      }).format(BigInt(fraction))
    : "";

  let integerWritten = false;
  return currencyParts
    .map((part) => {
      if (part.type === "currency") return currency.symbol;

      if (part.type === "integer") {
        if (integerWritten) return "";
        integerWritten = true;
        return spoiler ? "••••••••" : groupedIntegerParts.map((item) => item.value).join("");
      }

      if (part.type === "group") return "";
      if (part.type === "decimal" && (spoiler || !fraction)) return "";
      if (part.type === "fraction") return spoiler ? "" : localizedFraction;

      return part.value;
    })
    .join("");
}
