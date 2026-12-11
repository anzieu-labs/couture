"""Checks the PES files the app writes against pyembroidery (pip install pyembroidery):
the same stitches written by pyembroidery give the same bytes, and the file reads back.
    python3 tools/embroidery/check.py out/sample.json out/sample.pes"""
import json, sys
from io import BytesIO
import pyembroidery as p
from pyembroidery import PesWriter
from pyembroidery.EmbThreadPec import get_thread_set

design = json.load(open(sys.argv[1]))
ours = open(sys.argv[2], "rb").read()
CMD = {"stitch": p.STITCH, "jump": p.JUMP, "trim": p.TRIM, "color": p.COLOR_CHANGE, "end": p.END}
palette = get_thread_set()
pat = p.EmbPattern()
pat.metadata("name", design["name"])
for code in design["threads"]:
    t = palette[code]
    pat.add_thread(p.EmbThread(t.color))
for s in design["stitches"]:
    pat.add_stitch_absolute(CMD[s["cmd"]], s["x"], s["y"])

ref = BytesIO()
p.write_pes(pat, ref, {"encode": False})
ref = ref.getvalue()
if ref != ours:
    at = next((i for i in range(min(len(ref), len(ours))) if ref[i] != ours[i]), min(len(ref), len(ours)))
    print(f"DIFFERENT: pyembroidery {len(ref)} bytes, ours {len(ours)}; first difference at byte {at}")
    print("  ref ", ref[max(0, at - 8):at + 16].hex(" "))
    print("  ours", ours[max(0, at - 8):at + 16].hex(" "))
    sys.exit(1)
print(f"identical to pyembroidery: {len(ours)} bytes")

back = p.read_pes(BytesIO(ours))
sewn = [(x, y) for x, y, c in back.stitches if c & p.COMMAND_MASK == p.STITCH]
want = [(s["x"], s["y"]) for s in design["stitches"] if s["cmd"] == "stitch"]
print(f"read back: {len(sewn)} stitches (written {len(want)}), {back.count_color_changes() + 1} colours, threads",
      [t.description for t in back.threadlist])
x0, y0, x1, y1 = back.bounds()
print(f"extent {(x1 - x0) / 10:.1f} × {(y1 - y0) / 10:.1f} mm")
longest, last = 0, None
for x, y, c in back.stitches:
    if c & p.COMMAND_MASK != p.STITCH:
        last = None
        continue
    if last:
        longest = max(longest, ((x - last[0]) ** 2 + (y - last[1]) ** 2) ** 0.5)
    last = (x, y)
print(f"longest stitch {longest / 10:.1f} mm (jumps left out)")
assert (x1 - x0) <= 1000 and (y1 - y0) <= 1000, "larger than the SE700's 100 x 100 mm hoop"
assert longest <= 121, "a stitch longer than 12.1 mm"
