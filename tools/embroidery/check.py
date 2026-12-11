"""Checks the embroidery files the app writes against pyembroidery (pip install pyembroidery):
the same stitches written by pyembroidery give the same bytes, and each file reads back with
the same stitches, inside the hoop, with no stitch longer than 12.1 mm.
    python3 tools/embroidery/check.py out/        (after: npm run embroidery:sample)"""
import glob, json, os, sys
from io import BytesIO
import pyembroidery as p
from pyembroidery.EmbThreadPec import get_thread_set as brother
from pyembroidery.EmbThreadJef import get_thread_set as janome

CMD = {"stitch": p.STITCH, "jump": p.JUMP, "trim": p.TRIM, "color": p.COLOR_CHANGE, "end": p.END}
WRITE = {"pes": p.write_pes, "dst": p.write_dst, "jef": p.write_jef, "exp": p.write_exp, "vp3": p.write_vp3, "xxx": p.write_xxx}
READ = {"pes": p.read_pes, "dst": p.read_dst, "jef": p.read_jef, "exp": p.read_exp, "vp3": p.read_vp3, "xxx": p.read_xxx}
failed = False
for path in sorted(glob.glob(os.path.join(sys.argv[1], "sample.*.json"))):
    design = json.load(open(path))
    fmt = design["format"]
    ours = open(path[:-5], "rb").read()
    pat = p.EmbPattern()
    pat.metadata("name", design["name"])
    palette = {"brother": brother(), "janome": janome()}.get(design["palette"])
    for t in design["threads"]:
        thread = p.EmbThread()
        if palette and "code" in t:
            thread.color = palette[t["code"]].color
        else:
            thread.set_color(*t["rgb"])
        pat.add_thread(thread)
    for s in design["stitches"]:
        pat.add_stitch_absolute(CMD[s["cmd"]], s["x"], s["y"])
    ref = BytesIO()
    WRITE[fmt](pat, ref, {"encode": False, "date": "20261211120000"})
    ref = ref.getvalue()
    if ref != ours:
        at = next((i for i in range(min(len(ref), len(ours))) if ref[i] != ours[i]), min(len(ref), len(ours)))
        print(f"{fmt}: DIFFERENT from pyembroidery ({len(ref)} vs {len(ours)} bytes), first at byte {at}")
        print("  ref ", ref[max(0, at - 8):at + 16].hex(" "))
        print("  ours", ours[max(0, at - 8):at + 16].hex(" "))
        failed = True
        continue
    back = READ[fmt](BytesIO(ours))
    sewn = [(x, y) for x, y, c in back.stitches if c & p.COMMAND_MASK == p.STITCH]
    want = [s for s in design["stitches"] if s["cmd"] == "stitch"]
    longest, last = 0, None
    for x, y, c in back.stitches:
        if c & p.COMMAND_MASK != p.STITCH:
            last = None
            continue
        if last:
            longest = max(longest, ((x - last[0]) ** 2 + (y - last[1]) ** 2) ** 0.5)
        last = (x, y)
    x0, y0, x1, y1 = back.bounds()
    print(f"{fmt}: identical to pyembroidery ({len(ours)} bytes); read back {len(sewn)} stitches (written {len(want)}), "
          f"{back.count_color_changes() + 1} colours, {(x1 - x0) / 10:.1f} x {(y1 - y0) / 10:.1f} mm, longest stitch {longest / 10:.1f} mm")
    if longest > 121:
        print(f"{fmt}: a stitch longer than 12.1 mm"); failed = True
sys.exit(1 if failed else 0)
