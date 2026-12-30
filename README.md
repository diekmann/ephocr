# EphyOCR

Run ephemeral OCR in the browser.

Using only paddleocr-js for now.


Heavy lifting: download, really-download-everything, bundle PaddleOCR:

```
podman build --pull=always --network=private --isolation=rootless --no-cache -t localhost/paddleocr-build:latest --security-opt no-new-privileges -f Dockerfile.build .
```


Ephemeral container to extract bundles PaddleOCR:

```
podman create --name paddleocr-expor localhost/paddleocr-build:latest
```

Copy over the dist folder with the bundled PaddleOCR, including models and wasm.

```
podman cp paddleocr-expor:/dist ./dist
```

Cleanup:

```
podman container rm paddleocr-expor
podman image rm localhost/paddleocr-build:latest
podman image prune
```

Serve (no external dependencies):

```
python3 server.py
```

The security and privacy only comes from `server.py` and a modern browser.