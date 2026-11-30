import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatCurrency(amount) {
  const numericAmount = Number(amount ?? 0);
  if (!Number.isFinite(numericAmount)) {
    throw new TypeError("Currency amount must be a finite number");
  }
  return inrFormatter.format(numericAmount);
}

export function sumCurrencyAmounts(amounts) {
  const totalPaise = amounts.reduce((sum, amount) => {
    const numericAmount = Number(amount ?? 0);
    if (!Number.isFinite(numericAmount)) {
      throw new TypeError("Currency amount must be a finite number");
    }
    return sum + Math.round((numericAmount + Number.EPSILON) * 100);
  }, 0);
  return totalPaise / 100;
}

export function formatDate(value, options = { month: "short", day: "numeric", year: "numeric" }) {
  if (!value) return "—";
  const date = value instanceof Date
    ? value
    : new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  return new Intl.DateTimeFormat("en-US", options).format(date);
}

export function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}
