# Image watermarking methods

## DWT–DCT

DWT–DCT represents the image as numbers that describe brightness patterns at different scales. It adjusts some of those numbers according to a fixed rule to encode zeros and ones. The detector repeats the transform and checks whether the recovered bits match the expected code.

## TrustMark

TrustMark gives the image and the code to a trained neural network. The network predicts a layer of small pixel changes to add to that particular image. A second network reads the code back and has been trained to recover it after changes such as JPEG compression.
