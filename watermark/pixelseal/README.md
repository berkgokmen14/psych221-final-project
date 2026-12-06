# PixelSeal

The encoder calls Meta's pretrained PixelSeal image model on CPU, adds its visibility-weighted luma residual at the original resolution, and rounds to the nearest 8-bit RGB value for PNG storage. The detector reads the saved PNG and counts how many of its 256 bit logits have the expected sign. A positive logit represents 1. Detection requires at least 231 matches. [Official model card](https://github.com/facebookresearch/videoseal/blob/f12875a9b5e711e0c6e2dc3a22aca18231ce4a1a/videoseal/cards/pixelseal.yaml)

Slides 16–17 specify the payload length and detection rule but omit the original bit pattern. This implementation uses the SHA-256 digest of the four ASCII characters `P221`, reading each byte most significant bit first. Its hex value is `a321d917bdde5b54e11ccbb160b4b7e0bf1194aed083d4137019a289af74cae4`.

## Setup

Use a Python 3.10 virtual environment. The editable Git installation keeps Meta's model card and attenuation configuration together. The published VideoSeal 1.0.1 wheel predates PixelSeal.

```sh
python -m pip install 'torch==2.5.0' 'torchvision==0.20.0' 'Pillow==11.3.0' 'numpy<2' 'opencv-python<4.12' 'timm==0.9.16' 'av==16.1.0' omegaconf einops pycocotools requests tqdm ffmpeg-python
python -m pip install --no-deps -e 'git+https://github.com/facebookresearch/videoseal.git@f12875a9b5e711e0c6e2dc3a22aca18231ce4a1a#egg=videoseal'
```

The first run downloads the 1.24 GB checkpoint into PyTorch's hub cache and checks its SHA-256 digest against `0c5665cff20eb6ce1b5aaa7d91c19dafb418bfee32d02dd3344e4ed60d9d75bd`. [Meta checkpoint](https://dl.fbaipublicfiles.com/videoseal/pixelseal/checkpoint.pth)

## Run

From the project root, embed one image and verify the original and saved output.

```sh
python watermark/pixelseal/watermark.py datasets/project-datasets-png/ai/pngs/hdr__BBQsite1.png --output /tmp/pixelseal-example.png
```

Each of the 60 watermarked AI images keeps its source filename. [Watermarked PNGs](ai-output/)

The detector identified 60/60 watermarked images and 0/60 unmarked controls. It recovered 15,359 of 15,360 marked bits (99.9935%). The single bit error occurred on `hdr__sunset3.png`. Unmarked images matched between 101 and 135 bits.
