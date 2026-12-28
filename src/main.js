import { PaddleOCR } from "@paddleocr/paddleocr-js";

import ortMjs from "./ort/ort-wasm-simd-threaded.mjs?url";
import ortWasm from "./ort/ort-wasm-simd-threaded.wasm?url";

const imageInput = document.getElementById("imageInput");
const runButton = document.getElementById("runOCR");
const output = document.getElementById("output");

console.log("check wasm multithreading all ready", "WASM:", typeof WebAssembly !== "undefined", "| SharedArrayBuffer:", typeof SharedArrayBuffer !== "undefined", "| crossOriginIsolated:", crossOriginIsolated, "| Atomics:", typeof Atomics !== "undefined", "| Hardware threads:", navigator.hardwareConcurrency);

let ocr = null;

// Initialize PaddleOCR
async function initializeOCR() {
    output.textContent = "Initializing PaddleOCR...";

    try {
        ocr = await PaddleOCR.create({
            lang: "en", // TODO!
            //ocrVersion: "PP-OCRv6",
            //ortOptions: {
            //    backend: "auto" // TODO: webgpu
            //}
            textDetectionModelName: "PP-OCRv6_small_det",
            textDetectionModelAsset: {
                url: "/models/PP-OCRv6_small_det_onnx_infer.tar"
            },
            textRecognitionModelName: "PP-OCRv6_small_rec",
            textRecognitionModelAsset: {
                url: "/models/PP-OCRv6_small_rec_onnx_infer.tar"
            },
            ortOptions: {
              backend: "wasm",
              wasmPaths: {
                  mjs: new URL(ortMjs, window.location.href).href,
                  wasm: new URL(ortWasm, window.location.href).href
              }
            }
        });

        output.textContent = "PaddleOCR initialized. Upload an image!";
    } catch (error) {
        console.error(error);
        output.textContent = "Initialization failed: " + error.message;
    }
}

// Run OCR on uploaded image
runButton.addEventListener("click", async () => {
    const file = imageInput.files[0];

    if (!file) {
        alert("Please select an image first.");
        return;
    }

    try {
        if (!ocr) {
            output.textContent = "OCR is not initialized yet.";
            return;
        }

        output.textContent = "Processing image...";

        const [result] = await ocr.predict(file);

        if (!result.items.length) {
            output.textContent = "No text detected.";
            return;
        }

        const extractedText = result.items
            .map(item => `${item.text} (Confidence: ${item.score.toFixed(3)})`)
            .join("\n");

        output.textContent = extractedText;

        console.log("Full OCR result:", result);

    } catch (error) {
        console.error(error);
        output.textContent = "OCR failed: " + error.message;
    }
});

initializeOCR();