from src.metrics import cielab, lpips, lpips_vgg, scielab, ssim

METRICS = {"ssim": ssim, "scielab": scielab, "cielab": cielab, "lpips": lpips, "lpips_vgg": lpips_vgg}
