// Bank statement PDFs, read without AI: each parser takes the positioned text pdf.js extracts and returns transactions.
// Brought over from Manaa (src/lib/pdf-bank-parsers.ts), where they were built and tested against real statements.
export interface PdfTextItem {text:string;x:number;y:number;width:number;height:number}
export interface PdfPageData {pageNumber:number;width:number;height:number;items:PdfTextItem[]}

// ─── Types ───────────────────────────────────────────────────

export interface PdfParsedRow {
  date: string;
  description: string;
  amount: number;
  type: "credit" | "debit";
  balance?: number;
}

export interface BankParserResult {
  bank: string;
  rows: PdfParsedRow[];
}

// ─── Row grouping helper ─────────────────────────────────────

function groupIntoRows(items: PdfTextItem[], tolerance = 4): PdfTextItem[][] {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: PdfTextItem[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const lastY = rows[rows.length - 1][0].y;
    if (Math.abs(sorted[i].y - lastY) <= tolerance) {
      rows[rows.length - 1].push(sorted[i]);
    } else {
      rows.push([sorted[i]]);
    }
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

function rowText(row: PdfTextItem[]): string {
  return row.map((i) => i.text).join(" ");
}

function itemsInXRange(row: PdfTextItem[], xStart: number, xEnd: number): string {
  return row
    .filter((i) => i.x >= xStart - 8 && i.x <= xEnd + 8)
    .map((i) => i.text)
    .join(" ")
    .trim();
}

// ─── Number parsing ──────────────────────────────────────────

function parseAmt(str: string): number {
  if (!str) return 0;
  const cleaned = str.replace(/[,\s]/g, "").replace(/[^0-9.\-]/g, "");
  return parseFloat(cleaned) || 0;
}

// ─── Date parsing (DD/MM/YYYY, DD-MMM-YYYY, etc.) ────────────

const MONTH_MAP: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

function tryParseSingleDate(trimmed: string): string {
  // DD/MM/YYYY or DD-MM-YYYY
  const numMatch = trimmed.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (numMatch) {
    const d = numMatch[1].padStart(2, "0");
    const m = numMatch[2].padStart(2, "0");
    let y = numMatch[3];
    if (y.length === 2) y = "20" + y;
    return `${y}-${m}-${d}`;
  }

  // DD-MMM-YYYY or DD-MMM-YY
  const mMatch = trimmed.match(/^(\d{1,2})[\/\-\.\s]+([A-Za-z]{3})[\/\-\.\s,]+(\d{2,4})$/);
  if (mMatch) {
    const d = mMatch[1].padStart(2, "0");
    const m = MONTH_MAP[mMatch[2].toLowerCase()] || "01";
    let y = mMatch[3];
    if (y.length === 2) y = "20" + y;
    return `${y}-${m}-${d}`;
  }

  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return trimmed;

  return "";
}

export function parseNigerianDate(str: string): string {
  if (!str) return "";
  const trimmed = str.trim();

  // Strip trailing time like "09:18:52 am"
  const noTime = trimmed.replace(/\s+\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?/i, "").trim();

  // Try full string first (with and without time stripped)
  for (const candidate of [noTime, trimmed]) {
    const full = tryParseSingleDate(candidate);
    if (full) return full;
  }

  // Handle concatenated dates like "04-JAN-26 04-JAN-26" — try each space-separated segment
  const segments = noTime.split(/\s+/);
  for (const seg of segments) {
    const result = tryParseSingleDate(seg);
    if (result) return result;
  }

  // Handle "DD MMM YY" (space-separated date parts)
  if (segments.length >= 3) {
    const result = tryParseSingleDate(`${segments[0]}-${segments[1]}-${segments[2]}`);
    if (result) return result;
  }

  return "";
}

// ─── Bank detection ──────────────────────────────────────────

export type BankId = "gtbank" | "firstbank" | "access" | "uba" | "zenith" | "pocketapp" | "kuda" | "sterling" | "opay" | "moniepoint" | "unknown";

interface BankSignature {
  id: BankId;
  label: string;
  patterns: RegExp[];
}

const BANK_SIGNATURES: BankSignature[] = [
  {
    id: "kuda",
    label: "Kuda Bank",
    patterns: [/kuda\s*(mf|microfinance)?\s*bank/i, /kudabank/i, /kuda\.com/i],
  },
  {
    id: "pocketapp",
    label: "PocketApp",
    patterns: [/pocketapp/i, /pocket\s*app/i, /piggyvest/i, /pocket\s*user/i, /pocket_p2p/i, /pocket_disburse/i, /pocket_funding/i],
  },
  {
    id: "access",
    label: "Access Bank",
    patterns: [/access\s*bank/i, /access\s*plc/i, /diamond\s*bank/i, /\*901#\s*access/i],
  },
  {
    id: "gtbank",
    label: "GTBank",
    patterns: [/guaranty\s*trust/i, /gtbank/i, /gtb\s*plc/i],
  },
  {
    id: "firstbank",
    label: "First Bank",
    patterns: [/first\s*bank/i, /first\s*bank\s*of\s*nigeria/i],
  },
  {
    id: "uba",
    label: "UBA",
    patterns: [/united\s*bank\s*for\s*africa/i],
  },
  {
    id: "zenith",
    label: "Zenith Bank",
    patterns: [/zenith\s*bank/i, /zenith\s*plc/i],
  },
  {
    id: "sterling",
    label: "Sterling Bank",
    patterns: [/sterling\s*bank/i, /sterling\.ng/i, /www\.sterling\.ng/i],
  },
  {
    id: "opay",
    label: "OPay",
    patterns: [/opay/i, /opayweb\.com/i, /opay\s*digital/i],
  },
  {
    id: "moniepoint",
    label: "Moniepoint",
    patterns: [/moniepoint/i, /moniepoint\s*microfinance/i, /moniepoint\s*mfb/i],
  },
];

function detectBank(pages: PdfPageData[]): BankId {
  // Check ALL pages for bank identifiers (PocketApp IDs appear in transaction rows)
  const textToCheck = pages
    .flatMap((p) => p.items.map((i) => i.text))
    .join(" ");

  for (const sig of BANK_SIGNATURES) {
    for (const pattern of sig.patterns) {
      if (pattern.test(textToCheck)) return sig.id;
    }
  }
  return "unknown";
}

// ─── Header detection (find the transaction table header row) ─

const HEADER_KEYWORDS = [
  "date", "trans date", "transaction date", "value date", "posting date", "posted date", "full date",
  "description", "narration", "details", "particulars", "remarks", "memo",
  "debit", "credit", "withdrawal", "deposit", "amount",
  "balance", "closing balance",
];

function findHeaderRow(allRows: PdfTextItem[][]): { index: number; row: PdfTextItem[]; endIndex: number } | null {
  const DATE_KEYWORDS = ["date", "trans date", "transaction date", "value date", "posting date", "posted date"];
  
  for (let i = 0; i < allRows.length; i++) {
    const text = rowText(allRows[i]).toLowerCase();
    let matches = 0;
    let hasDate = false;
    for (const kw of HEADER_KEYWORDS) {
      if (text.includes(kw)) {
        matches++;
        if (DATE_KEYWORDS.includes(kw)) hasDate = true;
      }
    }
    // Must have at least 3 keyword matches AND include a date-related keyword
    if (matches >= 3 && hasDate) {
      let endIndex = i;
      if (i + 1 < allRows.length) {
        const nextText = rowText(allRows[i + 1]).toLowerCase();
        const nextMatches = HEADER_KEYWORDS.filter(kw => nextText.includes(kw)).length;
        if (nextMatches >= 1) {
          const mergedRow = mergeHeaderRows(allRows[i], allRows[i + 1]);
          endIndex = i + 1;
          return { index: i, row: mergedRow, endIndex };
        }
      }
      return { index: i, row: allRows[i], endIndex };
    }
    
    // Also try merging with next row first, then check (for split headers like "Posted" / "Date")
    if (matches >= 1 && i + 1 < allRows.length) {
      const nextText = rowText(allRows[i + 1]).toLowerCase();
      const combinedText = text + " " + nextText;
      let combinedMatches = 0;
      let combinedHasDate = false;
      for (const kw of HEADER_KEYWORDS) {
        if (combinedText.includes(kw)) {
          combinedMatches++;
          if (DATE_KEYWORDS.includes(kw)) combinedHasDate = true;
        }
      }
      if (combinedMatches >= 3 && combinedHasDate) {
        const mergedRow = mergeHeaderRows(allRows[i], allRows[i + 1]);
        return { index: i, row: mergedRow, endIndex: i + 1 };
      }
    }
  }
  return null;
}

/**
 * Merge two header rows by combining vertically-aligned items.
 * E.g., "Posted" (row1) + "Date" (row2) at same X → "Posted Date"
 */
function mergeHeaderRows(row1: PdfTextItem[], row2: PdfTextItem[]): PdfTextItem[] {
  const merged: PdfTextItem[] = [];
  const used2 = new Set<number>();

  for (const item1 of row1) {
    // Find item in row2 that's vertically aligned (within 20px X tolerance)
    const match2Idx = row2.findIndex((item2, idx) => !used2.has(idx) && Math.abs(item2.x - item1.x) < 20);
    if (match2Idx !== -1) {
      used2.add(match2Idx);
      merged.push({
        ...item1,
        text: `${item1.text} ${row2[match2Idx].text}`,
      });
    } else {
      merged.push(item1);
    }
  }

  // Add any unmatched items from row2
  for (let i = 0; i < row2.length; i++) {
    if (!used2.has(i)) merged.push(row2[i]);
  }

  return merged.sort((a, b) => a.x - b.x);
}

// ─── Column position detection from header row ───────────────

interface ColumnPositions {
  date?: { x: number; label: string };
  description?: { x: number; label: string };
  debit?: { x: number; label: string };
  credit?: { x: number; label: string };
  amount?: { x: number; label: string };
  balance?: { x: number; label: string };
}

function detectColumns(headerRow: PdfTextItem[]): ColumnPositions {
  const cols: ColumnPositions = {};

  // First pass: try to match individual items
  for (const item of headerRow) {
    const lower = item.text.toLowerCase().trim();

    if (!cols.date && /\b(posted\s*date|trans\.?\s*date|transaction\s*date|value\s*date|posting\s*date|full\s*date)\b/i.test(lower)) {
      cols.date = { x: item.x, label: item.text };
    } else if (!cols.date && /^date$/i.test(lower)) {
      cols.date = { x: item.x, label: item.text };
    } else if (!cols.description && /\b(description|narration|details|particulars|remarks|memo)\b/i.test(lower)) {
      cols.description = { x: item.x, label: item.text };
    } else if (!cols.debit && /\bdebit\b/i.test(lower)) {
      cols.debit = { x: item.x, label: item.text };
    } else if (!cols.debit && /\b(withdrawal|withdrawals)\b/i.test(lower)) {
      cols.debit = { x: item.x, label: item.text };
    } else if (!cols.credit && /\bcredit\b/i.test(lower)) {
      cols.credit = { x: item.x, label: item.text };
    } else if (!cols.credit && /\b(deposit|deposits)\b/i.test(lower)) {
      cols.credit = { x: item.x, label: item.text };
    } else if (!cols.amount && /\bamount\b/i.test(lower) && !/debit|credit/i.test(lower)) {
      cols.amount = { x: item.x, label: item.text };
    } else if (!cols.balance && /\bbalance\b/i.test(lower)) {
      cols.balance = { x: item.x, label: item.text };
    }
  }

  return cols;
}

// ─── Column boundary calculation ─────────────────────────────

interface ColBoundary {
  name: string;
  xStart: number;
  xEnd: number;
}

function buildColumnBoundaries(cols: ColumnPositions, pageWidth: number): ColBoundary[] {
  const entries: { name: string; x: number }[] = [];
  if (cols.date) entries.push({ name: "date", x: cols.date.x });
  if (cols.description) entries.push({ name: "description", x: cols.description.x });
  if (cols.debit) entries.push({ name: "debit", x: cols.debit.x });
  if (cols.credit) entries.push({ name: "credit", x: cols.credit.x });
  if (cols.amount) entries.push({ name: "amount", x: cols.amount.x });
  if (cols.balance) entries.push({ name: "balance", x: cols.balance.x });

  entries.sort((a, b) => a.x - b.x);

  return entries.map((entry, i) => {
    const xStart = i === 0 ? 0 : (entries[i - 1].x + entry.x) / 2;
    const xEnd = i === entries.length - 1 ? pageWidth : (entry.x + entries[i + 1].x) / 2;
    return { name: entry.name, xStart, xEnd };
  });
}

// ─── Generic row parser ──────────────────────────────────────

function isDateLike(str: string): boolean {
  return /^\d{1,2}[\/\-\.\s]/.test(str.trim()) || /^\d{4}-\d{2}-\d{2}$/.test(str.trim());
}

const SKIP_PATTERNS = [
  /^opening\s*balance/i,
  /^closing\s*balance/i,
  /^total/i,
  /^brought\s*forward/i,
  /^carried\s*forward/i,
  /^statement\s*(of|for)/i,
  /^page\s*\d/i,
  /^account\s*(number|name|type)/i,
  /^branch/i,
  /^currency/i,
  /^customer/i,
];

function shouldSkipRow(text: string): boolean {
  return SKIP_PATTERNS.some((p) => p.test(text.trim()));
}

// ─── PocketApp dedicated parser ──────────────────────────────

function parsePocketApp(pages: PdfPageData[]): PdfParsedRow[] {
  const rows: PdfParsedRow[] = [];
  
  for (const page of pages) {
    const textRows = groupIntoRows(page.items);
    
    for (let i = 0; i < textRows.length; i++) {
      const text = rowText(textRows[i]);
      
      // PocketApp rows start with optional row number then DD-MM-YYYY HH:MM:SS
      const dateMatch = text.match(/(?:^\d+\s+)?(\d{2}-\d{2}-\d{4})\s+(\d{2}:\d{2}:\d{2})/);
      if (!dateMatch) continue;
      
      const dateStr = dateMatch[1]; // DD-MM-YYYY
      const parts = dateStr.split("-");
      if (parts.length !== 3) continue;
      const parsedDate = `${parts[2]}-${parts[1]}-${parts[0]}`; // YYYY-MM-DD
      
      // Find amount: look for number patterns like -14,500.00 or 10,000.00 near end
      // The row text format: "... description pocket_xxx_yyy -amount balance" or "... ₦ amount balance"
      // Extract all number-like tokens from the row items, using position
      const items = textRows[i];
      const sortedByX = [...items].sort((a, b) => b.x - a.x); // rightmost first
      
      // The rightmost number is balance, second rightmost is amount
      const numbers: { value: number; x: number }[] = [];
      for (const item of sortedByX) {
        const cleaned = item.text.replace(/[₦,\s]/g, "").trim();
        if (/^-?\d+(\.\d+)?$/.test(cleaned) && cleaned !== "") {
          numbers.push({ value: parseFloat(cleaned), x: item.x });
        }
      }
      
      if (numbers.length < 1) continue;
      
      let amount: number;
      let balance: number | undefined;
      let type: "credit" | "debit";
      
      if (numbers.length >= 2) {
        // Rightmost = balance, next = amount
        balance = Math.abs(numbers[0].value);
        amount = Math.abs(numbers[1].value);
        type = numbers[1].value < 0 ? "debit" : "credit";
      } else {
        amount = Math.abs(numbers[0].value);
        type = numbers[0].value < 0 ? "debit" : "credit";
      }
      
      if (amount === 0) continue;
      
      // Extract description: everything between time and pocket_/stamp_ transaction ID
      const afterTime = text.replace(/^\d+\s+/, "").replace(/^\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2}\s*/, "");
      // Remove am/pm prefix if present
      const cleanedDesc = afterTime.replace(/^[ap]m\s*/i, "");
      // Remove transaction ID and numbers from end
      const desc = cleanedDesc
        .replace(/\s*(pocket_\S+|stamp_\S+)\s.*$/, "")
        .replace(/\s+[\d,₦\-\.]+\s*$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      
      rows.push({
        date: parsedDate,
        description: desc || "Transaction",
        amount,
        type,
        balance,
      });
    }
  }
  
  return rows;
}

// ─── Access Bank dedicated parser ────────────────────────────
// Format: Posted Date | Value Date | Description | Debit (NGN) | Credit (NGN) | Balance (NGN)
// Dates: DD-MMM-YY (e.g. 01-FEB-26). Dash "-" means zero for debit/credit columns.
// Descriptions can span multiple PDF rows (continuation rows have no date in date column).

function parseAccessBank(pages: PdfPageData[]): PdfParsedRow[] {
  const allRows: PdfParsedRow[] = [];

  for (const page of pages) {
    const textRows = groupIntoRows(page.items, 4);

    const header = findHeaderRow(textRows);
    if (!header) {
      continue;
    }

    const cols = detectColumns(header.row);

    if (!cols.date || (!cols.debit && !cols.credit)) {
      continue;
    }

    const boundaries = buildColumnBoundaries(cols, page.width);
    const getBound = (name: string) => boundaries.find((b) => b.name === name);

    const dateBound = getBound("date");
    const descBound = getBound("description");
    const debitBound = getBound("debit");
    const creditBound = getBound("credit");
    const balanceBound = getBound("balance");

    if (!dateBound || !descBound) continue;

    for (let i = header.endIndex + 1; i < textRows.length; i++) {
      const row = textRows[i];
      const fullText = rowText(row);

      if (shouldSkipRow(fullText)) continue;

      const dateStr = itemsInXRange(row, dateBound.xStart, dateBound.xEnd);
      const parsedDate = parseNigerianDate(dateStr);

      if (!parsedDate) {
        // No date = continuation of previous description (multi-line)
        if (allRows.length > 0) {
          const extra = itemsInXRange(row, descBound.xStart, descBound.xEnd).trim();
          if (extra && extra !== "-") {
            allRows[allRows.length - 1].description = (allRows[allRows.length - 1].description + " " + extra).trim();
          }
        }
        continue;
      }

      const desc = itemsInXRange(row, descBound.xStart, descBound.xEnd);
      const debitStr = debitBound ? itemsInXRange(row, debitBound.xStart, debitBound.xEnd) : "";
      const creditStr = creditBound ? itemsInXRange(row, creditBound.xStart, creditBound.xEnd) : "";
      const balanceStr = balanceBound ? itemsInXRange(row, balanceBound.xStart, balanceBound.xEnd) : "";

      // Treat "-" as zero (Access Bank uses dash when column doesn't apply)
      const debitAmt = debitStr && debitStr.trim() !== "-" ? parseAmt(debitStr) : 0;
      const creditAmt = creditStr && creditStr.trim() !== "-" ? parseAmt(creditStr) : 0;

      let amount = 0;
      let type: "credit" | "debit" = "debit";

      if (creditAmt > 0) {
        amount = creditAmt;
        type = "credit";
      } else if (debitAmt > 0) {
        amount = debitAmt;
        type = "debit";
      } else {
        // Row has a date but no amount — likely "Opening Balance" or header repeat
        continue;
      }

      allRows.push({
        date: parsedDate,
        description: desc || fullText,
        amount,
        type,
        balance: balanceStr && balanceStr.trim() !== "-" ? parseAmt(balanceStr) : undefined,
      });
    }
  }

  return allRows;
}

// ─── Kuda Bank dedicated parser ──────────────────────────────
// Format: Date/Time | Money In | Money out | Category | To / From | Description | Balance
// Date/Time: DD/MM/YY HH:MM:SS (2-digit year). Amounts are ₦-prefixed.
// "Money In" = credit, "Money out" = debit. "To / From" used as description.
//
// Uses its own header finder because "Money In"/"Money out" are not in HEADER_KEYWORDS,
// and the Kuda header can be split across two PDF rows.

function findKudaColumns(page: PdfPageData, textRows: PdfTextItem[][]): {
  headerEndIndex: number;
  dateX: number;
  moneyInX: number | null;
  moneyOutX: number | null;
  toFromX: number | null;
  descX: number | null;
  balanceX: number | null;
} | null {
  for (let i = 0; i < textRows.length; i++) {
    const rowTxt = rowText(textRows[i]).toLowerCase();
    // Kuda header always has "money" somewhere in it
    if (!rowTxt.includes("money")) continue;

    // Combine this row and the next to handle split headers (e.g. "Money" | "In")
    const combined: PdfTextItem[] = [
      ...textRows[i],
      ...(i + 1 < textRows.length ? textRows[i + 1] : []),
    ];
    const sorted = [...combined].sort((a, b) => a.x - b.x);

    let dateX: number | null = null;
    let moneyInX: number | null = null;
    let moneyOutX: number | null = null;
    let toFromX: number | null = null;
    let descX: number | null = null;
    let balanceX: number | null = null;
    // Track which items contributed to "Money In" so we don't reuse for "Money out"
    const usedIdx = new Set<number>();

    // First pass: single-item matches ("Money In", "Money out", "Balance", etc.)
    for (let j = 0; j < sorted.length; j++) {
      const t = sorted[j].text.toLowerCase().trim();
      if (!dateX && t.includes("date")) { dateX = sorted[j].x; usedIdx.add(j); }
      else if (!moneyInX && /^money\s*in$/i.test(t)) { moneyInX = sorted[j].x; usedIdx.add(j); }
      else if (!moneyOutX && /^money\s*out$/i.test(t)) { moneyOutX = sorted[j].x; usedIdx.add(j); }
      else if (!balanceX && t === "balance") { balanceX = sorted[j].x; usedIdx.add(j); }
      else if (!descX && t === "description") { descX = sorted[j].x; usedIdx.add(j); }
      else if (!toFromX && (t === "from" || t === "to/from" || t === "to / from")) { toFromX = sorted[j].x; usedIdx.add(j); }
    }

    // Second pass: two-item matches ("Money" + "In", "Money" + "out")
    for (let j = 0; j < sorted.length; j++) {
      if (usedIdx.has(j)) continue;
      const t = sorted[j].text.toLowerCase().trim();
      if (t !== "money") continue;
      // Look for the nearest unused item to the right with "in" or "out"
      for (let k = j + 1; k < sorted.length && k <= j + 3; k++) {
        if (usedIdx.has(k)) continue;
        const t2 = sorted[k].text.toLowerCase().trim();
        if (!moneyInX && t2 === "in") {
          moneyInX = sorted[j].x;
          usedIdx.add(j); usedIdx.add(k);
          break;
        } else if (!moneyOutX && t2 === "out") {
          moneyOutX = sorted[j].x;
          usedIdx.add(j); usedIdx.add(k);
          break;
        }
      }
    }

    if (moneyInX === null && moneyOutX === null) continue; // Not a Kuda header

    // Fallback: use leftmost item for date if still null
    if (!dateX && sorted.length > 0) dateX = sorted[0].x;

    // Fallback: use rightmost item for balance if still null
    if (!balanceX && sorted.length > 0) balanceX = sorted[sorted.length - 1].x;

    const nextRowHasContent = i + 1 < textRows.length &&
      (rowText(textRows[i + 1]).toLowerCase().includes("in") ||
       rowText(textRows[i + 1]).toLowerCase().includes("out"));
    const headerEndIndex = nextRowHasContent ? i + 1 : i;


    return { headerEndIndex, dateX: dateX!, moneyInX, moneyOutX, toFromX, descX, balanceX };
  }
  return null;
}

// Kuda timestamp: "02/07/25 06:45:16" — DD/MM/YY + space + HH:MM:SS
const KUDA_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{2})\s+\d{2}:\d{2}:\d{2}$/;

function parseKudaDate(str: string): string {
  // The date cell contains "DD/MM/YY HH:MM:SS" — sometimes split across items
  const m = str.trim().match(/^(\d{2})\/(\d{2})\/(\d{2})\b/);
  if (!m) return "";
  const [, dd, mm, yy] = m;
  return `20${yy}-${mm}-${dd}`;
}

/**
 * Fallback for Kuda: handles the two-row-per-transaction PDF structure.
 *
 * Kuda PDFs render each transaction with the date "DD/MM/YY" on its own PDF
 * row, and the time "HH:MM:SS" + amounts on the NEXT row. We track a pending
 * date and combine it with the following row that has amounts.
 *
 * Structure per transaction:
 *   Row A: "02/07/25"  (date only — leftmost item matches DD/MM/YY)
 *   Row B: "06:45:16  ₦7,000.00  inward  transfer  ...  ₦9,105.56"
 */
// Real Kuda PDF structure (from debug logs):
//   Row A (optional): "Payee Name"               ← above date
//   Row B: "DD/MM/YY | inward/outward [| desc]"  ← DATE row
//   Row C: "₦amount | ref | ₦balance"            ← AMOUNTS row (before time!)
//   Row D: "HH:MM:SS | transfer [| ref]"         ← TIME row (last)
//
// State machine: detect date row → wait for amounts row → emit transaction
function parseKudaByTimestamp(pages: PdfPageData[]): PdfParsedRow[] {
  // Each transaction is fully contained in one row:
  //   "DD/MM/YY" | "₦txAmt" | "type" | "description..." | "₦balance"
  // The following row contains only the time + reference — we skip it.
  const DATE_RE = /^\d{2}\/\d{2}\/\d{2}$/;
  const TYPE_KW = /^(inward|outward|local|airtime|bills|spend|transfer|funds)$/i;

  const isNairaItem = (text: string) => {
    const t = text.trim();
    if (!t.startsWith("₦")) return false;
    const clean = t.replace(/[₦,\s]/g, "");
    return /^\d[\d.]*$/.test(clean) && clean.length > 0;
  };

  const rows: PdfParsedRow[] = [];

  for (const page of pages) {
    const textRows = groupIntoRows(page.items, 4);

    for (const row of textRows) {
      const sortedByX = [...row].sort((a, b) => a.x - b.x);
      const firstText = sortedByX[0]?.text.trim() ?? "";

      if (!DATE_RE.test(firstText)) continue;

      const parsedDate = parseKudaDate(firstText);
      if (!parsedDate || shouldSkipRow(rowText(row))) continue;

      // Rightmost ₦ item = balance, second rightmost = tx amount
      const nairaItems = [...sortedByX]
        .filter(it => isNairaItem(it.text))
        .sort((a, b) => b.x - a.x);
      if (nairaItems.length < 2) continue;

      const balanceAmt = parseAmt(nairaItems[0].text);
      const txAmt = parseAmt(nairaItems[1].text);
      if (txAmt === 0) continue;

      const full = rowText(row);
      const txnType: "credit" | "debit" = /outward|spend|airtime|bills/i.test(full)
        ? "debit"
        : "credit";

      // Description: items that are not the date, not ₦ amounts, not type keywords, not time tokens
      const rightmostAmtX = nairaItems[0].x;
      const descItems = sortedByX.filter(it => {
        const t = it.text.trim();
        if (it === sortedByX[0]) return false; // skip date
        if (isNairaItem(t)) return false;
        if (TYPE_KW.test(t)) return false;
        if (/^\d{2}:\d{2}:\d{2}$/.test(t)) return false;
        if (it.x >= rightmostAmtX - 5) return false;
        return true;
      });

      const description = descItems.map(it => it.text.trim()).join(" ").trim() || "Transaction";

      rows.push({
        date: parsedDate,
        description,
        amount: txAmt,
        type: txnType,
        balance: balanceAmt || undefined,
      });
    }
  }

  return rows;
}

function parseKudaBank(pages: PdfPageData[]): PdfParsedRow[] {
  return parseKudaByTimestamp(pages);
}

// ─── OPay dedicated parser ────────────────────────────────────
// Columns: Trans. Time | Value Date | Description | Debit(₦) | Credit(₦) | Balance After(₦) | Channel | Transaction Reference
// Trans. Time: "02 Mar 2026 02:28:23" — date + time in one column
// Empty amounts: "--" (double dash). No ₦ prefix on data rows.
// Strategy: rows starting with "DD Mon YYYY" date; 3 rightmost numeric/"--" = balance, credit, debit
function parseOPay(pages: PdfPageData[]): PdfParsedRow[] {
  const allRows: PdfParsedRow[] = [];

  const isAmtOrDash = (text: string) => {
    const t = text.trim();
    if (t === "--") return true;
    return /^\d[\d,]*\.\d{2}$/.test(t);
  };

  const parseAmtOrDash = (text: string) => {
    if (text.trim() === "--") return 0;
    return parseAmt(text);
  };

  let inSavingsSection = false;
  let prevBalance: number | null = null;

  for (const page of pages) {
    const textRows = groupIntoRows(page.items, 4);

    for (const row of textRows) {
      // Stop at the Savings Account section — it's a separate account and
      // importing it would double-count internal OWealth transfers.
      const rText = rowText(row);
      if (/savings\s+account/i.test(rText)) {
        inSavingsSection = true;
      }
      if (inSavingsSection) continue;

      const sorted = [...row].sort((a, b) => a.x - b.x);
      if (!sorted.length) continue;

      // Trans. Time column starts with "DD Mon YYYY HH:MM:SS"
      // Only anchor on rows where first item contains a time component — this
      // distinguishes Trans. Time from Value Date (which has no time) and
      // prevents each transaction from being parsed twice.
      const firstText = sorted[0].text.trim();
      const hasTime = /\d{2}:\d{2}:\d{2}/.test(firstText) ||
        (sorted.length > 1 && /\d{2}:\d{2}:\d{2}/.test(sorted[1].text.trim()));
      if (!hasTime) continue;

      let parsedDate = parseNigerianDate(firstText);
      if (!parsedDate && sorted.length > 1) {
        parsedDate = parseNigerianDate(`${firstText} ${sorted[1].text.trim()}`);
      }
      if (!parsedDate) continue;
      if (shouldSkipRow(rowText(row))) continue;

      // Collect all amount/"--" items, sorted right to left
      const amtItems = [...sorted].reverse().filter(it => isAmtOrDash(it.text));
      // Need at least 2: balance + one of debit/credit
      if (amtItems.length < 2) continue;

      const balance = parseAmtOrDash(amtItems[0].text);
      const credit = parseAmtOrDash(amtItems[1].text);
      const debit = amtItems.length >= 3 ? parseAmtOrDash(amtItems[2].text) : 0;

      if (credit === 0 && debit === 0) continue;

      // Skip reversed/failed debits: OPay shows them in the statement but excludes them
      // from Total Debit. They're identifiable because the balance doesn't change.
      // Only apply when both balances are > 0 to avoid false matches on "--" rows.
      if (debit > 0 && credit === 0 && balance > 0 && prevBalance !== null && prevBalance > 0 && Math.abs(balance - prevBalance) < 0.01) continue;

      // Description: text items between date area and amount columns (skip Channel like "Mobile")
      const rightmostAmtX = amtItems[0].x;
      const descItems = sorted.filter(it => {
        if (it.x >= rightmostAmtX - 5) return false;
        if (isAmtOrDash(it.text)) return false;
        if (parseNigerianDate(it.text)) return false; // skip value date
        if (/^\d{2}:\d{2}:\d{2}$/.test(it.text.trim())) return false; // skip time
        if (/^(mobile|pos|web|atm|ussd|bank)$/i.test(it.text.trim())) return false; // skip channel
        // Skip the trans time itself
        if (it === sorted[0]) return false;
        return true;
      });
      const description = descItems.map(it => it.text).join(" ").trim() || "Transaction";

      const txnType = credit > 0 ? "credit" : "debit";
      const txnAmt = credit > 0 ? credit : debit;

      prevBalance = balance;

      allRows.push({
        date: parsedDate,
        description,
        amount: txnAmt,
        type: txnType,
        balance: balance || undefined,
      });
    }
  }

  return allRows;
}

// ─── Sterling Bank dedicated parser ──────────────────────────
// Format: Trans Date | Value Date | Ref | Channel | Narration | Money In | Money Out | Balance
// Date: DD/Mon/YYYY. Amounts shown as "30,000.00" or "-" (dash = empty).
// The table header is rendered as an IMAGE in the PDF — not extractable text.
// Strategy: find date-starting rows, then take the rightmost numeric/-dash items
// as balance (rightmost), money out (2nd), money in (3rd from right).
function parseSterlingBank(pages: PdfPageData[]): PdfParsedRow[] {
  const allRows: PdfParsedRow[] = [];

  const isAmtOrDash = (text: string) => {
    const t = text.trim();
    if (t === "-") return true;
    return /^\d[\d,]*\.\d{2}$/.test(t);
  };

  const parseAmtOrDash = (text: string) => {
    if (text.trim() === "-") return 0;
    return parseAmt(text);
  };

  for (const page of pages) {
    const textRows = groupIntoRows(page.items, 4);

    for (const row of textRows) {
      // Sort left to right
      const sorted = [...row].sort((a, b) => a.x - b.x);
      if (!sorted.length) continue;

      // First item must be a date
      const parsedDate = parseNigerianDate(sorted[0].text);
      if (!parsedDate) continue;

      if (shouldSkipRow(rowText(row))) continue;

      // Collect rightmost items that are amounts or "-"
      // Right to left: balance, moneyOut, moneyIn
      const amtItems = [...sorted].reverse().filter(it => isAmtOrDash(it.text));
      if (amtItems.length < 2) continue;

      const balance = parseAmtOrDash(amtItems[0].text);
      const moneyOut = parseAmtOrDash(amtItems[1].text);
      const moneyIn = amtItems.length >= 3 ? parseAmtOrDash(amtItems[2].text) : 0;

      if (moneyIn === 0 && moneyOut === 0) continue;

      // Narration: text items between the date area and the amount columns
      const rightmostAmtX = amtItems[0].x;
      const narrationItems = sorted.filter(it => {
        if (it === sorted[0]) return false; // skip date
        if (it.x >= rightmostAmtX - 5) return false; // skip amounts
        if (isAmtOrDash(it.text)) return false;
        // Skip value date (second date-like item)
        if (parseNigerianDate(it.text)) return false;
        return true;
      });
      const narration = narrationItems.map(it => it.text).join(" ").trim() || "Transaction";

      allRows.push({
        date: parsedDate,
        description: narration,
        amount: moneyIn > 0 ? moneyIn : moneyOut,
        type: moneyIn > 0 ? "credit" : "debit",
        balance: balance || undefined,
      });
    }
  }

  return allRows;
}

// ─── GTBank dedicated parser ─────────────────────────────────
// GTBank PDFs are LANDSCAPE (width ~842). The table is TRANSPOSED:
//   Each FIELD TYPE occupies a distinct Y level across the whole page
//   Each TRANSACTION occupies a distinct X position within that Y level
//
// Y levels (approx, consistent across all pages):
//   ~542: Trans. Date    ~478: Value. Date    ~413: Reference
//   ~333: Debits         ~?: Credits          ~172: Balance
//   ~92:  Originating Branch                  ~5:   Remarks
//
// Strategy: find the Y of each field by scanning for label keywords,
// then for each page collect items at each Y level and match by X position.
function parseGTBank(pages: PdfPageData[]): PdfParsedRow[] {
  const Y_TOL = 6;

  // Step 1: Find Y levels by scanning ALL items for label keywords
  // Labels appear at the leftmost X of each Y level
  let dateY: number | null = null;
  let debitY: number | null = null;
  let creditY: number | null = null;
  let balanceY: number | null = null;
  let remarksY: number | null = null;

  for (const page of pages.slice(0, 3)) {
    for (const item of page.items) {
      const t = item.text.toLowerCase().trim();
      if (!dateY && /^(trans\.?|trans\.\s*date|transaction\s*date)$/.test(t)) dateY = item.y;
      if (!debitY && t === "debits") debitY = item.y;
      if (!creditY && t === "credits") creditY = item.y;
      if (!balanceY && t === "balance") balanceY = item.y;
      if (!remarksY && t === "remarks") remarksY = item.y;
    }
    if (debitY && creditY && balanceY && dateY) break;
  }


  // Fallback: derive Y levels from data patterns if labels weren't found
  if (!dateY || !debitY || !balanceY) {
    for (const page of pages.slice(0, 3)) {
      const yGroups = groupIntoRows(page.items, Y_TOL);
      for (const group of yGroups) {
        const texts = group.map(it => it.text.trim());
        const dateCount = texts.filter(t => !!parseNigerianDate(t)).length;
        if (dateCount >= 3 && !dateY) { dateY = group[0].y; continue; }
        const amtCount = texts.filter(t => /^\d[\d,]*\.\d{2}$/.test(t)).length;
        if (amtCount >= 3) {
          // Amount rows: identify by position relative to dateY
          // Balances typically have larger values; debits/credits smaller
          // Use the Y ordering: balance is between date and remarks
          if (!balanceY) balanceY = group[0].y;
          else if (!debitY) debitY = group[0].y;
          else if (!creditY) creditY = group[0].y;
        }
      }
      if (dateY && debitY && balanceY) break;
    }
  }

  if (!dateY || (!debitY && !creditY) || !balanceY) {
    return [];
  }

  // Step 2: For each page, collect items at each Y level and match by X
  const rows: PdfParsedRow[] = [];

  for (const page of pages) {
    const atY = (targetY: number) =>
      page.items
        .filter(it => Math.abs(it.y - targetY) <= Y_TOL)
        .sort((a, b) => a.x - b.x);

    // Get all date items for this page, skip non-dates
    const dateItems = atY(dateY).filter(it => !!parseNigerianDate(it.text));
    if (!dateItems.length) continue;

    const debitItems = debitY ? atY(debitY) : [];
    const creditItems = creditY ? atY(creditY) : [];
    const balanceItems = atY(balanceY);
    const remarksItems = remarksY ? atY(remarksY) : [];

    // For each transaction (date item), find its X range and collect matching field values
    for (let i = 0; i < dateItems.length; i++) {
      const parsedDate = parseNigerianDate(dateItems[i].text);
      if (!parsedDate) continue;

      const xMid = dateItems[i].x;
      const xLo = i === 0 ? -Infinity : (dateItems[i - 1].x + xMid) / 2;
      const xHi = i === dateItems.length - 1 ? Infinity : (xMid + dateItems[i + 1].x) / 2;

      const inRange = (items: PdfTextItem[]) =>
        items.filter(it => it.x > xLo && it.x <= xHi);

      const debitStr = inRange(debitItems).map(it => it.text).join(" ");
      const creditStr = inRange(creditItems).map(it => it.text).join(" ");
      const balanceStr = inRange(balanceItems).map(it => it.text).join(" ");
      const desc = inRange(remarksItems).map(it => it.text).join(" ").trim();

      const debitAmt = parseAmt(debitStr);
      const creditAmt = parseAmt(creditStr);

      if (debitAmt === 0 && creditAmt === 0) continue;

      rows.push({
        date: parsedDate,
        description: desc || "Transaction",
        amount: creditAmt > 0 ? creditAmt : debitAmt,
        type: creditAmt > 0 ? "credit" : "debit",
        balance: parseAmt(balanceStr) || undefined,
      });
    }
  }

  return rows;
}

// ─── Moniepoint dedicated parser ─────────────────────────────
// Format: Date | Narration | Reference | Debit | Credit | Balance
// Date: ISO 8601 "2026-03-31T08:38:20" (sometimes split across two visual rows in the PDF).
// Each transfer generates 3 rows: main debit, VAT_OUTPUT (₦1.50), STAMPDUTY (₦50.00).
// All 3 rows are included in Total Debits — so we import them all as separate transactions.
// Anchor: rows where first item matches /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.
function parseMoniepoint(pages: PdfPageData[]): PdfParsedRow[] {
  const allRows: PdfParsedRow[] = [];

  const isAmt = (text: string) => /^\d[\d,]*\.\d{2}$/.test(text.trim());

  for (const page of pages) {
    const textRows = groupIntoRows(page.items, 8);

    for (let i = 0; i < textRows.length; i++) {
      const row = textRows[i];
      const sorted = [...row].sort((a, b) => a.x - b.x);
      if (!sorted.length) continue;

      // Anchor on ISO date rows. pdfjs splits "2026-03-31T08:38:20" into two text items:
      // "2026-03-31T08:" and "38:20" at slightly different Y positions. The pattern
      // matches the first part — date + optional partial time.
      const firstText = sorted[0].text.trim();
      const isoDatePattern = /^(\d{4}-\d{2}-\d{2})(T[\d:]*)?$/;

      if (!isoDatePattern.test(firstText)) continue;


      // Extract YYYY-MM-DD as string
      const parsedDate = firstText.substring(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(parsedDate)) continue;

      // If this row has no amount items, the amounts may be on a continuation row —
      // merge the next row in that case.
      let workRow = [...sorted];
      const amtItems = workRow.filter(it => isAmt(it.text));
      if (amtItems.length === 0 && i + 1 < textRows.length) {
        const nextSorted = [...textRows[i + 1]].sort((a, b) => a.x - b.x);
        workRow = [...workRow, ...nextSorted];
        i++; // consume next row
      }

      // Re-sort and re-collect amounts
      workRow.sort((a, b) => a.x - b.x);
      const amts = [...workRow].reverse().filter(it => isAmt(it.text));
      // Need at least balance + one of debit/credit
      if (amts.length < 2) continue;

      const balance = parseAmt(amts[0].text);
      const credit  = parseAmt(amts[1].text);
      const debit   = amts.length >= 3 ? parseAmt(amts[2].text) : 0;

      if (credit === 0 && debit === 0) continue;

      // Description: items between the date/time area and the amount columns
      const rightmostAmtX = amts[0].x;
      const descItems = workRow.filter(it => {
        if (it.x >= rightmostAmtX - 5) return false;
        if (isAmt(it.text)) return false;
        const t = it.text.trim();
        // Skip date/time tokens (full or partial)
        if (/^\d{4}-\d{2}-\d{2}/.test(t)) return false;
        if (/^T?\d{2}:\d{2}(:\d{2})?$/.test(t)) return false; // "T08:", "38:20", "07:51"
        // Skip reference column items (contain pipe separator)
        if (/\|/.test(t)) return false;
        return true;
      });

      let description = descItems.map(it => it.text).join(" ").trim() || "Transaction";
      // Normalise known fee narrations
      description = description
        .replace(/\bVAT_OUTPUT\b/gi, "VAT")
        .replace(/\bSTAMPDUTY\b/gi, "Stamp Duty");
      // Strip everything from first pipe onward (reference column bleeds into description)
      description = description.replace(/\s*\|[\s\S]*$/, "").trim();

      const txnType = credit > 0 ? "credit" : "debit";
      const txnAmt  = credit > 0 ? credit : debit;

      allRows.push({
        date: parsedDate,
        description,
        amount: txnAmt,
        type: txnType,
        balance: balance || undefined,
      });
    }
  }

  return allRows;
}

// ─── Main parse function ─────────────────────────────────────

export function parseBankStatementPdf(pages: PdfPageData[], forcedBankId?: BankId): BankParserResult {
  const bank = forcedBankId || detectBank(pages);
  const bankLabel = BANK_SIGNATURES.find((s) => s.id === bank)?.label || "Unknown Bank";

  // Use dedicated parser for PocketApp
  if (bank === "pocketapp") {
    const rows = parsePocketApp(pages);
    return { bank: bankLabel, rows };
  }

  // Use dedicated parser for Access Bank (handles multi-line descriptions & dash columns)
  if (bank === "access") {
    const rows = parseAccessBank(pages);
    return { bank: bankLabel, rows };
  }

  // Use dedicated parser for Kuda Bank (Money In / Money out columns)
  if (bank === "kuda") {
    const rows = parseKudaBank(pages);
    return { bank: bankLabel, rows };
  }

  // Use dedicated parser for OPay
  if (bank === "opay") {
    const rows = parseOPay(pages);
    return { bank: bankLabel, rows };
  }

  // Use dedicated parser for Sterling Bank (Money In | Money Out columns)
  if (bank === "sterling") {
    const rows = parseSterlingBank(pages);
    return { bank: bankLabel, rows };
  }

  // Use dedicated parser for GTBank (Trans. Date | Debits | Credits | Balance | Remarks)
  if (bank === "gtbank") {
    const rows = parseGTBank(pages);
    return { bank: bankLabel, rows };
  }

  // Use dedicated parser for Moniepoint (ISO date | Narration | Ref | Debit | Credit | Balance)
  if (bank === "moniepoint") {
    const rows = parseMoniepoint(pages);
    return { bank: bankLabel, rows };
  }
  
  const allRows: PdfParsedRow[] = [];

  for (const page of pages) {
    const textRows = groupIntoRows(page.items);
    
    // Log first 5 rows for debugging
    for (let r = 0; r < Math.min(textRows.length, 10); r++) {
    }
    
    const header = findHeaderRow(textRows);
    if (!header) {
      continue;
    }

    const cols = detectColumns(header.row);

    // Need at least date + (debit/credit or amount)
    if (!cols.date || (!cols.debit && !cols.credit && !cols.amount)) {
      continue;
    }

    const boundaries = buildColumnBoundaries(cols, page.width);

    const getBoundary = (name: string) => boundaries.find((b) => b.name === name);

    let rowsProcessed = 0;
    // Process data rows (everything after header)
    for (let i = header.endIndex + 1; i < textRows.length; i++) {
      const row = textRows[i];
      const fullText = rowText(row);

      if (shouldSkipRow(fullText)) continue;

      // Extract values by column position
      const dateBound = getBoundary("date");
      const descBound = getBoundary("description");
      const debitBound = getBoundary("debit");
      const creditBound = getBoundary("credit");
      const amountBound = getBoundary("amount");
      const balanceBound = getBoundary("balance");

      const dateStr = dateBound ? itemsInXRange(row, dateBound.xStart, dateBound.xEnd) : "";
      const desc = descBound ? itemsInXRange(row, descBound.xStart, descBound.xEnd) : "";
      const debitStr = debitBound ? itemsInXRange(row, debitBound.xStart, debitBound.xEnd) : "";
      const creditStr = creditBound ? itemsInXRange(row, creditBound.xStart, creditBound.xEnd) : "";
      const amountStr = amountBound ? itemsInXRange(row, amountBound.xStart, amountBound.xEnd) : "";
      const balanceStr = balanceBound ? itemsInXRange(row, balanceBound.xStart, balanceBound.xEnd) : "";

      if (rowsProcessed < 5) {
      }

      // Parse date
      const parsedDate = parseNigerianDate(dateStr);
      if (!parsedDate) {
        continue;
      }
      rowsProcessed++;

      // Parse amounts
      let amount = 0;
      let type: "credit" | "debit" = "debit";

      if (debitBound && creditBound) {
        const debitAmt = parseAmt(debitStr);
        const creditAmt = parseAmt(creditStr);
        if (creditAmt > 0) {
          amount = creditAmt;
          type = "credit";
        } else if (debitAmt > 0) {
          amount = debitAmt;
          type = "debit";
        }
      } else if (amountBound) {
        const raw = parseAmt(amountStr);
        amount = Math.abs(raw);
        type = raw >= 0 ? "credit" : "debit";
      }

      if (amount === 0) continue;

      // Use description, or fallback to full row text minus date and numbers
      const finalDesc = desc || fullText.replace(dateStr, "").replace(/[\d,]+\.\d{2}/g, "").trim();

      allRows.push({
        date: parsedDate,
        description: finalDesc,
        amount,
        type,
        balance: parseAmt(balanceStr) || undefined,
      });
    }
  }

  return { bank: bankLabel, rows: allRows };
}

/**
 * Get list of supported banks for display
 */
export function getSupportedBanks(): string[] {
  return BANK_SIGNATURES.map((s) => s.label);
}

// Banks with a dedicated reader, for the "which bank is this" picker (anything else goes through the general reader).
export const statementBanks:{id:BankId;label:string}[]=[{id:'access',label:'Access Bank'},{id:'gtbank',label:'GTBank'},{id:'kuda',label:'Kuda'},{id:'moniepoint',label:'Moniepoint'},{id:'opay',label:'OPay'},{id:'pocketapp',label:'PocketApp'},{id:'sterling',label:'Sterling Bank'}];

// Reads every page of a PDF into positioned text, the shape the parsers above expect (y measured from the top).
export async function extractPdfPages(file:File):Promise<PdfPageData[]>{
 const pdfjs=await import('pdfjs-dist');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
 const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
 const pages:PdfPageData[]=[];
 for(let i=1;i<=doc.numPages;i++){
  const page=await doc.getPage(i),vp=page.getViewport({scale:1}),content=await page.getTextContent();
  const items:PdfTextItem[]=[];
  for(const it of content.items){
   if(!('str' in it)||!it.str.trim())continue;
   const tx=it.transform as number[];
   items.push({text:it.str.trim(),x:tx[4],y:vp.height-tx[5],width:it.width,height:it.height||Math.abs(tx[3])});
  }
  pages.push({pageNumber:i,width:vp.width,height:vp.height,items});
 }
 return pages;
}
