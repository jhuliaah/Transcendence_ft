// Small CSV reader and writer (RFC 4180): quoted fields may hold separators and line breaks.

// Spreadsheets run a cell that starts like this as a formula, so it goes out as text.
const FORMULA = /^[=+\-@\t\r]/;

function escapeCell(value: string | number | null): string {
  let text = value === null ? '' : String(value);
  if (typeof value === 'string' && FORMULA.test(text)) text = `'${text}`;
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// The BOM makes spreadsheets read the accents correctly.
export function toCsv(header: readonly string[], rows: (string | number | null)[][]): string {
  return `\uFEFF${[[...header], ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n')}\r\n`;
}

// Undoes the protection of escapeCell, so an exported file imports with the same text.
function unescapeCell(text: string): string {
  return text.startsWith("'") && FORMULA.test(text.slice(1)) ? text.slice(1) : text;
}

// The separator is a comma, or a semicolon when the first line has one and no comma: that is
// what spreadsheets write in Portuguese. Returns null for a quote that is never closed.
export function parseCsv(input: string): string[][] | null {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  const endCell = () => {
    row.push(unescapeCell(cell));
    cell = '';
  };
  const endRow = () => {
    endCell();
    // Blank lines carry nothing.
    if (row.some((value) => value !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) endCell();
    else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }

  if (quoted) return null;
  if (cell !== '' || row.length > 0) endRow();

  return rows;
}
