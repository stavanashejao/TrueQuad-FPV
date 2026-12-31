"""Bake the offline CC0 textures. Run from game/ with Pillow and etcpak 0.9.15."""

import struct, sys
from pathlib import Path
from PIL import Image, ImageStat
from etcpak import compress_etc2_rgb

source = Path(sys.argv[1])
root = Path("public/terrain")
# Input names from https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_{kind}_1k.jpg
surfaces = (
    "asphalt_02 brick_wall_005 concrete_floor_02 concrete_tiles_02 "
    "concrete_wall_004 sand_01 sandy_gravel weathered_brown_planks grass_path_2"
).split()
for name in surfaces + ["leafy_grass"]:

    def channel(kind):
        return Image.open(source / f"{name}_{kind}_1k.jpg").convert("RGB")

    if name != "leafy_grass":
        channel("diff").save(root / (name + ".jpg"), quality=89, optimize=True)
    x, y, _ = channel("nor_gl").split()

    # The sand scan has a colour offset in both tangent channels. Recenter
    # the mean around the tangent plane before packing the mobile mip base.
    def neutral(c):
        offset = round(127.5 - ImageStat.Stat(c).mean[0])
        return c.point(lambda i: i + offset) if abs(offset) > 2 else c

    x, y = neutral(x), neutral(y)
    rough = channel("rough").convert("L")
    Image.merge("RGB", (x, y, rough)).resize((512, 512), Image.Resampling.LANCZOS).save(
        root / (name + "-n.jpg"), quality=91, subsampling=0, optimize=True
    )

# KTX1, RGB8 ETC2, full mip chain, bottom row first like flipped JPG uploads.
# Keep data maps uncompressed on the GPU so normal/roughness channels stay independent.
for name in surfaces + [
    "leafy_grass",
    "aerial_grass_rock",
    "cliff_side",
    "red_sand",
    "rock_face_03",
    "aerial_beach_01",
    "fir_tree_01_bark_diff",
]:
    img = (
        Image.open(root / (name + ".jpg"))
        .convert("RGBA")
        .transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    )
    assert img.size == (1024, 1024)
    with (root / (name + ".ktx.bin")).open("wb") as f:
        f.write(b"\xabKTX 11\xbb\r\n\x1a\n")
        f.write(
            struct.pack(
                "<13I", 0x04030201, 0, 1, 0, 0x9274, 0x1907, 1024, 1024, 0, 0, 1, 11, 0
            )
        )
        for level in range(11):
            size = 1024 >> level
            mip = img.resize((size, size), Image.Resampling.LANCZOS)
            if size < 4:
                mip = mip.resize((4, 4), Image.Resampling.NEAREST)
            data = compress_etc2_rgb(mip.tobytes(), mip.width, mip.height)
            assert len(data) == max(4, size) ** 2 // 2
            f.write(struct.pack("<I", len(data)))
            f.write(data)
