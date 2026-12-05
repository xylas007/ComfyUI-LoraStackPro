import json
from collections import OrderedDict

import folder_paths
import comfy.sd
import comfy.utils

_CACHE = OrderedDict()   # path -> (mtime, lora_state_dict)
_CACHE_MAX = 4


def _norm(s):
    return str(s).replace("\\", "/").strip().lower()


def resolve_lora(name, _retry=True):
    """Find a lora in the loras folders even if the workflow was made on another OS
    (backslashes vs slashes) or with a different subfolder layout (unique filename match)."""
    if not name or name == "None":
        return None
    names = folder_paths.get_filename_list("loras")
    n = _norm(name)
    for l in names:
        if _norm(l) == n:
            return l
    base = n.rsplit("/", 1)[-1]
    matches = [l for l in names if _norm(l).rsplit("/", 1)[-1] == base]
    if len(matches) == 1:
        return matches[0]
    if _retry:  # maybe the file was added after ComfyUI cached the list: rescan once
        getattr(folder_paths, "filename_list_cache", {}).pop("loras", None)
        return resolve_lora(name, _retry=False)
    return None


def _load(rel):
    import os
    path = folder_paths.get_full_path("loras", rel)
    mtime = os.path.getmtime(path)
    hit = _CACHE.get(path)
    if hit and hit[0] == mtime:
        _CACHE.move_to_end(path)
        return hit[1]
    data = comfy.utils.load_torch_file(path, safe_load=True)
    _CACHE[path] = (mtime, data)
    while len(_CACHE) > _CACHE_MAX:
        _CACHE.popitem(last=False)
    return data


class LoraStackPro:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                # Managed by the JS UI (hidden). Holds the whole stack as JSON.
                "lora_data": ("STRING", {"default": "[]"}),
                "on_missing": (["error", "skip"], {"default": "error"}),
            },
            "optional": {
                "model": ("MODEL",),
                "clip": ("CLIP",),
            },
        }

    RETURN_TYPES = ("MODEL", "CLIP", "STRING", "STRING")
    RETURN_NAMES = ("MODEL", "CLIP", "TRIGGER_WORDS", "LINKS")
    FUNCTION = "apply"
    CATEGORY = "loaders/lora"

    def apply(self, lora_data, on_missing="error", model=None, clip=None):
        try:
            entries = json.loads(lora_data or "[]")
            assert isinstance(entries, list)
        except Exception:
            raise ValueError("Lora Stack Pro: lora_data is not valid JSON.")

        active, missing = [], []
        for e in entries:
            if not isinstance(e, dict) or not e.get("on", True):
                continue
            name = e.get("lora")
            if not name or name == "None":
                continue
            found = resolve_lora(name)
            if found:
                active.append((e, found))
            else:
                missing.append(e)

        if missing and on_missing == "error":
            lines = []
            for e in missing:
                link = (e.get("link") or "").strip()
                lines.append(f"  - {e.get('lora')}" + (f"  ->  {link}" if link else "  (no link provided)"))
            raise FileNotFoundError(
                "Lora Stack Pro: missing LoRA file(s):\n" + "\n".join(lines) +
                "\nUse the Download button on the node, or set on_missing to 'skip'."
            )

        triggers, links = [], []
        for e, rel in active:
            link = (e.get("link") or "").strip()
            if link:
                links.append(f"{e.get('lora')}: {link}")
            tw = (e.get("trigger") or "").strip()
            if tw:
                triggers.append(tw)

            sm = float(e.get("strength", 1.0))
            sc = sm
            if e.get("separate_clip") and e.get("clip_strength") is not None:
                sc = float(e["clip_strength"])
            if sm == 0 and sc == 0:
                continue
            if model is None and clip is None:
                continue
            lora = _load(rel)
            model, clip = comfy.sd.load_lora_for_models(model, clip, lora, sm, sc)

        return (model, clip, ", ".join(triggers), "\n".join(links))


NODE_CLASS_MAPPINGS = {"LoraStackPro": LoraStackPro}
NODE_DISPLAY_NAME_MAPPINGS = {"LoraStackPro": "Lora Stack Pro"}
