# SingSong's own driver: calls homr (unchanged) and also cuts out the text under each staff, straightened.
import json, xml.etree.ElementTree as ET
import cv2, numpy as np
from homr.main import detect_staffs_in_image, ProcessingConfig
from homr.model import MultiStaff
from homr.system_repair import repair_systems
from homr.staff_parsing import parse_staffs
from homr.transformer.configs import Config
from homr.music_xml_generator import generate_xml, XmlGeneratorArguments

def clean(g):
    g = g.astype(np.float32)
    bg = cv2.GaussianBlur(cv2.dilate(cv2.GaussianBlur(g, (0, 0), 1.2), np.ones((25, 25))), (0, 0), 20)
    n = np.clip(g / np.maximum(bg, 1), 0, 1)
    lo = np.percentile(n, 1)
    return (np.clip((n - lo) / max(.05, .97 - lo), 0, 1) * 255).astype(np.uint8)

def read_sheet(path, step, fast=False):
    cfg = ProcessingConfig(False, False, False, False, -1, False, False, False, False)
    step("staff")
    multi, image, debug, _, _, back = detect_staffs_in_image(path, cfg)
    multi = repair_systems(debug, multi)
    gray = cv2.imread(path, cv2.IMREAD_GRAYSCALE); H, W = gray.shape
    def line(staff):  # staff edges in photo coordinates
        out = []
        for j in range(0, len(staff.grid[0].y), 5):  # a piano pair is one Staff with ten lines
            p = [(back((q.x, q.y[j])), back((q.x, q.y[j + 4]))) for q in staff.grid]
            out.append((np.array([a[0] for a, _ in p]), np.array([a[1] for a, _ in p]), np.array([b[1] for _, b in p])))
        return out
    systems = [[l for s in m.staffs for l in line(s)] for m in multi]

    def hyphens(im, u):  # short flat marks: OCR often drops them, and they say where a word is split
        n, _, st, c = cv2.connectedComponentsWithStats((im < 150).astype(np.uint8), connectivity=8)
        return [[float(c[i][0]), float(c[i][1]), float(st[i][2])] for i in range(1, n)
                if .3 * u < st[i][2] < 1.5 * u and st[i][3] < .5 * u and st[i][2] > 1.7 * st[i][3]]
    strips = []; k = max(1.0, min(3.0, 2600 / W))
    for i, s in enumerate(systems):
        x, top, bot = s[0]; unit = float(np.median(bot - top)) / 4
        nxt = s[1] if len(s) > 1 else systems[i + 1][0] if i + 1 < len(systems) else None
        x0, x1 = float(x.min()), float(x.max()); xs = np.arange(x0, x1, 1 / k, dtype=np.float32)
        a = np.interp(xs, x, bot) + unit * .8
        b = np.interp(xs, nxt[0], nxt[1]) - unit * .8 if nxt is not None else a + unit * 14
        h = int(max(8, np.median(b - a) * k)); t = np.linspace(0, 1, h, dtype=np.float32)[:, None]
        my = (a[None] * (1 - t) + b[None] * t).astype(np.float32); mx = np.repeat(xs[None], h, 0)
        im = clean(cv2.remap(gray, mx, my, cv2.INTER_CUBIC, borderValue=255))
        strips.append({"x0": x0, "k": k, "png": cv2.imencode(".png", im)[1].tobytes(),
                       "y0": float(np.min(top)) - unit * 8, "y1": float(np.max(bot)) + unit * 8, "unit": unit, "dash": hyphens(im, unit * k)})
    x, top, _ = systems[0][0]; y = int(max(20, top.min() - 2))
    head = clean(gray[max(0, y - int(strips[0]["unit"] * 34)):y, max(0, int(x.min() - 20)):int(x.max() + 20)])
    head = cv2.resize(head, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    step("text", 0, strips, cv2.imencode(".png", head)[1].tobytes())
    if fast:  # only the top staff of each system: the melody
        multi = [MultiStaff([m.staffs[0]], []) for m in multi]
    step("notes", sum(len(m.staffs) for m in multi))
    conf = Config(); conf.use_gpu_inference = False; conf.use_coreml_encoder = False
    parts = parse_staffs(debug, multi, image, selected_staff=-1, config=conf, page_to_input_image=back)
    xml = ET.tostring(generate_xml(XmlGeneratorArguments(None, None, None), parts, ""), encoding="unicode")
    return xml
