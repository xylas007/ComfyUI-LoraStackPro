# Lora Stack Pro (ComfyUI)

Install: copy this folder into `ComfyUI/custom_nodes/` and restart ComfyUI.
Node: right-click > Add Node > loaders > lora > **Lora Stack Pro**.

Features
- Per-LoRA on/off, searchable picker, strength, optional separate CLIP strength
- Trigger words per LoRA -> `TRIGGER_WORDS` output
- **Link per LoRA** (Civitai / HuggingFace / direct URL), saved in the workflow -> `LINKS` output
- Missing LoRAs show in red; one-click **Download** (or "Download N missing") into your loras folder
- Drag to reorder, templates (save/load/append, links included), works across Windows/Linux paths
- `on_missing`: error (shows names + links) or skip

Downloads
- Civitai page links need `?modelVersionId=...`. For login-gated files set env var `CIVITAI_API_KEY`; for HF `HF_TOKEN`.
- Private/local IPs are blocked. Disable downloads entirely with `LORA_STACK_DISABLE_DOWNLOAD=1`.
