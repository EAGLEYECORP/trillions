// Parsing helpers for money and dates. Money is kept as integer cents.

/** "1,234.56" | "-12.30" | "(12.30)" | "$5" -> cents (integer). */
export function toCents(raw: string | undefined): number {
  if (raw === undefined) return 0;
  let s = raw.trim();
  if (s === "") return 0;
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[$,\s]/g, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  }
  if (s === "" || !/^\d*(\.\d+)?$/.test(s)) {
    throw new Error(`Not a money amount: "${raw}"`);
  }
  const [whole, frac = ""] = s.split(".");
  let cents = Number(whole || "0") * 100 + Number((frac + "00").slice(0, 2));
  if (frac.length > 2 && Number(frac[2]) >= 5) cents += 1; // round half up
  return negative ? -cents : cents;
}

/** Parses "YYYY-MM-DD[ HH:MM[:SS]]" or "MM/DD/YYYY" into a UTC day number. */
export function toDay(raw: string | undefined): number {
  if (!raw) throw new Error("Missing date");
  const s = raw.trim();
  let y: number;
  let m: number;
  let d: number;
  let match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  } else if ((match = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) {
    m = Number(match[1]);
    d = Number(match[2]);
    y = Number(match[3]);
  } else {
    throw new Error(`Unrecognized date: "${raw}"`);
  }
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function dayToIso(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

export function fmt(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString("en-US");
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, "0")}`;
}
