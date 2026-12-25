#!/usr/bin/env python3
"""Class models of ours: the statue skins Golden (titantf/titan#1346), Ice (#1487) and Silver (#1677), and the
Civilian and the Yeti fitted to each class (#1591, fitted_models.py), and the most worn cosmetics and
most used weapons in the same gold and ice (cast_models.py), and the custom taunts' (taunt_models.py). And six of TF2's MvM robots in the gold for
titan-mvm's Australium robots (#1711): "models/titan/goldbots2/bot_<class>.mdl", in the material of
the gold2 body.

Makes "models/titan/statue/<class>.mdl", one body for the Golden and the Ice skin, from the nine stock
class models in a TF2 install's tf2_misc VPK: the stock .vvd, .dx90.vtx and .phy, and an .mdl whose every
material is ours. No new textures and no recompile: the .mdl gets strings and a skin table appended and
its offsets pointed at them, so bones, animations, hitboxes and the VVD/VTX checksum stay the stock ones.

Skin 8 is ice and every other one gold (statue_mdl). The game itself takes skin 0 on RED and 1 on BLU, 4
to 7 on a zombie robot and 22 to 25 on a zombie Spy, so the body is gold unless the plugin asks for ice.
build() reads every finished .mdl again and stops when a class has it otherwise (check_skins).

Gold (#1659): the game draws the Saxxy's gold on a living body as if it had no base texture, so on
plain white, and the body looked white in the light. Ours takes a plain white base on purpose and gets
its gold from $color2 alone, below 1, with a gold $phongtint so the shine is gold too. No proxy: the
stock one sets $color2 again. Ice uses the textures of the stock statue material (the Spy-cicle's) with
its own values: the stock one has very strong white highlights and looks shiny white, not like ice, in
sunlight; compared on a client with HDR on and off (#1487).

Silver (#1677) is "models/titan/silver/<class>.mdl": a body of its own with neutral colours and one of
TF2's own neutral reflections. Its material is the only file that is not a copy of a gold2 one but
for the names in the .mdl, yet a model names its material, so a player downloads the models again.

A client keeps a file it has, so a changed material or model needs a new folder (the first sets
were models/titan/golden and models/titan/ice, then gold2 and ice2 with a body each; the materials gold2
and ice2 are still the statue's, and "gold" is the cast cosmetics' and weapons').

  python3 golden-models.py archives <tf/tf2_misc_dir.vpk>   VPK archive numbers holding the models
  python3 golden-models.py build <tf/tf2_misc_dir.vpk> <own> <out>  writes <out>/models and
                                                             <out>/materials; <own>/models holds
                                                             the source meshes that are not stock
  python3 golden-models.py list <out>                         "<git blob sha1>\t<bytes>\t<path>" lines

Run by .github/workflows/golden-models.yml, which uploads <out> to the FastDL; the game servers fetch
the same files (game/server/golden-files.txt, setup-golden.sh) and titan-cosmetics (skin_statue.sp)
puts them in the downloads table. The files are made from Valve's and never go into git.
"""

import hashlib
import os
import struct
import sys

import cast_models
import fitted_models
import taunt_models

CLASSES = ("scout", "soldier", "pyro", "demo", "medic", "heavy", "sniper", "spy", "engineer")
PARTS = (".mdl", ".vvd", ".dx90.vtx", ".phy")
# The robots with a gold body (#1711), the ones that turn Australium most often: all of them is 4.5 MB to
# download, these are 2 MB. The same list as include/titan/gold-robot.inc.
ROBOTS = ("scout", "soldier", "pyro", "demo", "heavy", "sniper")
GOLD_VMT = """"VertexlitGeneric"
{
	"$basetexture" "models/player/shared/gold_player"
	"$color2" "[4 3.2 1.4]"

	"$phong" "1"
	"$phongexponent" "10"
	"$phongboost" "1"
	"$phongtint" "[1 .62 .12]"
	"$phongfresnelranges" "[.25 1 4]"
	"$basemapalphaphongmask" "1"

	"$envmap" "cubemaps/cubemap_gold001"
	"$envmaptint" "[1.5 1.2 .2]"

	"$rimlight" "1"
	"$rimlightexponent" "4"
	"$rimlightboost" "2"
}
"""
# On the game's own 1x1 white texture; #1659 has the pictures the values were picked from.
GOLD2_VMT = """"VertexlitGeneric"
{
	"$basetexture" "vgui/white"
	"$color2" "[.72 .53 .10]"

	"$phong" "1"
	"$phongexponent" "10"
	"$phongboost" "1"
	"$phongtint" "[.7 .45 .08]"
	"$phongfresnelranges" "[.25 1 4]"
	"$basemapalphaphongmask" "1"

	"$envmap" "cubemaps/cubemap_gold001"
	"$envmaptint" "[1.5 1.2 .2]"

	"$rimlight" "1"
	"$rimlightexponent" "4"
	"$rimlightboost" ".7"
}
"""
# GOLD2_VMT without the colour: cubemap_shapes002 is grey and as bright as cubemap_gold001.
SILVER_VMT = """"VertexlitGeneric"
{
	"$basetexture" "vgui/white"
	"$color2" "[.42 .43 .46]"

	"$phong" "1"
	"$phongexponent" "10"
	"$phongboost" "1"
	"$phongtint" "[.5 .52 .56]"
	"$phongfresnelranges" "[.25 1 4]"
	"$basemapalphaphongmask" "1"

	"$envmap" "cubemaps/cubemap_shapes002"
	"$envmaptint" "[1.15 1.18 1.25]"

	"$rimlight" "1"
	"$rimlightexponent" "4"
	"$rimlightboost" ".7"
}
"""
ICE_VMT = """"VertexlitGeneric"
{
	"$basetexture" "models/player/shared/ice_player"
	"$bumpmap" "models/weapons/c_items/c_xms_cold_shoulder_normal"
	"$color2" "[.6 .85 1.1]"
	"$phong" "1"
	"$phongexponent" "200"
	"$phongboost" "20"
	"$phongtint" "[.45 .8 1]"
	"$phongfresnelranges" "[.25 1 4]"
	"$basemapalphaphongmask" "1"
	"$lightwarptexture" "models/player/shared/ice_player_lightwarp"
	"$envmap" "Effects/cubemapper"
	"$envmaptint" "[.08 .17 .26]"
	"$rimlight" "1"
	"$rimlightexponent" "50"
	"$rimlightboost" "6"
}
"""
# A unit vector that is parallel to no normal in these models, so the shader never has to normalize a zero.
PLAIN_TANGENT = struct.pack("<4f", 0.36, 0.48, 0.8, 1)
# Folder below materials/models/titan, and the material's name -> the material.
MATERIALS = {"gold": GOLD_VMT, "gold2": GOLD2_VMT, "ice2": ICE_VMT, "silver": SILVER_VMT}
# The body of the Golden and Ice skins, its two materials below materials/models/titan, and the skin that is
# ice: the same as STATUE_ICE_SKIN in titan-cosmetics/skin_statue.sp.
STATUE = "statue"
STATUE_GOLD, STATUE_ICE = "gold2\\gold2", "ice2\\ice2"
ICE_SKIN = 8


def vpk_tree(path):
    """{path: (archive, offset, length, preload, data start)} of a VPK directory file (v1 or v2)."""
    with open(path, "rb") as f:
        sig, ver, size = struct.unpack("<III", f.read(12))
        if sig != 0x55AA1234:
            sys.exit(f"{path}: not a VPK directory")
        head = 12 if ver == 1 else 28
        f.seek(head)
        data = f.read(size)
    pos, out = 0, {}

    def cstr():
        nonlocal pos
        end = data.index(b"\0", pos)
        s = data[pos:end].decode("latin-1")
        pos = end + 1
        return s

    while ext := cstr():
        while folder := cstr():
            while name := cstr():
                _crc, pre, idx, off, length, _end = struct.unpack_from("<IHHIIH", data, pos)
                pos += 18
                full = (folder + "/" if folder != " " else "") + name + ("." + ext if ext != " " else "")
                out[full.lower()] = (idx, off, length, data[pos : pos + pre], head + size)
                pos += pre
    return out


def vpk_read(dir_path, entry):
    idx, off, length, pre, start = entry
    if length == 0:
        return pre
    path, at = (dir_path, start + off) if idx == 0x7FFF else (dir_path.replace("_dir.vpk", f"_{idx:03d}.vpk"), off)
    with open(path, "rb") as f:
        f.seek(at)
        return pre + f.read(length)


def stock_paths():
    return [f"models/player/{c}{p}" for c in CLASSES for p in PARTS]


def robot_stock_paths():
    return [f"models/bots/{r}/bot_{r}{p}" for r in ROBOTS for p in PARTS]


def fitted_stock_paths():
    """The fitted characters' source meshes that are in the game itself (the Yeti)."""
    return [f"models/{s}{e}" for s in fitted_models.STOCK_SOURCES for e in fitted_models.SOURCE_PARTS]


def silver_mdl(mdl, cls):
    """The stock class .mdl with every texture the silver one."""
    return repoint(mdl, f"titan/silver/{cls}.mdl", "silver", "models\\titan\\silver\\")


def statue_mdl(mdl, cls):
    """The stock class .mdl in gold, and in ice in skin ICE_SKIN: a skin table of its own, one material on every mesh."""
    data, num_tex, num_cd = repoint(mdl, f"titan/{STATUE}/{cls}.mdl", STATUE_GOLD, "models\\titan\\")
    if num_tex < 2:
        sys.exit(f"{cls}.mdl: one texture, no place for the ice")
    b = bytearray(data)
    tex_index = struct.unpack_from("<i", b, 208)[0]
    refs, families = struct.unpack_from("<2i", b, 220)
    at = tex_index + 64
    struct.pack_into("<i", b, at, len(b) - at)
    b += STATUE_ICE.encode() + b"\0"
    while len(b) % 4:
        b.append(0)
    families = max(families, ICE_SKIN + 1)
    table = len(b)
    for skin in range(families):
        b += struct.pack("<h", 1 if skin == ICE_SKIN else 0) * refs
    while len(b) % 4:
        b.append(0)
    struct.pack_into("<2i", b, 224, families, table)
    struct.pack_into("<i", b, 76, len(b))
    return bytes(b), num_tex, num_cd


def skins_of(mdl):
    """The materials each skin of an .mdl shows, as the game finds them: one set for each skin."""

    def text(at):
        return mdl[at : mdl.index(b"\0", at)].decode("latin-1").lower()

    _, tex_index, num_cd, cd_index, refs, families, table = struct.unpack_from("<7i", mdl, 204)
    folders = {text(struct.unpack_from("<i", mdl, cd_index + 4 * i)[0]) for i in range(num_cd)}
    skins = []
    for skin in range(families):
        used = struct.unpack_from(f"<{refs}h", mdl, table + 2 * refs * skin)
        names = {text(tex_index + 64 * t + struct.unpack_from("<i", mdl, tex_index + 64 * t)[0]) for t in used}
        skins.append({folder + name for folder in folders for name in names})
    return skins


def check_skins(mdl, cls):
    """The finished body is all ice in ICE_SKIN and all gold in every other skin, so in both teams' too."""
    skins = skins_of(mdl)
    for skin, found in enumerate(skins):
        want = {"models\\titan\\" + (STATUE_ICE if skin == ICE_SKIN else STATUE_GOLD)}
        if found != want:
            sys.exit(f"{cls}.mdl: skin {skin} is {sorted(found)}, not {sorted(want)}")
    if len(skins) <= ICE_SKIN:
        sys.exit(f"{cls}.mdl: {len(skins)} skins, none is the ice one")
    return len(skins)


def own_vtx(vtx, cls):
    """The .dx90.vtx without the stock materials it may name for its far versions: ours has the same one in all."""
    b = bytearray(vtx)
    lods, at = struct.unpack_from("<2i", b, 20)
    swaps = sum(struct.unpack_from("<i", b, at + 8 * i)[0] for i in range(lods))
    for i in range(lods):
        struct.pack_into("<i", b, at + 8 * i, 0)
    print(f"{cls}.dx90.vtx: {lods} versions, {swaps} materials of the far ones taken out")
    return bytes(b)


def robot_mdl(mdl, robot):
    """The stock robot .mdl in the gold of materials/models/titan/gold2. Its UberCharge textures and their folder stay."""
    return repoint(mdl, f"titan/goldbots2/bot_{robot}.mdl", "gold2", "models\\titan\\gold2\\", keep_tex="effects invulnfx", only_cd="\\bots\\")


def repoint(mdl, header, texture, folder, keep_tex="", only_cd=""):
    """`mdl` with the name `header`, every texture `texture` but those with a word of `keep_tex` in their
    name, and every $cdmaterials (that has `only_cd` in it) `folder`."""
    b = bytearray(mdl)
    ident, version = struct.unpack_from("<4si", b, 0)
    if ident != b"IDST" or not 44 <= version <= 49:
        sys.exit(f"{header}: not a studio model ({ident!r} v{version})")
    if struct.unpack_from("<i", b, 76)[0] != len(b):
        sys.exit(f"{header}: header length does not match the file")
    num_tex, tex_index, num_cd, cd_index = struct.unpack_from("<4i", b, 204)
    b[12:76] = header.encode().ljust(64, b"\0")

    def text(at):
        return mdl[at : mdl.index(b"\0", at)].decode("latin-1").lower()

    while len(b) % 4:
        b.append(0)
    cd_at = len(b)
    b += f"{folder}\0".encode()
    tex_at = len(b)
    b += f"{texture}\0".encode()
    while len(b) % 4:
        b.append(0)
    for i in range(num_cd):
        if only_cd in text(struct.unpack_from("<i", b, cd_index + 4 * i)[0]):
            struct.pack_into("<i", b, cd_index + 4 * i, cd_at)
    for i in range(num_tex):
        at = tex_index + 64 * i
        if any(word in text(at + struct.unpack_from("<i", b, at)[0]) for word in keep_tex.split()):
            continue
        struct.pack_into("<i", b, at, tex_at - at)
    struct.pack_into("<i", b, 76, len(b))
    return bytes(b), num_tex, num_cd


def plain_vvd(vvd, keep_uv):
    """A stock .vvd without what the gold2 and silver materials never show, which compresses worst (a body is
    6.7 MB to download instead of 8.1). Not for the statue: its ice has a bump map. Every tangent is the same: with $basemapalphaphongmask the skin
    shader takes the mesh's own normal and multiplies the tangents by 0. Without `keep_uv` every texture
    position is 0 too: the base texture is one white pixel. A robot keeps those for its UberCharge textures.
    Points, normals and bone weights stay."""
    ident, version = struct.unpack_from("<4si", vvd, 0)
    vertices, tangents = struct.unpack_from("<2i", vvd, 56)
    count, rest = divmod(len(vvd) - tangents, 16)
    if ident != b"IDSV" or version != 4 or rest or tangents - vertices != count * 48:
        sys.exit(f"not the .vvd layout this knows ({ident!r} v{version})")
    b = bytearray(vvd)
    b[tangents:] = PLAIN_TANGENT * count
    if not keep_uv:
        for at in range(vertices + 40, tangents, 48):
            b[at : at + 8] = bytes(8)
    return bytes(b)


def build(vpk, own, out):
    tree = vpk_tree(vpk)
    for path in stock_paths() + robot_stock_paths() + cast_models.stock_paths():
        if path not in tree:
            sys.exit(f"{path} is not in {vpk}")
    for path in stock_paths():
        stock = vpk_read(vpk, tree[path])
        cls, part = path[len("models/player/") :].split(".", 1)
        statue = silver = stock
        if part == "mdl":
            silver, nt, ncd = silver_mdl(stock, cls)
            statue, _, _ = statue_mdl(stock, cls)
            skins = check_skins(statue, cls)
            print(f"{cls}.mdl: {nt} textures, {ncd} $cdmaterials -> silver and statue; statue: {skins} skins, "
                  f"{ICE_SKIN} is ice, all others (RED 0, BLU 1) are gold")
        elif part == "vvd":
            silver = plain_vvd(stock, keep_uv=False)
        elif part == "dx90.vtx":
            statue = own_vtx(stock, cls)
        write(os.path.join(out, "models/titan/silver", f"{cls}.{part}"), silver)
        write(os.path.join(out, "models/titan", STATUE, f"{cls}.{part}"), statue)
    for path in robot_stock_paths():
        data = vpk_read(vpk, tree[path])
        robot, part = path[len("models/bots/") :].split("/", 1)[0], path.split(".", 1)[1]
        if part == "mdl":
            data, nt, ncd = robot_mdl(data, robot)
            print(f"bot_{robot}.mdl: {nt} textures, {ncd} $cdmaterials -> goldbots2")
        elif part == "vvd":
            data = plain_vvd(data, keep_uv=True)
        write(os.path.join(out, "models/titan/goldbots2", f"bot_{robot}.{part}"), data)
    for name, vmt in MATERIALS.items():
        write(os.path.join(out, "materials/models/titan", name, f"{name}.vmt"), vmt.encode())

    def source(path):
        if path in fitted_stock_paths():
            return vpk_read(vpk, tree[path])
        with open(os.path.join(own, path), "rb") as f:
            return f.read()

    fitted_models.build(CLASSES, lambda p: vpk_read(vpk, tree[p]), source, lambda p, data: write(os.path.join(out, p), data))
    cast_models.build(lambda p: vpk_read(vpk, tree[p]), lambda p, data: write(os.path.join(out, p), data))
    taunt_models.build(lambda p: vpk_read(vpk, tree[p]), source, lambda p, data: write(os.path.join(out, p), data))


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


def listing(out):
    rows = []
    for root, _dirs, files in os.walk(out):
        for n in files:
            full = os.path.join(root, n)
            data = open(full, "rb").read()
            sha = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
            rows.append(f"{sha}\t{len(data)}\t{os.path.relpath(full, out).replace(os.sep, '/')}")
    print("\n".join(sorted(rows, key=lambda r: r.split("\t")[2])))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "archives" and len(sys.argv) == 3:
        t = vpk_tree(sys.argv[2])
        print(" ".join(sorted({f"{t[p][0]:03d}" for p in stock_paths() + robot_stock_paths() + fitted_stock_paths() + cast_models.stock_paths() if p in t and t[p][0] != 0x7FFF})))
    elif cmd == "build" and len(sys.argv) == 5:
        build(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == "list" and len(sys.argv) == 3:
        listing(sys.argv[2])
    else:
        sys.exit(__doc__)
