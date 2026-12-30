#!/bin/bash
# make-ort.sh <folder with det.onnx, rec.onnx> <work folder>   turns the models into .ort files and builds an ONNX Runtime Web that
# holds only what they need: 1.31.1, the same as the onnxruntime-web whose ort.wasm.min.js goes with it. It takes about an hour
# and 15 GB. Needs git, cmake, ninja, and Python with onnx and onnxruntime 1.31.1.
set -e; M="$(cd "$1" && pwd)"; mkdir -p "$2"; cd "$2"
[ -d src ] || git clone -q --depth 1 --branch v1.31.1 --recurse-submodules --shallow-submodules https://github.com/microsoft/onnxruntime src
python3 -m onnxruntime.tools.convert_onnx_models_to_ort "$M" --optimization_style Fixed --enable_type_reduction --target_platform arm
cd src; python3 tools/ci_build/build.py --build_dir "$PWD/../built" --config MinSizeRel --build_wasm --skip_tests --enable_wasm_simd --enable_wasm_threads --minimal_build --disable_rtti --disable_ml_ops --include_ops_by_config "$M/required_operators_and_types.config" --enable_reduced_operator_type_support --enable_wasm_api_exception_catching --cmake_generator Ninja --parallel --skip_submodule_sync --compile_no_warning_as_error
ls -la "$PWD"/../built/MinSizeRel/ort-wasm-simd-threaded.*
