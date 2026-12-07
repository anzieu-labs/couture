"""
Fetches the released weights of the Neural Deformable Optimizer (NeDO, Zhou et al. 2026,
https://github.com/zhojyu/nedo, Apache-2.0) and writes them as JSON for the physics bench
(nedo.ts, `npm run bench:physics -- --nedo`):

    python3 tools/sim-bench/nedo-weights.py [checkpoint.pt]

Without a path, the checkpoint (460 KB) is downloaded from the repository, at a pinned commit.
The output, nedo-weights.json, is not versioned: the weights are someone else's.

Standard library only. A PyTorch checkpoint is a zip of raw tensors and a pickle describing
them; a pickle can run code, so it is read here with every global refused but the three a
plain table of tensors needs — nothing of the file is executed.
"""

import base64
import io
import json
import pickle
import sys
import urllib.request
import zipfile
from pathlib import Path

COMMIT = "d8584335350e9171096d852378e55f47f60b82b8"
URL = f"https://raw.githubusercontent.com/zhojyu/nedo/{COMMIT}/checkpoints/2026-12-05.pt"
OUT = Path(__file__).with_name("nedo-weights.json")


def read(archive: zipfile.ZipFile):
    root = next(n for n in archive.namelist() if n.endswith("/data.pkl"))[: -len("data.pkl")]
    if archive.read(root + "byteorder").strip() != b"little":
        raise ValueError("big-endian checkpoint")

    def rebuild(storage, offset, size, stride, *_):
        _, kind, key, _, _ = storage
        if kind != "FloatStorage":
            raise ValueError(f"unexpected storage {kind}")
        count = 1
        for s in size:
            count *= s
        expected, step = [], 1
        for s in reversed(size):
            expected.insert(0, step)
            step *= s
        if tuple(stride) != tuple(expected):
            raise ValueError("tensor is not contiguous")
        raw = archive.read(f"{root}data/{key}")[4 * offset : 4 * (offset + count)]
        return {"shape": list(size), "data": base64.b64encode(raw).decode()}

    class Table(dict):
        """A dict that can take attributes: a state dict carries its modules' versions as one."""

    class Reader(pickle.Unpickler):
        def find_class(self, module, name):
            if (module, name) == ("collections", "OrderedDict"):
                return Table
            if (module, name) == ("torch._utils", "_rebuild_tensor_v2"):
                return rebuild
            if module == "torch" and name.endswith("Storage"):
                return name
            raise pickle.UnpicklingError(f"refused: {module}.{name}")

        def persistent_load(self, pid):
            return pid

    return Reader(io.BytesIO(archive.read(root + "data.pkl"))).load()


def main():
    if len(sys.argv) > 1:
        blob = Path(sys.argv[1]).read_bytes()
    else:
        with urllib.request.urlopen(URL) as response:
            blob = response.read()
    checkpoint = read(zipfile.ZipFile(io.BytesIO(blob)))
    out = {"source": URL, "config": checkpoint["config"]["network"], "tensors": checkpoint["network"]}
    OUT.write_text(json.dumps(out))
    for name, t in out["tensors"].items():
        print(f"{name:32} {t['shape']}")
    print(f"→ {OUT}")


if __name__ == "__main__":
    main()
