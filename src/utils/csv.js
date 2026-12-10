// Reads CSV text into rows of cells. Handles quoted cells, which may hold commas,
// line breaks and doubled quotes. Each row remembers its line number in the file.
export function parseCsv(input) {
  const text = input.replace(/^﻿/, "");
  const rows = [];
  let cells = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let startLine = 1;

  const endRow = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim())) rows.push({ line: startLine, cells: cells.map((c) => c.trim()) });
    cells = [];
    cell = "";
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\n") line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      endRow();
      startLine = line;
    } else if (char !== "\r") {
      cell += char;
    }
  }
  endRow();
  return rows;
}
