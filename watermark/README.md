# Image watermarking methods

## DWT–DCT

The encoder applies a Haar wavelet transform to luma, then a DCT to each 4 × 4 block in the low-frequency band. It stores one bit in the largest-magnitude non-DC cosine coefficient per block and repeats the 64-bit marker across the image. Block traversal and the quantization step of 12 come from `invisible-watermark` 0.2.0. After the inverse DCT, the encoder reconstructs luma with the original horizontal, vertical and diagonal detail bands in their original order, rounds to the nearest integer, and clips to the 8-bit range. The detector repeats the forward transforms and combines the repeated bits. [Project implementation](dwt-dct/watermark.py) · [Upstream implementation](https://github.com/ShieldMnt/invisible-watermark/blob/main/imwatermark/maxDct.py)

The experiment applied each edit to the marked AI image and its unmarked source and counted a detection at six or fewer errors out of 64. The single-image CLI uses a 14-error tolerance and can also recognize the older wavelet-only markers in the [camera comparison](comparison.md). [Watermarked AI images](dwt-dct/ai-output/)

Ali Al-Haj described a combined wavelet and cosine transform watermark in the *Journal of Computer Science* in 2007. [Combined DWT-DCT Digital Image Watermarking](https://thescipub.com/jcs/jcssp.2007.740.746)

## TrustMark

TrustMark gives the image and the code to a trained neural network. The network predicts a layer of small pixel changes to add to that particular image. A second network reads the code back and has been trained to recover it after changes such as JPEG compression.

The [TrustMark Q script](trustmark/watermark.py) checks native error correction and exact recovery of `P221`. [Watermarked AI images](trustmark/ai-output/)

Tu Bui, Shruti Agarwal, and John Collomosse presented TrustMark at ICCV 2025. [TrustMark: Robust Watermarking and Watermark Removal for Arbitrary Resolution Images](https://openaccess.thecvf.com/content/ICCV2025/html/Bui_TrustMark_Robust_Watermarking_and_Watermark_Removal_for_Arbitrary_Resolution_Images_ICCV_2025_paper.html)

## PixelSeal

The PixelSeal script runs Meta's pretrained model on CPU and checks a fixed 256-bit payload after reopening the saved PNG. [Setup and results](pixelseal/README.md) · [Watermarked AI images](pixelseal/ai-output/)
