import { PaddleOCR } from "@paddleocr/paddleocr-js";
import * as mupdf from "mupdf";

import ortMjs from "./ort/ort-wasm-simd-threaded.mjs?url";
import ortWasm from "./ort/ort-wasm-simd-threaded.wasm?url";


console.log("check wasm multithreading all ready", "WASM:", typeof WebAssembly !== "undefined", "| SharedArrayBuffer:", typeof SharedArrayBuffer !== "undefined", "| crossOriginIsolated:", crossOriginIsolated, "| Atomics:", typeof Atomics !== "undefined", "| Hardware threads:", navigator.hardwareConcurrency);
console.log("mupdf ready:", Object.keys(mupdf))

const CONFIG = Object.freeze({
    renderScale: 2, // TODO: pix instead of DPI
    confidenceThreshold: 0.80,
    textDetectionModelName: "PP-OCRv6_small_det",
    textRecognitionModelName: "PP-OCRv6_small_rec",
    textDetectionModelUrl: "/models/PP-OCRv6_small_det_onnx_infer.tar",
    textRecognitionModelUrl: "/models/PP-OCRv6_small_rec_onnx_infer.tar"
});

const pdfInput = document.getElementById("pdfInput");
const runButton = document.getElementById("runOCR");
const progress = document.getElementById("progress");
const progressText = document.getElementById("progressText");
const output = document.getElementById("output");
const warnings = document.getElementById("warnings");

/** @type {Awaited<ReturnType<typeof PaddleOCR.create>> | null} */
let ocr = null;

function setStatus(message) {
    progressText.textContent = message;
}

function appendOutput(text) {
    output.append(document.createTextNode(text));
}

function clearWarnings() {
    warnings.replaceChildren();
}

function addWarning(filename, pageNumber, text, confidence) {
    let group = warnings.querySelector(`[data-page="${pageNumber}"]`);

    if (!group) {
        group = document.createElement("details");
        group.dataset.page = pageNumber;

        const summary = document.createElement("summary");
        summary.textContent = `Page ${pageNumber} (0 warnings)`;

        const list = document.createElement("ul");

        group.append(summary, list);
        warnings.append(group);
    }

    const summary = group.querySelector("summary");
    const list = group.querySelector("ul");

    const item = document.createElement("li");
    const heading = document.createElement("strong");
    const fragment = document.createElement("p");

    heading.textContent = `${filename} — ${(confidence * 100).toFixed(1)}%`;
    fragment.textContent = text;

    item.append(heading, fragment);
    list.append(item);

    summary.textContent = `Page ${pageNumber} (${list.children.length} warnings)`;
}

async function initializeOCR() {
    setStatus("Initializing PaddleOCR...");
    runButton.disabled = true;

    try {
        ocr = await PaddleOCR.create({
            lang: "en",
            worker: true,
            textDetectionModelName: CONFIG.textDetectionModelName,
            textDetectionModelAsset: { url: CONFIG.textDetectionModelUrl },
            textRecognitionModelName: CONFIG.textRecognitionModelName,
            textRecognitionModelAsset: { url: CONFIG.textRecognitionModelUrl },
            ortOptions: {
                backend: "wasm",
                numThreads: 0,
                wasmPaths: {
                    mjs: new URL(ortMjs, window.location.href).href,
                    wasm: new URL(ortWasm, window.location.href).href
                }
            }
        });

        runButton.disabled = !pdfInput.files.length;
        setStatus("Ready. Select a PDF document.");

    } catch (error) {
        console.error("PaddleOCR initialization failed:", error);
        setStatus(`PaddleOCR initialization failed: ${error.message}`);
    }
}

/**
 * Render one PDF page to PNG.
 * @param {import("mupdf").PDFPage} page
 * @returns {Blob}
 */
function renderPage(page) {
    const matrix = mupdf.Matrix.scale(CONFIG.renderScale, CONFIG.renderScale);
    const pixmap = page.toPixmap(matrix, mupdf.ColorSpace.DeviceRGB, false, true);

    try {
        return new Blob([pixmap.asPNG()], { type: "image/png" });
    } finally {
        pixmap.destroy();
    }
}

async function processPage(image, pageNumber, filename) {
    const [result] = await ocr.predict(image);

    appendOutput(`\n\n========== PAGE ${pageNumber} ==========\n\n`);

    if (!result.items.length) {
        appendOutput("[No text detected on this page]\n");
        return;
    }

    for (const item of result.items) {
        appendOutput(`${item.text}\n`);

        if (item.score < CONFIG.confidenceThreshold) {
            addWarning(filename, pageNumber, item.text, item.score);
        }
    }
}

async function processPDF(file) {
    if (!ocr) throw new Error("PaddleOCR is not initialized.");

    let pdfDocument = null;

    runButton.disabled = true;
    pdfInput.disabled = true;

    try {
        output.replaceChildren();
        clearWarnings();

        progress.value = 0;
        progress.max = 1;

        setStatus("Loading PDF...");

        const pdfData = new Uint8Array(await file.arrayBuffer());

        pdfDocument = mupdf.Document.openDocument(pdfData, "application/pdf");

        const pageCount = pdfDocument.countPages();

        if (pageCount < 1) throw new Error("The PDF contains no pages.");

        progress.max = pageCount;
        setStatus(`Starting OCR: ${pageCount} pages`);

        for (let index = 0; index < pageCount; index++) {
            const pageNumber = index + 1;
            let page = null;

            setStatus(`Processing page ${pageNumber} of ${pageCount}...`);

            try {
                page = pdfDocument.loadPage(index);
                const image = renderPage(page);
                await processPage(image, pageNumber, file.name);
            } finally {
                page?.destroy();
            }

            progress.value = pageNumber;
            setStatus(`Processed ${pageNumber} of ${pageCount} pages`);
        }

        if (!warnings.children.length) {
            warnings.textContent = "No low-confidence text detected.";
        }

        setStatus(`Completed! Processed ${pageCount} pages.`);

    } catch (error) {
        console.error("PDF OCR failed:", error);
        setStatus(`OCR failed: ${error.message}`);
        appendOutput(`\n\nERROR: ${error.message}`);

    } finally {
        pdfDocument?.destroy();
        runButton.disabled = !ocr || !pdfInput.files.length;
        pdfInput.disabled = false;
    }
}

pdfInput.addEventListener("change", () => {
    const file = pdfInput.files[0];

    runButton.disabled = !ocr || !file;

    if (!file) {
        setStatus("Select a PDF document.");
        return;
    }

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        setStatus("Please select a valid PDF document.");
        runButton.disabled = true;
        return;
    }

    if (ocr) setStatus(`Ready to process: ${file.name}`);
});

runButton.addEventListener("click", async () => {
    const file = pdfInput.files[0];

    if (!file) {
        setStatus("Please select a PDF first.");
        return;
    }

    await processPDF(file);
});

initializeOCR();