// Stripe Books Health Check: reconciliation engine.
//
// Inputs (plain CSV exports a founder can download in two minutes):
//   - Stripe payouts            (Dashboard > Balances > Payouts > Export)
//   - Stripe balance history    (Dashboard > Balances > Export, itemized; optional)
//   - Bank statement            (any bank CSV with date, description, amount)
//
// Checks:
//   1. Every paid Stripe payout lands in the bank (same amount, within a date window).
//   2. No Stripe-looking bank deposit is left without a payout.
//   3. Each payout equals the net of the balance transactions it settled.
//   4. Gross charges, refunds, disputes and fees, as the P&L should show them.

import { type Row, pick } from "./csv.ts";
import { toCents, toDay } from "./parse.ts";

export type Payout = {
  id: string;
  amount: number; // cents
  currency: string;
  arrivalDay: number;
  status: string;
};

export type BalanceTxn = {
  id: string;
  type: string;
  amount: number; // gross, cents
  fee: number; // cents, positive = cost
  net: number; // cents
  payoutId?: string;
};

export type BankTxn = {
  index: number;
  day: number;
  description: string;
  amount: number; // cents, positive = money in
};

export type PayoutMatch = { payout: Payout; deposit: BankTxn; dayDiff: number };

export type PayoutIntegrity = {
  payout: Payout;
  settledNet: number;
  difference: number; // payout.amount - settledNet
};

export type Summary = {
  grossCharges: number;
  refunds: number;
  disputes: number;
  other: number;
  fees: number;
  net: number;
};

export type HealthReport = {
  matched: PayoutMatch[];
  missingDeposits: Payout[]; // paid payouts with no bank deposit
  orphanDeposits: BankTxn[]; // Stripe-looking deposits with no payout
  skippedPayouts: Payout[]; // failed / canceled / pending / in transit
  integrityIssues: PayoutIntegrity[];
  payoutsChecked: number;
  summary: Summary | null;
};

const STRIPE_DESC = /stripe/i;

// ---------- normalization ----------

export function readPayouts(rows: Row[]): Payout[] {
  return rows.map((r) => ({
    id: pick(r, ["id", "payout id", "payout_id"]) ?? "",
    amount: toCents(pick(r, ["amount"])),
    currency: (pick(r, ["currency"]) ?? "usd").toLowerCase(),
    arrivalDay: toDay(pick(r, ["arrival date (utc)", "arrival_date", "arrival date", "date"])),
    status: (pick(r, ["status"]) ?? "paid").toLowerCase(),
  }));
}

export function readBalanceTxns(rows: Row[]): BalanceTxn[] {
  return rows.map((r) => {
    const amount = toCents(pick(r, ["amount", "gross"]));
    const fee = toCents(pick(r, ["fee"]));
    const netRaw = pick(r, ["net"]);
    return {
      id: pick(r, ["id", "balance_transaction_id"]) ?? "",
      type: (pick(r, ["type", "reporting_category"]) ?? "").toLowerCase(),
      amount,
      fee,
      net: netRaw !== undefined ? toCents(netRaw) : amount - fee,
      payoutId: pick(r, ["automatic_payout_id", "payout_id", "payout", "transfer"]),
    };
  });
}

export function readBank(rows: Row[]): BankTxn[] {
  return rows.map((r, index) => {
    let amount: number;
    const single = pick(r, ["amount"]);
    if (single !== undefined) {
      amount = toCents(single);
    } else {
      const credit = toCents(pick(r, ["credit", "deposit", "deposits"]));
      const debit = toCents(pick(r, ["debit", "withdrawal", "withdrawals"]));
      amount = Math.abs(credit) - Math.abs(debit);
    }
    return {
      index,
      day: toDay(pick(r, ["date", "posted date", "posting date", "transaction date"])),
      description: pick(r, ["description", "memo", "name", "details"]) ?? "",
      amount,
    };
  });
}

// ---------- checks ----------

export function matchPayouts(
  payouts: Payout[],
  bank: BankTxn[],
  windowDays = 3,
): Pick<HealthReport, "matched" | "missingDeposits" | "orphanDeposits" | "skippedPayouts"> {
  const isMatchable = (p: Payout) => p.status === "paid" && p.amount > 0;
  const paid = payouts.filter(isMatchable).sort((a, b) => a.arrivalDay - b.arrivalDay);
  const skippedPayouts = payouts.filter((p) => !isMatchable(p));
  const used = new Set<number>();
  const matched: PayoutMatch[] = [];
  const missingDeposits: Payout[] = [];

  for (const p of paid) {
    let best: { txn: BankTxn; diff: number; score: number } | null = null;
    for (const t of bank) {
      if (used.has(t.index) || t.amount !== p.amount) continue;
      const diff = t.day - p.arrivalDay;
      if (Math.abs(diff) > windowDays) continue;
      // Prefer a deposit described as Stripe, then the closest date.
      const score = (STRIPE_DESC.test(t.description) ? 0 : 100) + Math.abs(diff);
      if (!best || score < best.score) best = { txn: t, diff, score };
    }
    if (best) {
      used.add(best.txn.index);
      matched.push({ payout: p, deposit: best.txn, dayDiff: best.diff });
    } else {
      missingDeposits.push(p);
    }
  }

  const orphanDeposits = bank.filter(
    (t) => !used.has(t.index) && t.amount > 0 && STRIPE_DESC.test(t.description),
  );
  return { matched, missingDeposits, orphanDeposits, skippedPayouts };
}

export function checkPayoutIntegrity(
  payouts: Payout[],
  txns: BalanceTxn[],
): { issues: PayoutIntegrity[]; checked: number } {
  const netByPayout = new Map<string, number>();
  for (const t of txns) {
    if (!t.payoutId || t.type === "payout") continue;
    netByPayout.set(t.payoutId, (netByPayout.get(t.payoutId) ?? 0) + t.net);
  }
  const issues: PayoutIntegrity[] = [];
  let checked = 0;
  for (const p of payouts) {
    if (p.status !== "paid") continue;
    const settledNet = netByPayout.get(p.id);
    if (settledNet === undefined) continue; // no itemized data for this payout
    checked++;
    const difference = p.amount - settledNet;
    if (difference !== 0) issues.push({ payout: p, settledNet, difference });
  }
  return { issues, checked };
}

export function summarize(txns: BalanceTxn[]): Summary {
  const s: Summary = { grossCharges: 0, refunds: 0, disputes: 0, other: 0, fees: 0, net: 0 };
  for (const t of txns) {
    if (t.type === "payout") continue;
    s.fees += t.fee;
    s.net += t.net;
    if (t.type === "charge" || t.type === "payment") {
      s.grossCharges += t.amount;
    } else if (t.type === "refund" || t.type === "payment_refund") {
      s.refunds += t.amount;
    } else if (t.type.startsWith("dispute") || t.type === "adjustment") {
      s.disputes += t.amount;
    } else {
      s.other += t.amount;
    }
  }
  return s;
}

export function runHealthCheck(input: {
  payouts: Row[];
  bank: Row[];
  balance?: Row[];
  windowDays?: number;
}): HealthReport {
  const payouts = readPayouts(input.payouts);
  const bank = readBank(input.bank);
  const matching = matchPayouts(payouts, bank, input.windowDays ?? 3);
  let integrityIssues: PayoutIntegrity[] = [];
  let payoutsChecked = 0;
  let summary: Summary | null = null;
  if (input.balance) {
    const txns = readBalanceTxns(input.balance);
    const integrity = checkPayoutIntegrity(payouts, txns);
    integrityIssues = integrity.issues;
    payoutsChecked = integrity.checked;
    summary = summarize(txns);
  }
  return { ...matching, integrityIssues, payoutsChecked, summary };
}
