# 0002: Use write-excel-file and docx

Status: accepted, 2026-12-19. Departs from the proposal's ExcelJS example.

## Decision

- Workbook: `write-excel-file` (4.1.20).
- Letter: `docx` (9.18.0).

## Why

| | write-excel-file | ExcelJS 4.4.0 | `xlsx` on npm 0.18.5 |
| --- | --- | --- | --- |
| Maintenance | Active | Last stable release October 2023 | Registry build is out of date |
| `npm audit` | Not flagged | High-severity issues in dependencies | Not evaluated further |
| Bundle, compressed | 21 KB | 271 KB | Not measured |
| Uses `new Function` | No | Yes | Not checked |

`write-excel-file` supports several sheets and live formulas. In our test, text beginning with `=` stayed text.

## Consequences

- **It doesn't store calculated results beside formulas.** Excel and LibreOffice calculate on opening, but email and phone previews may show blank cells. The Summary sheet will therefore also show the engine's totals as plain values, with a note to open the file in a spreadsheet program.
- Milestone 1.11 must confirm that the files open cleanly in Excel itself. If not, we revisit this choice.
