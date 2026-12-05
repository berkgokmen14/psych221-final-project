# Image watermarking methods

## DWT–DCT

The `dwtDct` option in `invisible-watermark` 0.2.0 uses a Haar wavelet transform to represent the image as numbers that describe brightness patterns at different scales. It adjusts wavelet coefficients directly according to a fixed rule to encode zeros and ones. The detector repeats the transform and compares the recovered bits with the expected code. [Implementation used in this project](https://github.com/ShieldMnt/invisible-watermark/blob/main/imwatermark/maxDct.py)

Ali Al-Haj described a combined wavelet and cosine transform watermark in the *Journal of Computer Science* in 2007. [Combined DWT-DCT Digital Image Watermarking](https://thescipub.com/jcs/jcssp.2007.740.746)

## TrustMark

TrustMark gives the image and the code to a trained neural network. The network predicts a layer of small pixel changes to add to that particular image. A second network reads the code back and has been trained to recover it after changes such as JPEG compression.

Tu Bui, Shruti Agarwal, and John Collomosse presented TrustMark at ICCV 2025. [TrustMark: Robust Watermarking and Watermark Removal for Arbitrary Resolution Images](https://openaccess.thecvf.com/content/ICCV2025/html/Bui_TrustMark_Robust_Watermarking_and_Watermark_Removal_for_Arbitrary_Resolution_Images_ICCV_2025_paper.html)
