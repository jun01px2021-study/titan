"""What a downloaded map (.bsp) and navigation mesh (.nav) must look like. Used by mapfetch.py (same folder)."""
import os
import struct

NAV_MAGIC = 0xFEEDFACE


def check_bsp(path):
    """VBSP header, a known version and every lump inside the file."""
    size = os.path.getsize(path)
    with open(path, "rb") as f:
        head = f.read(8 + 64 * 16)
    if len(head) < 8 + 64 * 16 or head[:4] != b"VBSP":
        return "not a BSP file"
    (version,) = struct.unpack_from("<i", head, 4)
    if version not in (19, 20, 21):
        return f"unknown BSP version {version}"
    for i in range(64):
        off, length, _ver, _cc = struct.unpack_from("<iiii", head, 8 + i * 16)
        if off < 0 or length < 0 or (length and off + length > size):
            return f"lump {i} outside the file (truncated?)"
    return None


def nav_bsp_size(path):
    """Check a Source navigation mesh header. Return (error, BSP size the nav was built for or None)."""
    with open(path, "rb") as f:
        head = f.read(16)
    magic, version = struct.unpack_from("<II", head) if len(head) >= 8 else (0, 0)
    if magic != NAV_MAGIC:
        return "not a NAV file", None
    if not 1 <= version <= 32:
        return f"unknown NAV version {version}", None
    at = 12 if version >= 10 else 8  # version >= 10 adds a sub-version, >= 4 stores the BSP size
    return None, (struct.unpack_from("<I", head, at)[0] if version >= 4 and len(head) >= at + 4 else None)
