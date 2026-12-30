import { PaddleOCR } from "@paddleocr/paddleocr-js";
import * as mupdf from "mupdf";

import ortMjs from "./ort/ort-wasm-simd-threaded.mjs?url";
import ortWasm from "./ort/ort-wasm-simd-threaded.wasm?url";

console.log("check wasm multithreading all ready", "WASM:", typeof WebAssembly !== "undefined", "| SharedArrayBuffer:", typeof SharedArrayBuffer !== "undefined", "| crossOriginIsolated:", crossOriginIsolated, "| Atomics:", typeof Atomics !== "undefined", "| Hardware threads:", navigator.hardwareConcurrency);
console.log("mupdf ready:", Object.keys(mupdf))

/**
 * Application configuration.
 */
const CONFIG = Object.freeze({
    renderScale: 2, // TODO: pixel instead of DPI?
    confidenceThreshold: 0.80,

    textDetectionModelName: "PP-OCRv6_small_det",
    textRecognitionModelName: "PP-OCRv6_small_rec",

    textDetectionModelUrl:
        "/models/PP-OCRv6_small_det_onnx_infer.tar",

    textRecognitionModelUrl:
        "/models/PP-OCRv6_small_rec_onnx_infer.tar"
});

/**
 * DOM elements.
 */
const pdfInput = document.getElementById("pdfInput");
const runButton = document.getElementById("runOCR");

const progress = document.getElementById("progress");
const progressText = document.getElementById("progressText");

const output = document.getElementById("output");
const warnings = document.getElementById("warnings");

/**
 * OCR instance.
 *
 * @type {Awaited<ReturnType<typeof PaddleOCR.create>> | null}
 */
let ocr = null;


/**
 * Update application status.
 *
 * @param {string} message
 */
function setStatus(message) {
    progressText.textContent = message;
}


/**
 * Replace extracted text.
 *
 * @param {string} text
 */
function setOutput(text) {
    output.textContent = text;
}


/**
 * Append extracted text.
 *
 * @param {string} text
 */
function appendOutput(text) {
    output.textContent += text;
}


/**
 * Clear warning list.
 */
function clearWarnings() {
    warnings.replaceChildren();
}


/**
 * Add a warning for low-confidence OCR text.
 *
 * @param {string} filename
 * @param {number} pageNumber
 * @param {string} text
 * @param {number} confidence
 */
function addWarning(filename, pageNumber, text, confidence) {
    const item = document.createElement("li");

    const heading = document.createElement("strong");

    heading.textContent =
        `${filename} — Page ${pageNumber}`;

    const details = document.createElement("p");

    details.textContent =
        `Confidence: ${(confidence * 100).toFixed(1)}%`;

    const fragment = document.createElement("p");

    fragment.textContent = text;

    item.append(
        heading,
        details,
        fragment
    );

    warnings.append(item);
}


/**
 * Initialize PaddleOCR.
 *
 * @returns {Promise<void>}
 */
async function initializeOCR() {
    setStatus("Initializing PaddleOCR...");

    runButton.disabled = true;

    try {
        ocr = await PaddleOCR.create({
            lang: "en",

            textDetectionModelName:
                CONFIG.textDetectionModelName,

            textDetectionModelAsset: {
                url: CONFIG.textDetectionModelUrl
            },

            textRecognitionModelName:
                CONFIG.textRecognitionModelName,

            textRecognitionModelAsset: {
                url: CONFIG.textRecognitionModelUrl
            },

            ortOptions: {
                backend: "wasm",

                wasmPaths: {
                    mjs: new URL(
                        ortMjs,
                        window.location.href
                    ).href,

                    wasm: new URL(
                        ortWasm,
                        window.location.href
                    ).href
                }
            }
        });

        runButton.disabled = false;

        setStatus("Ready. Select a PDF document.");

    } catch (error) {
        console.error("PaddleOCR initialization failed:", error);

        setStatus(
            `PaddleOCR initialization failed: ${error.message}`
        );
    }
}


/**
 * Render one PDF page to a PNG Blob.
 *
 * @param {import("mupdf").PDFPage} page
 * @returns {Blob}
 */
function renderPage(page) {
    const matrix = mupdf.Matrix.scale(
        CONFIG.renderScale,
        CONFIG.renderScale
    );

    const pixmap = page.toPixmap(
        matrix,
        mupdf.ColorSpace.DeviceRGB,
        false,
        true
    );

    try {
        const pngData = pixmap.asPNG();

        return new Blob(
            [pngData],
            { type: "image/png" }
        );

    } finally {
        pixmap.destroy();
    }
}


/**
 * Process a single PDF page using PaddleOCR.
 *
 * @param {Blob} image
 * @param {number} pageNumber
 * @param {string} filename
 * @returns {Promise<void>}
 */
async function processPage(image, pageNumber, filename) {
    const [result] = await ocr.predict(image);

    appendOutput(
        `\n\n========== PAGE ${pageNumber} ==========\n\n`
    );

    if (!result.items.length) {
        appendOutput("[No text detected on this page]\n");
        return;
    }

    for (const item of result.items) {
        const text = item.text;
        const confidence = item.score;

        appendOutput(`${text}\n`);

        if (confidence < CONFIG.confidenceThreshold) {
            addWarning(
                filename,
                pageNumber,
                text,
                confidence
            );
        }
    }
}


/**
 * Process an entire PDF document.
 *
 * Pages are processed sequentially to avoid
 * unnecessarily high memory consumption.
 *
 * @param {File} file
 * @returns {Promise<void>}
 */
async function processPDF(file) {
    if (!ocr) {
        throw new Error("PaddleOCR is not initialized.");
    }

    let document = null;

    runButton.disabled = true;
    pdfInput.disabled = true;

    try {
        setOutput("");
        clearWarnings();

        progress.value = 0;
        progress.max = 1;

        setStatus("Loading PDF...");

        const pdfData = new Uint8Array(
            await file.arrayBuffer()
        );

        document = mupdf.Document.openDocument(
            pdfData,
            "application/pdf"
        );

        const pageCount = document.countPages();

        if (pageCount < 1) {
            throw new Error("The PDF contains no pages.");
        }

        progress.max = pageCount;

        setStatus(
            `Starting OCR: ${pageCount} pages`
        );

        // Process pages sequentially.
        for (let index = 0; index < pageCount; index++) {
            const pageNumber = index + 1;

            setStatus(
                `Processing page ${pageNumber} of ${pageCount}...`
            );

            let page = null;

            try {
                page = document.loadPage(index);

                // Render PDF page to PNG.
                const image = renderPage(page);

                // Run OCR on rendered image.
                await processPage(
                    image,
                    pageNumber,
                    file.name
                );

            } finally {
                page?.destroy();
            }

            // Update progress after each completed page.
            progress.value = pageNumber;

            setStatus(
                `Processed ${pageNumber} of ${pageCount} pages`
            );
        }

        if (warnings.children.length === 0) {
            const item = document.createElement("li");

            item.textContent = "No low-confidence text detected.";

            warnings.append(item);
        }

        setStatus(
            `Completed! Processed ${pageCount} pages.`
        );

    } catch (error) {
        console.error("PDF OCR failed:", error);

        setStatus(
            `OCR failed: ${error.message}`
        );

        appendOutput(
            `\n\nERROR: ${error.message}`
        );

    } finally {
        document?.destroy();

        runButton.disabled = !ocr;
        pdfInput.disabled = false;
    }
}


/**
 * Handle PDF selection.
 */
pdfInput.addEventListener("change", () => {
    const file = pdfInput.files[0];

    if (!file) {
        return;
    }

    if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
    ) {
        setStatus("Please select a valid PDF document.");
        runButton.disabled = true;
        return;
    }

    if (ocr) {
        runButton.disabled = false;

        setStatus(
            `Ready to process: ${file.name}`
        );
    }
});


/**
 * Start OCR.
 */
runButton.addEventListener("click", async () => {
    const file = pdfInput.files[0];

    if (!file) {
        setStatus("Please select a PDF first.");
        return;
    }

    await processPDF(file);
});


/**
 * Application initialization.
 */
initializeOCR();