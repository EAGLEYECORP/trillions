// Checks a payment against the mandate. Pure and deterministic, so the agent,
// the merchant, the bank and a dispute reviewer all reach the same answer.

import type { Constraints, Merchant, PolicyResult } from "./types.ts";

export type PaymentRequest = {
  merchant: Merchant;
  amount: number; // minor units
  currency: string;
  at: string; // ISO 8601
};

export function checkPayment(
  c: Constraints,
  spentSoFar: number,
  p: PaymentRequest,
): PolicyResult {
  const violations: string[] = [];
  if (!Number.isInteger(p.amount) || p.amount <= 0) {
    violations.push(`amount must be a positive integer in minor units (got ${p.amount})`);
  }
  if (p.currency.toUpperCase() !== c.currency.toUpperCase()) {
    violations.push(`currency ${p.currency} is not the mandate currency ${c.currency}`);
  }
  if (c.maxPerPayment !== undefined && p.amount > c.maxPerPayment) {
    violations.push(`amount ${p.amount} exceeds the per-payment limit ${c.maxPerPayment}`);
  }
  if (c.maxTotal !== undefined && spentSoFar + p.amount > c.maxTotal) {
    violations.push(
      `total ${spentSoFar + p.amount} would exceed the mandate total ${c.maxTotal} (already spent ${spentSoFar})`,
    );
  }
  if (c.allowedMerchants && !c.allowedMerchants.includes(p.merchant.id)) {
    violations.push(`merchant ${p.merchant.id} is not on the allowed list`);
  }
  if (c.allowedCategories) {
    if (!p.merchant.category || !c.allowedCategories.includes(p.merchant.category)) {
      violations.push(`category ${p.merchant.category ?? "(none)"} is not allowed`);
    }
  }
  if (c.expiresAt && Date.parse(p.at) > Date.parse(c.expiresAt)) {
    violations.push(`mandate expired at ${c.expiresAt}`);
  }
  return { allowed: violations.length === 0, violations };
}
