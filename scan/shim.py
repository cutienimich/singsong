# Stand-ins that let homr (unchanged) run inside a browser: AI models run in a second worker through onnxruntime-web.
import sys, types, json, os
import numpy as np
import js
from pyodide.ffi import to_js

ort = types.ModuleType("onnxruntime")

def call(meta, arrays):
    out = json.loads(js.ortCall(json.dumps(meta), to_js([a.tobytes() for a in arrays])))
    if "error" in out: raise RuntimeError(out["error"])
    return out

def fetch(o):
    raw = js.ortRead(o["at"], o["bytes"]).to_bytes()
    return np.frombuffer(raw, dtype=o["type"]).reshape(o["dims"]).copy()

class OrtValue:
    def __init__(self, arr=None, handle=None): self.arr, self.handle = arr, handle
    @staticmethod
    def ortvalue_from_numpy(a, *_): return OrtValue(np.ascontiguousarray(a))
    def numpy(self): return self.arr

class IOBinding:
    def __init__(self): self.inputs, self.outputs, self.result = {}, [], []
    def bind_cpu_input(self, n, a): self.inputs[n] = OrtValue(np.ascontiguousarray(a))
    def bind_ortvalue_input(self, n, v): self.inputs[n] = v
    def bind_output(self, n, *_):
        if n not in self.outputs: self.outputs.append(n)
    def get_outputs(self): return self.result

class InferenceSession:
    def __init__(self, path, *_, **__):
        self.name = os.path.basename(str(path)); call({"op": "load", "model": self.name}, [])
    def io_binding(self): return IOBinding()
    def get_providers(self): return ["CPUExecutionProvider"]
    def _go(self, inputs, names):
        if self.name.startswith("segnet") and len(inputs) == 1:
            key, v = next(iter(inputs.items())); x = v.arr
            # Desk, margins and empty paper: tiles without crisp edges hold no music, so do not run the model on them
            g = x[:, 0]; edge = (np.abs(np.diff(g, axis=2)) > 28).mean(axis=(1, 2)); keep = np.flatnonzero(edge > .004)
            if len(keep) < len(x):
                part = self._send({key: OrtValue(np.ascontiguousarray(x[keep]))}, names) if len(keep) else None
                if part is None:
                    return [OrtValue(np.zeros((len(x), x.shape[2], x.shape[3]), np.uint8))]
                full = []
                for p in part:
                    a = np.zeros((len(x), *p.arr.shape[1:]), p.arr.dtype); a[keep] = p.arr; full.append(OrtValue(a))
                return full
        return self._send(inputs, names)
    def _send(self, inputs, names):
        meta, arrays = {}, []
        for n, v in inputs.items():
            if v.handle is not None: meta[n] = {"handle": v.handle}
            else: meta[n] = {"type": v.arr.dtype.name, "dims": list(v.arr.shape), "i": len(arrays)}; arrays.append(v.arr)
        out = call({"op": "run", "model": self.name, "inputs": meta, "outputs": names}, arrays)["outputs"]
        return [OrtValue(handle=o["handle"]) if "handle" in o else OrtValue(fetch(o)) for o in out]
    def run(self, names, inputs):
        return [v.numpy() for v in self._go({k: OrtValue(np.ascontiguousarray(a)) for k, a in inputs.items()}, names)]
    def run_with_iobinding(self, iobinding): iobinding.result = self._go(iobinding.inputs, iobinding.outputs)

ort.InferenceSession, ort.OrtValue = InferenceSession, OrtValue
ort.get_available_providers = lambda: ["CPUExecutionProvider"]
ort.set_default_logger_severity = lambda *_: None
sys.modules["onnxruntime"] = ort
for name, attrs in {"rapidocr": ["RapidOCR"], "rapidocr.utils": [], "rapidocr.utils.output": ["RapidOCROutput"], "requests": [], "pypdfium2": []}.items():
    if name not in sys.modules:
        m = types.ModuleType(name); m.__path__ = []
        for a in attrs: setattr(m, a, type(a, (), {}))
        sys.modules[name] = m
