"""Generate high-resolution PBR texture atlases for the anime Red Ranger GLB pipeline."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures")
os.makedirs(OUT_DIR, exist_ok=True)


def height_to_normal(height: np.ndarray, strength: float = 3.0) -> Image.Image:
    h = height.astype(np.float32) / 255.0
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nz = np.ones_like(dx)
    length = np.sqrt(dx * dx + dy * dy + nz * nz)
    nx = (-dx / length) * 0.5 + 0.5
    ny = (dy / length) * 0.5 + 0.5
    nz = (nz / length) * 0.5 + 0.5
    rgb = np.stack([nx, ny, nz], axis=-1)
    return Image.fromarray(np.clip(rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB")


def generate_armor_textures(size: int = 1024):
    albedo = Image.new("RGB", (size, size), (210, 26, 26))
    height = Image.new("L", (size, size), 180)
    rough = Image.new("L", (size, size), 68)
    metal = Image.new("L", (size, size), 140)
    emissive = Image.new("RGB", (size, size), (0, 0, 0))

    da = ImageDraw.Draw(albedo)
    dh = ImageDraw.Draw(height)
    dr = ImageDraw.Draw(rough)
    dm = ImageDraw.Draw(metal)
    de = ImageDraw.Draw(emissive)

    # Subtle vertical anime brushed-metal gradient sheen
    arr = np.array(albedo, dtype=np.float32)
    yy = np.linspace(0, 1, size)[:, None]
    grad = 1.08 - 0.24 * yy + 0.06 * np.sin(yy * np.pi * 6.0)
    arr[:, :, 0] = np.clip(arr[:, :, 0] * grad, 0, 255)
    arr[:, :, 1] = np.clip(arr[:, :, 1] * (0.95 + 0.08 * (1 - yy)), 0, 255)
    arr[:, :, 2] = np.clip(arr[:, :, 2] * (0.95 + 0.08 * (1 - yy)), 0, 255)
    albedo = Image.fromarray(arr.astype(np.uint8), mode="RGB")
    da = ImageDraw.Draw(albedo)

    # Mechanical armor panel seams & bevel highlights
    panels = [
        (64, 64, 448, 320),
        (576, 64, 960, 320),
        (64, 384, 360, 660),
        (400, 384, 624, 660),
        (664, 384, 960, 660),
        (64, 720, 480, 960),
        (544, 720, 960, 960),
    ]
    for (x0, y0, x1, y1) in panels:
        da.rectangle([x0, y0, x1, y1], outline=(95, 10, 12), width=6)
        da.rectangle([x0 + 6, y0 + 6, x1 - 6, y1 - 6], outline=(248, 92, 68), width=2)
        dh.rectangle([x0, y0, x1, y1], outline=70, width=8)
        dh.rectangle([x0 + 8, y0 + 8, x1 - 8, y1 - 8], outline=220, width=3)
        dr.rectangle([x0, y0, x1, y1], outline=130, width=6)

        # Rivets at corners
        for rx, ry in [(x0 + 22, y0 + 22), (x1 - 22, y0 + 22), (x0 + 22, y1 - 22), (x1 - 22, y1 - 22)]:
            da.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=(210, 218, 228))
            dh.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=240)
            dm.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=235)
            dr.ellipse([rx - 5, ry - 5, rx + 5, ry + 5], fill=42)

    # Diagonal anime speed-accent stripes + silver trim band
    for offset in [0, 32]:
        da.line([(0, 240 + offset), (size, 120 + offset)], fill=(235, 240, 248), width=10)
        dm.line([(0, 240 + offset), (size, 120 + offset)], fill=230, width=10)
        dr.line([(0, 240 + offset), (size, 120 + offset)], fill=48, width=10)

    # Glowing orange energy circuit lines
    for y_pos in [352, 690]:
        da.line([(80, y_pos), (size - 80, y_pos)], fill=(255, 130, 30), width=8)
        de.line([(80, y_pos), (size - 80, y_pos)], fill=(255, 110, 24), width=8)
        dh.line([(80, y_pos), (size - 80, y_pos)], fill=120, width=10)

    # Vent louvers
    for i in range(6):
        vx = 430 + i * 28
        da.rectangle([vx, 420, vx + 14, 520], fill=(32, 36, 44))
        dh.rectangle([vx, 420, vx + 14, 520], fill=40)
        dr.rectangle([vx, 420, vx + 14, 520], fill=165)

    # Soften height slightly for crisp beveled normal map
    h_smooth = height.filter(ImageFilter.GaussianBlur(radius=1.2))
    normal = height_to_normal(np.array(h_smooth), strength=3.4)

    # glTF Metallic-Roughness packing: R=AO(255), G=Roughness, B=Metallic
    mr = Image.merge("RGB", (Image.new("L", (size, size), 255), rough, metal))

    albedo.save(os.path.join(OUT_DIR, "red_armor_albedo.png"))
    normal.save(os.path.join(OUT_DIR, "red_armor_normal.png"))
    mr.save(os.path.join(OUT_DIR, "red_armor_mr.png"))
    emissive.save(os.path.join(OUT_DIR, "red_armor_emissive.png"))


def generate_undersuit_textures(size: int = 512):
    albedo = Image.new("RGB", (size, size), (22, 27, 36))
    height = Image.new("L", (size, size), 120)
    da = ImageDraw.Draw(albedo)
    dh = ImageDraw.Draw(height)

    # Crisp hex tech-weave undersuit pattern
    step = 24
    for row in range(size // step + 2):
        for col in range(size // step + 2):
            cx = col * step + (step // 2 if row % 2 else 0)
            cy = row * step
            pts = [
                (cx + 8, cy),
                (cx + 4, cy + 7),
                (cx - 4, cy + 7),
                (cx - 8, cy),
                (cx - 4, cy - 7),
                (cx + 4, cy - 7),
            ]
            da.polygon(pts, fill=(28, 34, 46), outline=(14, 17, 24))
            dh.polygon(pts, fill=165, outline=70)

    # Subtle crimson fiber highlight seams
    da.line([(0, size // 2), (size, size // 2)], fill=(90, 20, 24), width=3)

    normal = height_to_normal(np.array(height.filter(ImageFilter.GaussianBlur(0.6))), strength=2.6)
    mr = Image.merge(
        "RGB",
        (
            Image.new("L", (size, size), 255),
            Image.new("L", (size, size), 185),  # Matte tech fabric
            Image.new("L", (size, size), 32),   # Low metallic
        ),
    )
    albedo.save(os.path.join(OUT_DIR, "undersuit_albedo.png"))
    normal.save(os.path.join(OUT_DIR, "undersuit_normal.png"))
    mr.save(os.path.join(OUT_DIR, "undersuit_mr.png"))


def generate_visor_and_blade_textures(size: int = 512):
    # Smoked glossy visor with subtle fiery orange anime reflection stripe
    visor = Image.new("RGB", (size, size), (8, 12, 20))
    dv = ImageDraw.Draw(visor)
    for i in range(60):
        t = i / 60.0
        col = (int(12 + 220 * (1 - t)), int(18 + 80 * (1 - t)), int(28 + 20 * (1 - t)))
        dv.line([(0, 175 + i), (size, 130 + i)], fill=col, width=2)
    visor.save(os.path.join(OUT_DIR, "visor_albedo.png"))

    # Plasma energy sword blade (white-hot center -> blazing orange -> crimson edge)
    arr = np.zeros((size, size, 3), dtype=np.uint8)
    xx = np.linspace(-1, 1, size)[None, :]
    core = np.exp(-((xx * 3.8) ** 2))
    edge = np.clip(1.0 - np.abs(xx), 0, 1)
    arr[:, :, 0] = np.clip(255 * (0.65 * edge + 0.35 * core), 0, 255)
    arr[:, :, 1] = np.clip(255 * (0.38 * edge + 0.62 * core), 0, 255)
    arr[:, :, 2] = np.clip(255 * (0.06 * edge + 0.88 * core), 0, 255)
    blade = Image.fromarray(arr, mode="RGB")
    blade.save(os.path.join(OUT_DIR, "blade_emissive.png"))


if __name__ == "__main__":
    generate_armor_textures(1024)
    generate_undersuit_textures(512)
    generate_visor_and_blade_textures(512)
    print("Generated PBR texture maps in:", OUT_DIR)
