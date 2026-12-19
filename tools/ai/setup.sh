#!/bin/sh
# Free, CPU-only AI asset pipeline (no GPU, no paid service). See docs/AI_ASSETS.md.
set -e
python3 -m venv /opt/aienv
/opt/aienv/bin/pip install -q torch torchvision "diffusers==0.31.0" "transformers==4.46.3" accelerate safetensors \
  trimesh pillow "huggingface_hub<1.0" opencv-python-headless einops omegaconf scikit-image scipy pygltflib xatlas ninja
[ -d /opt/Hunyuan3D-2 ] || git clone -q --depth 1 https://github.com/Tencent-Hunyuan/Hunyuan3D-2.git /opt/Hunyuan3D-2
pip install -q bpy   # Blender as a Python module (prep, rig)
