"""
HistoNeRF - 3D Reconstruction from 2D Histology Slices
Processes TIFF/PNG slices and generates 3D volume visualization + OBJ mesh export.
"""
import argparse
import json
import sys
import os
from pathlib import Path

import numpy as np
import tifffile
from scipy.ndimage import gaussian_filter
from skimage import filters, morphology


def load_slices(folder: Path) -> np.ndarray:
    """Load TIFF/PNG slices from a folder and stack into a 3D volume."""
    tif_files = sorted(folder.glob("*.tif")) + sorted(folder.glob("*.tiff")) + sorted(folder.glob("*.png"))
    if len(tif_files) < 1:
        print(json.dumps({"error": f"En az 1 dosya gerekli, {len(tif_files)} bulundu."}))
        sys.exit(1)

    slices = []
    for f in tif_files:
        if f.suffix.lower() in ['.tif', '.tiff']:
            img = tifffile.imread(str(f))
        else:
            from skimage.io import imread
            img = imread(str(f))
        
        if img.ndim == 3:
            gray = np.mean(img[:, :, :3], axis=2).astype(np.uint8)
        else:
            gray = img
        slices.append(gray)

    print(json.dumps({"status": "loaded", "slices": len(slices), "shape": list(slices[0].shape)}), flush=True)
    return np.stack(slices, axis=0)


def preprocess_volume(volume: np.ndarray, downsample: int = 4) -> np.ndarray:
    """Preprocess the volume: downsample, normalize, threshold, smooth."""
    if downsample > 1:
        volume = volume[:, ::downsample, ::downsample]

    volume = volume.astype(np.float32)
    volume = (volume - volume.min()) / (volume.max() - volume.min() + 1e-8)

    threshold = filters.threshold_otsu(volume)
    binary = volume < threshold

    try:
        binary = morphology.remove_small_objects(binary, min_size=500)
        binary = morphology.remove_small_holes(binary, area_threshold=500)
    except Exception:
        pass  # Skip morphology cleanup if volume is too small

    smooth = gaussian_filter(binary.astype(np.float32), sigma=1.5)
    return smooth


def export_mesh_obj(volume: np.ndarray, output_path: str, z_scale: float = 5.0):
    """Export isosurface mesh as OBJ file using marching cubes."""
    from skimage.measure import marching_cubes
    
    verts, faces, normals, values = marching_cubes(volume, level=0.5, spacing=(z_scale, 1.0, 1.0))
    
    with open(output_path, 'w') as f:
        f.write("# HistoNeRF 3D Mesh Export\n")
        f.write(f"# Vertices: {len(verts)}, Faces: {len(faces)}\n\n")
        
        for v in verts:
            f.write(f"v {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n")
        
        for n in normals:
            f.write(f"vn {n[0]:.6f} {n[1]:.6f} {n[2]:.6f}\n")
        
        for face in faces:
            f.write(f"f {face[0]+1}//{face[0]+1} {face[1]+1}//{face[1]+1} {face[2]+1}//{face[2]+1}\n")
    
    return len(verts), len(faces)


def visualize(volume: np.ndarray, z_scale: float = 5.0):
    """Visualize the 3D volume using PyVista."""
    import pyvista as pv
    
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
    parser = argparse.ArgumentParser(description="HistoNeRF - 3D Histology Reconstruction")
    parser.add_argument("--folder", type=str, required=True, help="Folder containing TIFF/PNG slices")
    parser.add_argument("--downsample", type=int, default=4, help="Downsample factor (default: 4)")
    parser.add_argument("--z-scale", type=float, default=5.0, help="Z-axis scale factor (default: 5.0)")
    parser.add_argument("--output", type=str, default=None, help="Output OBJ file path (optional)")
    parser.add_argument("--no-visualize", action="store_true", help="Skip PyVista visualization")
    parser.add_argument("--json", action="store_true", help="Output progress as JSON (for web integration)")
    
    args = parser.parse_args()
    folder = Path(args.folder)

    if not folder.is_dir():
        msg = f"Klasör bulunamadı: {folder}"
        if args.json:
            print(json.dumps({"error": msg}))
        else:
            print(msg)
        sys.exit(1)

    # Load slices
    if args.json:
        print(json.dumps({"status": "loading", "message": "Kesitler yükleniyor..."}), flush=True)
    else:
        print("İşlem başlıyor, lütfen bekleyin...")
    
    volume = load_slices(folder)

    # Preprocess
    if args.json:
        print(json.dumps({"status": "processing", "message": "Hacim işleniyor..."}), flush=True)
    
    processed = preprocess_volume(volume, downsample=args.downsample)
    
    if args.json:
        print(json.dumps({"status": "processed", "shape": list(processed.shape)}), flush=True)
    else:
        print(f"İşlenmiş hacim boyutu: {processed.shape}")

    # Export mesh if output specified
    if args.output:
        if args.json:
            print(json.dumps({"status": "exporting", "message": "Mesh dışa aktarılıyor..."}), flush=True)
        
        n_verts, n_faces = export_mesh_obj(processed, args.output, z_scale=args.z_scale)
        
        if args.json:
            print(json.dumps({
                "status": "exported",
                "output": args.output,
                "vertices": n_verts,
                "faces": n_faces
            }), flush=True)
        else:
            print(f"Mesh kaydedildi: {args.output} ({n_verts} vertex, {n_faces} face)")

    # Visualize
    if not args.no_visualize:
        if args.json:
            print(json.dumps({"status": "visualizing", "message": "3D görselleştirme açılıyor..."}), flush=True)
        visualize(processed, z_scale=args.z_scale)

    if args.json:
        print(json.dumps({"status": "complete", "message": "İşlem tamamlandı!"}), flush=True)


if __name__ == "__main__":
    main()
