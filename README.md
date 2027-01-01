# EphyOCR

Run ephemeral OCR in the browser.

Using only paddleocr-js for now.

Privacy-preserving, quasi-offline 100% local, using the browser as the world's most portable and best-patched sandbox to run untrusted software.

Requires webgpu.

## Usage

Download an `ephyocr.zip` from the GitHub Releases.
This bundles everyting we need to offline.

Audit `server.py`.
It's a minimal python3 webserver which serves all the "untrusted" OCR code with a super strict CSP which prevents the "untrusted" JS-OCR code to talk to any external webserver, thus preventing data exfiltration.
In combination with your up-to-date browser which sandboxes the OCR-JS, we run the code nicely isolated.

Run

```shell
python3 server.py
```

## Building

Heavy lifting: download, really-download-everything, bundle PaddleOCR:

```shell
podman build --pull=always --network=private --isolation=rootless --no-cache -t localhost/paddleocr-build:latest --security-opt no-new-privileges -f Dockerfile.build .
```

Ephemeral container to extract bundles PaddleOCR:

```shell
podman create --name paddleocr-expor localhost/paddleocr-build:latest
```

Copy over the dist folder with the bundled PaddleOCR, including models and wasm.

```shll
podman cp paddleocr-expor:/dist ./dist
```

Cleanup:

```shell
podman container rm paddleocr-expor
podman image rm localhost/paddleocr-build:latest
podman image prune
```

Serve (no external dependencies):

```shell
python3 server.py
```

The security and privacy only comes from `server.py` and a modern browser.

## Development

Do the one-time setup of `npm install` and model downloading following what `Dockerfile.build` does.

Then:

```shell
npm run build && cp node_modules/onnxruntime-web/dist/ort-wasm* dist/assets/ && python3 server.py
```
