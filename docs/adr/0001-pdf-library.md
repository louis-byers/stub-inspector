# 0001: Use pdf.js for PDF text extraction

Status: accepted, 2026-12-19

## Decision

Use `pdfjs-dist` (6.5.438) directly, in a web worker, for text extraction only.

## Why

- It gives each piece of text with its position, which is needed to rebuild table rows when columns are missing.
- It is actively maintained, Apache-2.0 licensed and has no dependencies.
- A scan of its main and worker bundles found no `eval` or `new Function`, so it works under our CSP.

## Alternatives

- **unpdf:** a wrapper around pdf.js. It adds a layer without a feature we need.
- **OCR:** unnecessary for text PDFs, and less accurate. Scanned stubs are rejected with a clear message.
- **Server-side parsing:** ruled out, because the PDF must stay in the browser.

## Consequences

The worker is about 1.3 MB uncompressed, so it loads only when a file is chosen.
