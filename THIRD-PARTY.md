# Other people's work in this plugin

The plugin's own code is under the MIT license in `LICENSE`. These parts have licenses of their own.

## The photo reader

`src/photo-code.js` holds two programs as text. They run only when you read a photo.

- **ONNX Runtime Web 1.31.1**, Copyright (c) Microsoft Corporation, MIT license (the same terms as in `LICENSE`). Built from its source with `tools/make-ort.sh`, with only the parts the two models need. Source: https://github.com/microsoft/onnxruntime
- **libheif-js 1.23.7**, a build of **libheif** and **libde265**, Copyright (c) struktur AG and the libheif authors, GNU Lesser General Public License, version 3 (`LGPL-3.0.txt`, with `GPL-3.0.txt`, which it refers to). Source: https://github.com/strukturag/libheif, https://github.com/strukturag/libde265 and https://github.com/catdad-experiments/libheif-js. Unchanged. To use a changed version, put it in with `tools/make-photo.py`.
- **PP-OCR models** by the PaddlePaddle authors, Apache License 2.0 (`APACHE-2.0.txt`). Changed: the reading model keeps only the letters used in Western titles. Source: https://github.com/PaddlePaddle/PaddleOCR

The programs come with the plugin. The models are a download of their own, made with `tools/make-photo.py`.

## Texts

The Bibles, the Greek and Hebrew, the dictionaries and the cross-references, with their licenses, are listed under "Credits" in `README.md`.
