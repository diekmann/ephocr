The whole app is self-contained, without external dependencies, except for the ones already existing (pymupdf, paddleocr).

The code is secure, simple, and explicit, which is my understanding of quality.

Language: Vanilla Strict ESM JavaScript with JSDoc TypeScript annotations. I only target modern browsers with recent web and JS features. Modern HTML with semantic accessible HTML elements where possible. Compatible with super stricts CSP.

Features:
* Upload a PDF, get it rastrized via mupdf, OCR via paddleocr.
* A scrolling box which contains the raw text OCR, ready to be copied.
* A separate box which displays warnings. A warning is shown when a text fragment has low OCR confidence (below 80%). The warning shows the PDF and the PDF page where this occurs.
* A progress bar with page granularity (e.g., if we OCR a 500 page PDF, we see progress per page).