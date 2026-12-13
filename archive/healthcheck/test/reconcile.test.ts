import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../src/csv.ts";
import { toCents, toDay } from "../src/parse.ts";
import { runHealthCheck } from "../src/reconcile.ts";

const sample = (name: string) =>
  parseCsv(readFileSync(new URL(`../sample/${name}`, import.meta.url), "utf8"));

test("toCents handles commas, parentheses, signs and rounding", () => {
  assert.equal(toCents("1,234.56"), 123456);
  assert.equal(toCents("-12.30"), -1230);
  assert.equal(toCents("(12.30)"), -1230);
  assert.equal(toCents("$5"), 500);
  assert.equal(toCents("0.125"), 13);
  assert.equal(toCents(""), 0);
  assert.throws(() => toCents("abc"));
});

test("toDay accepts ISO and US dates", () => {
  assert.equal(toDay("2026-11-03"), toDay("11/03/2026"));
  assert.equal(toDay("2026-11-04 13:22:01") - toDay("2026-11-03"), 1);
});

test("parseCsv handles quoted commas and escaped quotes", () => {
  const rows = parseCsv('a,b\r\n"1,000","say ""hi"""\r\n');
  assert.deepEqual(rows, [{ a: "1,000", b: 'say "hi"' }]);
});

test("sample data: finds the missing deposit, orphan deposit and short payout", () => {
  const r = runHealthCheck({
    payouts: sample("payouts.csv"),
    bank: sample("bank.csv"),
    balance: sample("balance.csv"),
  });
  assert.deepEqual(r.matched.map((m) => m.payout.id), ["po_001", "po_002", "po_004"]);
  assert.deepEqual(r.missingDeposits.map((p) => p.id), ["po_003"]);
  assert.deepEqual(r.orphanDeposits.map((t) => t.amount), [64000]);
  assert.deepEqual(r.skippedPayouts.map((p) => p.id), ["po_005"]);
  assert.equal(r.integrityIssues.length, 1);
  assert.equal(r.integrityIssues[0].payout.id, "po_001");
  assert.equal(r.integrityIssues[0].difference, -213);
  assert.equal(r.payoutsChecked, 4);
  assert.deepEqual(r.summary, {
    grossCharges: 568000,
    refunds: -5000,
    disputes: -15000,
    other: 0,
    fees: 18152,
    net: 529848,
  });
});

test("matching prefers a Stripe-described deposit and respects the date window", () => {
  const payouts = [{ id: "po_x", amount: "100.00", "arrival date (utc)": "2026-01-10", status: "paid" }];
  const bank = [
    { date: "2026-01-10", description: "CUSTOMER WIRE", amount: "100.00" },
    { date: "2026-01-12", description: "STRIPE TRANSFER", amount: "100.00" },
    { date: "2026-01-30", description: "STRIPE TRANSFER", amount: "100.00" },
  ];
  const r = runHealthCheck({ payouts, bank });
  assert.equal(r.matched.length, 1);
  assert.equal(r.matched[0].deposit.description, "STRIPE TRANSFER");
  assert.equal(r.matched[0].dayDiff, 2);
  // The Jan 30 Stripe deposit is outside the window and has no payout.
  assert.equal(r.orphanDeposits.length, 1);
  assert.equal(r.summary, null);
});

test("bank exports with separate credit/debit columns", () => {
  const payouts = [{ id: "po_y", amount: "50.00", arrival_date: "2026-02-01" }];
  const bank = [
    { "posted date": "02/02/2026", memo: "Stripe payout", credit: "50.00", debit: "" },
    { "posted date": "02/03/2026", memo: "Rent", credit: "", debit: "2000.00" },
  ];
  const r = runHealthCheck({ payouts, bank });
  assert.equal(r.matched.length, 1);
  assert.equal(r.missingDeposits.length, 0);
});
