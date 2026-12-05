import asyncio
import ipaddress
import json
import os
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import folder_paths
from aiohttp import web
from server import PromptServer

routes = PromptServer.instance.routes
ALLOWED_EXT = (".safetensors", ".pt", ".pth", ".ckpt", ".bin")
_lock = threading.Lock()


# ---------------------------------------------------------------- lora list
@routes.get("/lora_stack/loras")
async def list_loras(request):
    # drop ComfyUI's cached file list so newly added files are picked up
    getattr(folder_paths, "filename_list_cache", {}).pop("loras", None)
    return web.json_response(folder_paths.get_filename_list("loras"))


# ---------------------------------------------------------------- templates
def _tpl_path():
    try:
        base = os.path.join(folder_paths.get_user_directory(), "default", "lora_stack_pro")
    except Exception:
        base = os.path.join(os.path.dirname(__file__), "data")
    os.makedirs(base, exist_ok=True)
    return os.path.join(base, "templates.json")


def _read_tpl():
    try:
        with open(_tpl_path(), "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _write_tpl(d):
    with open(_tpl_path(), "w", encoding="utf-8") as f:
        json.dump(d, f, indent=2)


@routes.get("/lora_stack/templates")
async def get_templates(request):
    return web.json_response(_read_tpl())


@routes.post("/lora_stack/templates")
async def save_template(request):
    body = await request.json()
    name = str(body.get("name", "")).strip()
    loras = body.get("loras")
    if not name or not isinstance(loras, list):
        return web.json_response({"error": "name and loras required"}, status=400)
    with _lock:
        d = _read_tpl()
        d[name] = {"loras": loras, "modified": int(time.time() * 1000)}
        _write_tpl(d)
    return web.json_response({"ok": True})


@routes.post("/lora_stack/templates/delete")
async def delete_template(request):
    body = await request.json()
    name = str(body.get("name", ""))
    with _lock:
        d = _read_tpl()
        d.pop(name, None)
        _write_tpl(d)
    return web.json_response({"ok": True})


# ---------------------------------------------------------------- download
def _check_host(url):
    p = urllib.parse.urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise ValueError("Link must be an http(s) URL.")
    for info in socket.getaddrinfo(p.hostname, None):
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValueError("Links pointing to local/private addresses are blocked.")


def _normalize_url(url):
    _check_host(url)
    p = urllib.parse.urlparse(url)
    host = p.hostname.lower()
    q = urllib.parse.parse_qs(p.query)
    # civitai.com/models/123?modelVersionId=456  ->  direct download API
    if host.endswith("civitai.com") and p.path.startswith("/models/"):
        vid = (q.get("modelVersionId") or [None])[0]
        if not vid:
            raise ValueError("Civitai link needs ?modelVersionId=... (copy the link from the version you use).")
        return f"https://civitai.com/api/download/models/{vid}"
    # huggingface .../blob/main/file -> .../resolve/main/file
    if host.endswith("huggingface.co") and "/blob/" in p.path:
        return urllib.parse.urlunparse(p._replace(path=p.path.replace("/blob/", "/resolve/", 1)))
    return url


def _dest_path(name):
    rel = name.replace("\\", "/").lstrip("/")
    if not rel or ".." in rel.split("/"):
        raise ValueError("Invalid LoRA file name.")
    if not rel.lower().endswith(ALLOWED_EXT):
        raise ValueError("LoRA file name must end with " + ", ".join(ALLOWED_EXT))
    base = os.path.abspath(folder_paths.get_folder_paths("loras")[0])
    dest = os.path.abspath(os.path.join(base, *rel.split("/")))
    if not dest.startswith(base + os.sep):
        raise ValueError("Invalid destination path.")
    return dest


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _check_host(newurl)
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None:
            # don't leak tokens to the CDN host (and signed CDN URLs reject them)
            new.headers.pop("Authorization", None)
        return new


def _download(url, dest):
    headers = {"User-Agent": "ComfyUI-LoraStackPro/1.0"}
    host = urllib.parse.urlparse(url).hostname.lower()
    if host.endswith("civitai.com") and os.environ.get("CIVITAI_API_KEY"):
        headers["Authorization"] = "Bearer " + os.environ["CIVITAI_API_KEY"]
    if host.endswith("huggingface.co") and os.environ.get("HF_TOKEN"):
        headers["Authorization"] = "Bearer " + os.environ["HF_TOKEN"]

    opener = urllib.request.build_opener(_SafeRedirect)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    try:
        with opener.open(urllib.request.Request(url, headers=headers), timeout=60) as r:
            if "text/html" in (r.headers.get("Content-Type") or ""):
                raise ValueError("That link is a web page, not a direct file. Use the direct download link.")
            expected = int(r.headers.get("Content-Length") or 0)
            size = 0
            with open(tmp, "wb") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
                    size += len(chunk)
            if expected and size != expected:
                raise IOError("Download incomplete.")
        os.replace(tmp, dest)
    except urllib.error.HTTPError as e:
        hint = ""
        if e.code in (401, 403):
            hint = " (login required - set the CIVITAI_API_KEY / HF_TOKEN environment variable)"
        raise IOError(f"HTTP {e.code}{hint}")
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


@routes.post("/lora_stack/download")
async def download(request):
    if os.environ.get("LORA_STACK_DISABLE_DOWNLOAD") == "1":
        return web.json_response({"error": "Downloads are disabled on this server."}, status=403)
    body = await request.json()
    try:
        url = _normalize_url(str(body.get("url", "")).strip())
        dest = _dest_path(str(body.get("name", "")).strip())
    except ValueError as e:
        return web.json_response({"error": str(e)}, status=400)
    if os.path.exists(dest):
        return web.json_response({"status": "exists"})
    try:
        await asyncio.get_running_loop().run_in_executor(None, _download, url, dest)
    except Exception as e:
        return web.json_response({"error": str(e)}, status=502)
    return web.json_response({"status": "ok"})
