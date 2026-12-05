import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const NODE = "LoraStackPro";
let loraList = [];

/* ------------------------------------------------------------ helpers */
const norm = (s) => (s || "").replace(/\\/g, "/").trim().toLowerCase();
const base = (s) => norm(s).split("/").pop();

function exists(name) {
  if (!name || name === "None") return true;
  const n = norm(name);
  if (loraList.some((l) => norm(l) === n)) return true;
  return loraList.filter((l) => base(l) === base(name)).length === 1;
}
const isMissing = (e) => e.lora && e.lora !== "None" && !exists(e.lora);

async function refreshLoras() {
  try {
    loraList = await (await api.fetchApi("/lora_stack/loras")).json();
  } catch (e) {
    console.warn("[LoraStackPro] could not load lora list", e);
  }
}

function notify(msg, severity = "info") {
  try {
    app.extensionManager.toast.add({ severity, summary: "Lora Stack Pro", detail: msg, life: 5000 });
  } catch {
    if (severity === "error") alert(msg);
    else console.log(msg);
  }
}

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k);
  return el;
}

function newEntry(p = {}) {
  return { on: true, lora: "None", strength: 1.0, separate_clip: false, clip_strength: 1.0, trigger: "", link: "", open: false, ...p };
}

function parse(v) {
  try {
    const a = JSON.parse(v || "[]");
    return Array.isArray(a) ? a.map((e) => newEntry(e)) : [];
  } catch {
    return [];
  }
}

function openLink(url) {
  url = (url || "").trim();
  if (!/^https?:\/\//i.test(url)) return notify("Link must start with http:// or https://", "warn");
  window.open(url, "_blank", "noopener");
}

/* ------------------------------------------------------------ css */
const CSS = `
.ls-root{display:flex;flex-direction:column;gap:4px;width:100%;box-sizing:border-box;font-size:12px;color:var(--input-text,#ddd);padding:2px 0;user-select:none}
.ls-root *{box-sizing:border-box}
.ls-bar{display:flex;gap:4px;flex-wrap:wrap}
.ls-btn{background:var(--comfy-input-bg,#222);color:var(--input-text,#ddd);border:1px solid var(--border-color,#4e4e4e);border-radius:6px;padding:4px 8px;cursor:pointer;font-size:12px}
.ls-btn:hover{filter:brightness(1.3)}
.ls-btn.grow{flex:1}
.ls-btn.warn{border-color:#c9a227;color:#f0cf65}
.ls-btn.icon{padding:3px 6px;min-width:24px}
.ls-btn.on{border-color:#5aa0ff;color:#8fc0ff}
.ls-btn:disabled{opacity:.5;cursor:wait}
.ls-card{background:var(--comfy-input-bg,#222);border:1px solid var(--border-color,#4e4e4e);border-radius:8px;overflow:hidden}
.ls-card.missing{border-color:#c0392b}
.ls-card.off .ls-row>.ls-pick,.ls-card.off .ls-row>.ls-num{opacity:.45}
.ls-card.dragover{outline:2px dashed #5aa0ff}
.ls-row{display:flex;align-items:center;gap:5px;padding:4px 6px}
.ls-handle{cursor:grab;opacity:.5;padding:0 2px}
.ls-sw{position:relative;width:30px;height:16px;flex:none;cursor:pointer}
.ls-sw input{display:none}
.ls-sw span{position:absolute;inset:0;background:#555;border-radius:10px;transition:.15s}
.ls-sw span:before{content:"";position:absolute;width:12px;height:12px;left:2px;top:2px;background:#ddd;border-radius:50%;transition:.15s}
.ls-sw input:checked+span{background:#4a7fd4}
.ls-sw input:checked+span:before{transform:translateX(14px)}
.ls-pick{flex:1;min-width:0;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:transparent;border:none;color:inherit;cursor:pointer;padding:3px 2px;font-size:12px}
.ls-pick:hover{text-decoration:underline}
.ls-pick.miss{color:#ff7b6b}
.ls-num{width:58px;flex:none;background:var(--bg-color,#161616);color:inherit;border:1px solid var(--border-color,#4e4e4e);border-radius:5px;padding:2px 4px;font-size:12px;text-align:center}
.ls-detail{display:grid;grid-template-columns:70px 1fr;gap:4px 6px;padding:4px 8px 8px 8px;border-top:1px solid var(--border-color,#4e4e4e);align-items:center}
.ls-detail label{opacity:.7}
.ls-detail input[type=text]{width:100%;background:var(--bg-color,#161616);color:inherit;border:1px solid var(--border-color,#4e4e4e);border-radius:5px;padding:3px 6px;font-size:12px;user-select:text}
.ls-inline{display:flex;gap:4px;align-items:center}
.ls-inline input[type=text]{flex:1;min-width:0}
.ls-warn{grid-column:1/-1;color:#ff9b8d;font-size:11px}
.ls-empty{opacity:.5;text-align:center;padding:8px}
.ls-pop{position:fixed;z-index:10000;max-height:55vh;display:flex;flex-direction:column;background:#242424;border:1px solid #666;border-radius:8px;box-shadow:0 8px 28px #000a;color:#ddd;font-size:12px}
.ls-pop input{margin:6px;padding:5px 8px;background:#161616;color:#ddd;border:1px solid #555;border-radius:5px;font-size:12px}
.ls-plist{overflow:auto;padding-bottom:4px}
.ls-item{padding:5px 10px;cursor:pointer;white-space:nowrap;display:flex;justify-content:space-between;gap:10px;align-items:center}
.ls-item:hover{background:#3a3a3a}
.ls-item.sel{background:#2d4a78}
.ls-item.dim{opacity:.5;cursor:default}
.ls-modal-bg{position:fixed;inset:0;background:#000a;z-index:10001;display:flex;align-items:center;justify-content:center}
.ls-modal{width:480px;max-width:92vw;max-height:80vh;display:flex;flex-direction:column;background:#2a2a2a;color:#ddd;border:1px solid #555;border-radius:10px;padding:14px;gap:8px}
.ls-modal h3{margin:0 0 2px 0;font-size:16px}
.ls-modal input{padding:6px 8px;background:#161616;color:#ddd;border:1px solid #555;border-radius:6px}
.ls-modal .ls-plist{border:1px solid #444;border-radius:6px;min-height:120px}
`;
function injectCSS() {
  if (document.getElementById("ls-style")) return;
  document.head.append(h("style", { id: "ls-style" }, CSS));
}

/* ------------------------------------------------------------ popups */
let currentPop = null;
function closePopup() {
  if (currentPop) {
    currentPop.remove();
    currentPop = null;
  }
  document.removeEventListener("mousedown", onOutside, true);
}
function onOutside(ev) {
  if (currentPop && !currentPop.contains(ev.target)) closePopup();
}

function openPicker(anchor, current, onPick) {
  closePopup();
  const r = anchor.getBoundingClientRect();
  const input = h("input", { placeholder: "Search loras…  (Enter = first result)" });
  const list = h("div", { class: "ls-plist" });
  const pop = h(
    "div",
    { class: "ls-pop", style: `left:${Math.min(r.left, innerWidth - 360)}px;top:${Math.min(r.bottom + 2, innerHeight * 0.4)}px;min-width:${Math.max(r.width, 340)}px` },
    input,
    list
  );
  let shown = [];
  const fill = () => {
    const q = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = ["None", ...loraList].filter((n) => q.every((t) => n.toLowerCase().includes(t)));
    list.innerHTML = "";
    shown.forEach((n) =>
      list.append(
        h("div", { class: "ls-item" + (norm(n) === norm(current) ? " sel" : ""), onclick: () => { onPick(n); closePopup(); } }, n)
      )
    );
    if (!shown.length) list.append(h("div", { class: "ls-item dim" }, "No match"));
  };
  input.addEventListener("input", fill);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePopup();
    if (e.key === "Enter" && shown.length) {
      onPick(shown.find((n) => n !== "None") ?? shown[0]);
      closePopup();
    }
  });
  fill();
  refreshLoras().then(() => { if (currentPop === pop) fill(); }); // pick up newly added files
  document.body.append(pop);
  currentPop = pop;
  setTimeout(() => document.addEventListener("mousedown", onOutside, true), 0);
  input.focus();
}

async function templateDialog(getEntries, applyEntries) {
  let tpls = {};
  const load = async () => {
    try { tpls = await (await api.fetchApi("/lora_stack/templates")).json(); } catch { tpls = {}; }
  };
  await load();
  const search = h("input", { placeholder: "Search templates…" });
  const list = h("div", { class: "ls-plist" });
  const close = () => bg.remove();
  const bg = h("div", { class: "ls-modal-bg", onmousedown: (e) => e.target === bg && close() });

  const fill = () => {
    const q = search.value.toLowerCase();
    list.innerHTML = "";
    Object.entries(tpls)
      .filter(([n]) => n.toLowerCase().includes(q))
      .sort((a, b) => (b[1].modified || 0) - (a[1].modified || 0))
      .forEach(([name, t]) => {
        const n = t.loras?.length || 0;
        const linked = (t.loras || []).filter((l) => l.link).length;
        list.append(
          h("div", { class: "ls-item" },
            h("div", {}, h("div", { style: "font-weight:600" }, name),
              h("div", { style: "opacity:.6;font-size:11px" }, `${n} loras · ${linked} with links · ${new Date(t.modified || 0).toLocaleDateString()}`)),
            h("div", { style: "display:flex;gap:4px" },
              h("button", { class: "ls-btn", onclick: () => { applyEntries(t.loras, false); close(); } }, "Replace"),
              h("button", { class: "ls-btn", onclick: () => { applyEntries(t.loras, true); close(); } }, "Append"),
              h("button", { class: "ls-btn", style: "background:#a33", onclick: async () => {
                if (!confirm(`Delete template "${name}"?`)) return;
                await api.fetchApi("/lora_stack/templates/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
                await load(); fill();
              } }, "🗑"))
          )
        );
      });
    if (!list.children.length) list.append(h("div", { class: "ls-item dim" }, "No templates yet"));
  };
  search.addEventListener("input", fill);
  fill();
  bg.append(h("div", { class: "ls-modal" }, h("h3", {}, "Load template"), search, list,
    h("div", { style: "text-align:right" }, h("button", { class: "ls-btn", onclick: close }, "Close"))));
  document.body.append(bg);
  search.focus();
}

/* ------------------------------------------------------------ node UI */
function setupNode(node) {
  injectCSS();
  const dataW = node.widgets.find((w) => w.name === "lora_data");
  dataW.hidden = true;
  dataW.computeSize = () => [0, -4];
  dataW.draw = () => {};

  let entries = parse(dataW.value);
  if (!entries.length) entries.push(newEntry());
  let dragIdx = null;

  const root = h("div", { class: "ls-root" });
  const bar = h("div", { class: "ls-bar" });
  const list = h("div", { style: "display:flex;flex-direction:column;gap:4px" });
  const foot = h("div", { class: "ls-bar" });
  root.append(bar, list, foot);

  const widget = node.addDOMWidget("lora_ui", "lora_stack_ui", root, {
    serialize: false,
    hideOnZoom: false,
    getMinHeight: () => root.scrollHeight + 6,
  });
  widget.serialize = false;
  widget.computeSize = (w) => [w, Math.max(80, root.scrollHeight + 6)];

  const sync = () => {
    dataW.value = JSON.stringify(entries);
    try { app.graph?.change?.(); } catch {}
    node.setDirtyCanvas?.(true, true);
  };
  const resize = () =>
    requestAnimationFrame(() => {
      const sz = node.computeSize();
      node.setSize([Math.max(node.size[0], sz[0]), sz[1]]);
      node.setDirtyCanvas?.(true, true);
    });

  const download = async (e, btn) => {
    if (!e.link?.trim()) return notify("Paste a link first.", "warn");
    btn && (btn.disabled = true, btn.textContent = "Downloading…");
    try {
      const r = await api.fetchApi("/lora_stack/download", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: e.link, name: e.lora }),
      });
      const j = await r.json();
      if (!r.ok) notify(j.error || "Download failed", "error");
      else notify(`${e.lora} ${j.status === "exists" ? "already exists" : "downloaded"}.`, "success");
    } catch (err) {
      notify(String(err), "error");
    }
    await refreshLoras();
    render(true);
  };

  function rowEl(e, i) {
    const missing = isMissing(e);
    const card = h("div", { class: "ls-card" + (missing ? " missing" : "") + (e.on ? "" : " off") });

    const handle = h("span", { class: "ls-handle", draggable: "true", title: "Drag to reorder" }, "⠿");
    handle.addEventListener("dragstart", (ev) => { dragIdx = i; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", "ls"); });
    handle.addEventListener("dragend", () => { dragIdx = null; list.querySelectorAll(".dragover").forEach((c) => c.classList.remove("dragover")); });
    card.addEventListener("dragover", (ev) => { if (dragIdx !== null) { ev.preventDefault(); card.classList.add("dragover"); } });
    card.addEventListener("dragleave", () => card.classList.remove("dragover"));
    card.addEventListener("drop", (ev) => {
      ev.preventDefault();
      if (dragIdx === null || dragIdx === i) return;
      const [m] = entries.splice(dragIdx, 1);
      entries.splice(i, 0, m);
      dragIdx = null; sync(); render();
    });

    const sw = h("label", { class: "ls-sw", title: "Enable / disable" },
      h("input", { type: "checkbox", checked: e.on, onchange: (ev) => { e.on = ev.target.checked; sync(); render(); } }), h("span"));

    const pick = h("button", { class: "ls-pick" + (missing ? " miss" : ""), title: (e.lora || "None") + (missing ? "\n(file not found in your loras folder)" : "") }, (missing ? "⚠ " : "") + (e.lora || "None"));
    pick.addEventListener("click", () => openPicker(pick, e.lora, (n) => { e.lora = n; sync(); render(); }));

    const num = (val, cb) => {
      const inp = h("input", { class: "ls-num", type: "number", step: "0.05", value: val });
      inp.addEventListener("change", () => { const v = parseFloat(inp.value); cb(isNaN(v) ? 0 : v); sync(); });
      inp.addEventListener("keydown", (ev) => ev.stopPropagation());
      return inp;
    };

    const linkBtn = h("button", { class: "ls-btn icon" + (e.link ? " on" : ""), title: e.link ? "Link set - click to open details" : "Add a download link" }, "🔗");
    linkBtn.addEventListener("click", () => { e.open = !e.open; sync(); render(true); });
    const exp = h("button", { class: "ls-btn icon", title: "Details" }, e.open ? "▴" : "▾");
    exp.addEventListener("click", () => { e.open = !e.open; sync(); render(true); });
    const rm = h("button", { class: "ls-btn icon", title: "Remove" }, "✕");
    rm.addEventListener("click", () => { entries.splice(i, 1); sync(); render(true); });

    card.append(h("div", { class: "ls-row" }, handle, sw, pick, num(e.strength, (v) => (e.strength = v)), linkBtn, exp, rm));

    if (e.open) {
      const text = (key, ph) => {
        const inp = h("input", { type: "text", value: e[key] || "", placeholder: ph });
        inp.addEventListener("input", () => { e[key] = inp.value; sync(); });
        inp.addEventListener("change", () => render());
        inp.addEventListener("keydown", (ev) => ev.stopPropagation());
        return inp;
      };
      const sep = h("input", { type: "checkbox", checked: e.separate_clip });
      sep.addEventListener("change", () => { e.separate_clip = sep.checked; sync(); render(true); });
      const clipRow = h("div", { class: "ls-inline" }, sep, h("span", {}, "separate CLIP strength"),
        e.separate_clip ? num(e.clip_strength ?? 1, (v) => (e.clip_strength = v)) : null);

      const linkInp = text("link", "https://civitai.com/models/…?modelVersionId=…  or  huggingface link");
      let dlBtn = null;
      if (missing) {
        dlBtn = h("button", { class: "ls-btn warn", title: "Download this LoRA into your loras folder" }, "⬇ Download");
        dlBtn.addEventListener("click", () => download(e, dlBtn));
      }
      card.append(
        h("div", { class: "ls-detail" },
          h("label", {}, "Trigger"), text("trigger", "trigger words (comma separated)"),
          h("label", {}, "Link"),
          h("div", { class: "ls-inline" }, linkInp,
            h("button", { class: "ls-btn", title: "Open link in browser", onclick: () => openLink(e.link) }, "Open"), dlBtn),
          h("label", {}, "CLIP"), clipRow,
          missing ? h("div", { class: "ls-warn" }, e.link ? "This LoRA isn't installed. Press Download to fetch it from the link." : "This LoRA isn't installed and has no link. Paste a link above so it can be downloaded.") : null
        )
      );
    }
    return card;
  }

  function render(doResize = false) {
    list.innerHTML = "";
    entries.forEach((e, i) => list.append(rowEl(e, i)));
    if (!entries.length) list.append(h("div", { class: "ls-empty" }, "No LoRAs — press “+ Add Lora”"));

    // header
    bar.innerHTML = "";
    const allOn = entries.length && entries.every((e) => e.on);
    bar.append(
      h("button", { class: "ls-btn", onclick: () => { entries.forEach((e) => (e.on = !allOn)); sync(); render(); } }, allOn ? "Disable all" : "Enable all"),
      h("button", { class: "ls-btn", title: "Open every details panel", onclick: () => { const o = !entries.every((e) => e.open); entries.forEach((e) => (e.open = o)); sync(); render(true); } }, "Details"),
      h("button", { class: "ls-btn", title: "Reload the lora list from disk", onclick: async () => { await refreshLoras(); render(); notify("LoRA list refreshed"); } }, "⟳")
    );

    // footer
    foot.innerHTML = "";
    const missingWithLink = entries.filter((e) => e.on && isMissing(e) && e.link?.trim());
    const missingNoLink = entries.filter((e) => e.on && isMissing(e) && !e.link?.trim());
    foot.append(h("button", { class: "ls-btn grow", onclick: () => { entries.push(newEntry({ open: false })); sync(); render(true); } }, "＋ Add Lora"));
    if (missingWithLink.length) {
      const b = h("button", { class: "ls-btn warn grow" }, `⬇ Download ${missingWithLink.length} missing`);
      b.addEventListener("click", async () => {
        b.disabled = true;
        for (const e of missingWithLink) await download(e, null);
      });
      foot.append(b);
    }
    foot.append(
      h("button", { class: "ls-btn grow", onclick: async () => {
        const name = prompt("Template name:");
        if (!name?.trim()) return;
        await api.fetchApi("/lora_stack/templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), loras: entries.map(({ open, ...r }) => r) }) });
        notify(`Saved template "${name.trim()}"`, "success");
      } }, "💾 Save"),
      h("button", { class: "ls-btn grow", onclick: () => templateDialog(() => entries, (l, append) => {
        const incoming = (l || []).map((e) => newEntry({ ...e, open: false }));
        entries = append ? entries.concat(incoming) : incoming;
        sync(); render(true);
      }) }, "📂 Load"),
    );
    if (missingNoLink.length)
      foot.append(h("div", { class: "ls-warn", style: "width:100%" }, `${missingNoLink.length} missing LoRA(s) without a link — open 🔗 to add one.`));

    if (doResize) resize();
  }

  // restore when a saved workflow is loaded
  const origConfigure = node.onConfigure;
  node.onConfigure = function () {
    const r = origConfigure?.apply(this, arguments);
    entries = parse(dataW.value);
    refreshLoras().then(() => render(true));
    return r;
  };

  const onFocus = () => refreshLoras().then(() => render());
  window.addEventListener("focus", onFocus);
  const origRemoved = node.onRemoved;
  node.onRemoved = function () { window.removeEventListener("focus", onFocus); return origRemoved?.apply(this, arguments); };

  node.size[0] = Math.max(node.size[0] || 0, 480);
  sync();
  refreshLoras().then(() => render(true));
  render(true);
}

app.registerExtension({
  name: "LoraStackPro.UI",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;
    const orig = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const r = orig?.apply(this, arguments);
      setupNode(this);
      return r;
    };
  },
});
