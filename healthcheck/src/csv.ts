// Minimal RFC 4180 CSV parser. Handles quoted fields, escaped quotes ("")
// and CRLF/LF line endings. Header names are lowercased and trimmed.

export type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const records = tokenize(text.replace(/^﻿/, ""));
  if (records.length === 0) return [];
  const header = records[0].map((h) => h.trim().toLowerCase());
  const rows: Row[] = [];
  for (const rec of records.slice(1)) {
    if (rec.length === 1 && rec[0].trim() === "") continue; // blank line
    const row: Row = {};
    header.forEach((h, i) => {
      row[h] = (rec[i] ?? "").trim();
    });
    rows.push(row);
  }
  return rows;
}

function tokenize(text: string): string[][] {
  const out: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      record.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      out.push(record);
      record = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || record.length > 0) {
    record.push(field);
    out.push(record);
  }
  return out;
}

/** Returns the value of the first column alias present and non-empty in the row. */
export function pick(row: Row, aliases: string[]): string | undefined {
  for (const a of aliases) {
    const v = row[a];
    if (v !== undefined && v !== "") return v;
  }
  return undefined;
}
