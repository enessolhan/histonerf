import argparse
import sys
from pathlib import Path

import numpy as np
import pyvista as pv
import tifffile
from scipy.ndimage import gaussian_filter
from skimage import filters, morphology


def load_slices(folder: Path) -> np.ndarray:
    tif_files = sorted(folder.glob("*.tif"))
    if len(tif_files) < 3:
        print(f"En az 3 TIFF dosyasi gerekli, {len(tif_files)} bulundu.")
        sys.exit(1)

    slices = []
    for f in tif_files:
        img = tifffile.imread(str(f))
        if img.ndim == 3:
            gray = np.mean(img[:, :, :3], axis=2).astype(np.uint8)
        else:
            gray = img
        slices.append(gray)

    print(f"{len(slices)} kesit yuklendi. Boyut: {slices[0].shape}")
    return np.stack(slices, axis=0)


def preprocess_volume(volume: np.ndarray, downsample: int = 4) -> np.ndarray:
    if downsample > 1:
        volume = volume[:, ::downsample, ::downsample]

    volume = volume.astype(np.float32)
    volume = (volume - volume.min()) / (volume.max() - volume.min() + 1e-8)

    threshold = filters.threshold_otsu(volume)
    binary = volume < threshold

    binary = morphology.remove_small_objects(binary, max_size=500)
    binary = morphology.remove_small_holes(binary, max_size=500)

    smooth = gaussian_filter(binary.astype(np.float32), sigma=1.5)
    return smooth


def visualize(volume: np.ndarray, z_scale: float = 5.0):
    grid = pv.ImageData(dimensions=volume.shape)
    grid.point_data["values"] = volume.flatten(order="F")

    grid.spacing = (1.0, 1.0, z_scale)

    plotter = pv.Plotter(window_size=[1200, 900])
    plotter.set_background("white")

    plotter.add_volume(
        grid,
        cmap="viridis",
        opacity="sigmoid",
        show_scalar_bar=True,
        scalar_bar_args={"title": "Yogunluk"},
    )

    contour = grid.contour(isosurfaces=[0.5])
    if contour.n_points > 0:
        plotter.add_mesh(
            contour,
            color="steelblue",
            opacity=0.3,
            smooth_shading=True,
        )

    plotter.add_axes()
    plotter.add_text("HistoNeRF - 3D Hacim", position="upper_left", font_size=14)
    plotter.show()


def main():
    folder_path = r"C:\Users\crazy\OneDrive\Masaüstü\ovaryum\NeRF ovaryum 4x"
    
    downsample_val = 4  # Görüntü gelmezse veya PC donarsa bunu 8 yap
    z_scale_val = 5.0   # Kesitler arası boşluk çoksa bunu küçült (örn: 2.0)

    folder = Path(folder_path)
    
    if not folder.exists():
        print(f"Hata: Klasör bulunamadı! Yol doğru mu?: {folder_path}")
        sys.exit(1)

    print("İşlem başlıyor, lütfen bekleyin...")
    volume = load_slices(folder)
    
    if volume is None:
        print("Hacim yüklenemedi!")
        return

    processed = preprocess_volume(volume, downsample=downsample_val)
    print(f"Hacim başarıyla işlendi. Boyut: {processed.shape}")
    
    visualize(processed, z_scale=z_scale_val)

    folder = Path(args.folder)
    if not folder.is_dir():
        print(f"Klasor bulunamadi: {folder}")
        sys.exit(1)

    volume = load_slices(folder)
    processed = preprocess_volume(volume, downsample=args.downsample)
    print(f"Islenmi hacim boyutu: {processed.shape}")
    visualize(processed, z_scale=args.z_scale)


if __name__ == "__main__":
    main()
