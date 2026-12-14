import { DEFAULT_DATA, runAgent } from "./team.js";
import { chromeModel, chromeStatus, createClaudeModel, createDemoModel, downloadChromeModel } from "./models.js";

const KEY = "trillions-agent-desk-v1";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clone = (o) => JSON.parse(JSON.stringify(o));
const money = (n) => `$${Number(n).toLocaleString()}`;

// ---------- state (kept in this browser) ----------
let state = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.data && Array.isArray(s.inbox)) {
      // Runs can't survive a page reload; mark them so they can be re-run.
      for (const m of s.inbox) if (m.status === "working" || m.status === "waiting") m.status = "interrupted";
      return s;
    }
  } catch {}
  return { data: clone(DEFAULT_DATA), inbox: [], selected: null };
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

// ---------- model ----------
const demo = createDemoModel();
const getKey = () => localStorage.getItem(KEY + ":anthropicKey") ?? "";
const claude = createClaudeModel(getKey);
let chromeState = "unsupported";
const MODELS = { claude, chrome: chromeModel, demo };
const model = () => MODELS[$("modelSelect").value] ?? demo;
const MODEL_NAMES = { claude: "Claude", chrome: "Chrome AI", demo: "demo" };

async function refreshModelStatus() {
  chromeState = await chromeStatus();
  const hasKey = Boolean(getKey());
  const sel = $("modelSelect"), pill = $("modelStatus"), banner = $("banner");
  sel.querySelector('[value="claude"]').disabled = !hasKey;
  sel.querySelector('[value="chrome"]').disabled = chromeState !== "available";
  $("downloadBtn").hidden = hasKey || !(chromeState === "downloadable" || chromeState === "downloading");
  $("keyBtn").textContent = hasKey ? "Claude connected" : "Connect Claude";

  // Pick: the saved choice if usable, else Claude, else Chrome AI, else demo.
  const saved = localStorage.getItem(KEY + ":model");
  const usable = (v) => v && !sel.querySelector(`[value="${v}"]`)?.disabled;
  sel.value = usable(saved) ? saved : hasKey ? "claude" : chromeState === "available" ? "chrome" : "demo";

  const v = sel.value;
  pill.className = v === "demo" ? "pill warn" : "pill ok";
  pill.textContent = v === "claude" ? "Claude online" : v === "chrome" ? "Chrome AI · on this device" : "Demo mode";
  if (v === "demo") {
    banner.innerHTML = `<b>Demo mode.</b> The three sample messages run with scripted AI replies; the tools, approvals and data are real. To handle any message on any device, click <b>Connect Claude</b> and paste an Anthropic API key.`;
    banner.classList.add("show");
  } else {
    banner.classList.remove("show");
  }
}

$("modelSelect").addEventListener("change", (e) => { localStorage.setItem(KEY + ":model", e.target.value); refreshModelStatus(); });

// Claude key
$("keyBtn").addEventListener("click", () => { $("keyInput").value = getKey(); $("keyErr").textContent = ""; $("keyDlg").showModal(); });
$("keyClose").addEventListener("click", () => $("keyDlg").close());
$("keyRemove").addEventListener("click", () => {
  localStorage.removeItem(KEY + ":anthropicKey");
  if (localStorage.getItem(KEY + ":model") === "claude") localStorage.removeItem(KEY + ":model");
  $("keyDlg").close(); refreshModelStatus();
});
$("keySave").addEventListener("click", async () => {
  const key = $("keyInput").value.trim();
  if (!key) return;
  const btn = $("keySave"); btn.disabled = true; $("keyErr").textContent = "Testing…";
  try {
    const { default: Anthropic } = await import("https://esm.sh/@anthropic-ai/sdk@1.20.0");
    await new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }).models.retrieve("claude-opus-5-5");
    localStorage.setItem(KEY + ":anthropicKey", key);
    localStorage.setItem(KEY + ":model", "claude");
    $("keyErr").textContent = "";
    $("keyDlg").close(); refreshModelStatus();
  } catch (err) {
    $("keyErr").textContent = `That key didn't work: ${err?.message ?? err}`;
  }
  btn.disabled = false;
});
$("downloadBtn").addEventListener("click", async () => {
  const btn = $("downloadBtn");
  btn.disabled = true;
  try {
    await downloadChromeModel((p) => { btn.textContent = `Downloading ${Math.round(p * 100)}%`; });
    localStorage.setItem(KEY + ":model", "chrome");
  } catch (err) {
    alert(`Chrome AI could not start: ${err.message}`);
  }
  btn.disabled = false;
  btn.textContent = "Turn on Chrome AI";
  refreshModelStatus();
});

// ---------- approvals ----------
const pending = new Map(); // id -> { req, resolve, msgId }
let approvalSeq = 0;

function approve(msgId) {
  return (req) => new Promise((resolve) => {
    const id = ++approvalSeq;
    pending.set(id, { req, resolve, msgId });
    setStatus(msgId, "waiting");
    render();
    notify(`Approval needed: ${req.tool.replace("_", " ")}`);
  });
}

function decide(id, approved) {
  const p = pending.get(id);
  if (!p) return;
  if (approved && p.req.tool === "send_email") {
    // The person may have edited the email before approving it.
    p.req.args.subject = document.querySelector(`[data-subj="${id}"]`)?.value ?? p.req.args.subject;
    p.req.args.body = document.querySelector(`[data-body="${id}"]`)?.value ?? p.req.args.body;
  }
  pending.delete(id);
  setStatus(p.msgId, "working");
  p.resolve(approved ? { approved: true, by: "you" } : { approved: false, by: "you", reason: "Declined by the business owner." });
  render();
}

function notify(text) {
  if (document.hidden && "Notification" in self && Notification.permission === "granted") new Notification("Agent Desk", { body: text });
}

// ---------- running ----------
let queue = Promise.resolve();
let running = 0;

function setStatus(msgId, status) {
  const m = state.inbox.find((x) => x.id === msgId);
  if (m) { m.status = status; save(); }
}

function submit(from, text) {
  const msg = { id: crypto.randomUUID(), from: from.trim(), text: text.trim(), at: new Date().toISOString(), status: "queued", trace: [] };
  state.inbox.unshift(msg);
  state.selected = msg.id;
  save();
  enqueue(msg);
  if ("Notification" in self && Notification.permission === "default") Notification.requestPermission().catch(() => {});
}

function enqueue(msg) {
  running++;
  render();
  queue = queue.then(() => process(msg)).finally(() => { running--; render(); });
}

async function process(msg) {
  msg.trace = [];
  msg.status = "working";
  msg.model = model().id;
  save(); render();
  const ctx = {
    model: model(),
    log: (e) => { msg.trace.push({ ...e, at: Date.now() }); save(); render(); },
    approve: approve(msg.id),
    save,
  };
  try {
    msg.answer = await runAgent("frontdesk", `New email from ${msg.from}: '${msg.text}'`, state.data, ctx);
    msg.status = "done";
  } catch (err) {
    msg.trace.push({ type: "error", text: String(err?.message ?? err) });
    msg.status = "error";
  }
  save(); render();
}

// ---------- rendering ----------
const STATUS = { queued: "queued", working: "working…", waiting: "needs approval", done: "done", error: "failed", interrupted: "interrupted" };
const STATUS_CLASS = { done: "ok", waiting: "warn", error: "warn", interrupted: "warn" };

function short(v, n = 160) {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > n ? s.slice(0, n) + "…" : s;
}

function eventLine(e) {
  const pad = "  ".repeat(e.depth ?? 0);
  const who = `<span class="who">${esc(e.agent ?? "")}</span>`;
  switch (e.type) {
    case "start": return `<div class="ev">${pad}▶ ${who} got: ${esc(short(e.text, 220))}</div>`;
    case "tool": return `<div class="ev">${pad}  ${who} · ${esc(e.tool)}(${esc(short(e.args, 120))})</div>`;
    case "result": return e.tool.startsWith("ask_") ? "" : `<div class="ev result">${pad}    → ${esc(short(e.result))}</div>`;
    case "approval": return `<div class="ev approval">${pad}  ⏸ ${esc(e.tool)} waits for you: ${esc(e.reason)}</div>`;
    case "decision": return `<div class="ev decision ${e.approved ? "yes" : "no"}">${pad}  ${e.approved ? "✔ approved" : "✘ declined"} by ${esc(e.by)}</div>`;
    case "finish": return `<div class="ev finish">${pad}■ ${who}: ${esc(e.text)}</div>`;
    case "error": return `<div class="ev error">✘ ${esc(e.text)}</div>`;
    default: return "";
  }
}

function render() {
  const d = state.data;
  $("clientName").textContent = d.client?.name ?? "";

  // inbox
  $("inbox").innerHTML = state.inbox.length
    ? state.inbox.map((m) => `
      <div class="msg ${m.id === state.selected ? "sel" : ""}" data-id="${m.id}">
        <div class="from"><span>${esc(m.from)}</span><span class="pill ${STATUS_CLASS[m.status] ?? ""}">${STATUS[m.status] ?? m.status}</span></div>
        <div class="text">${esc(m.text)}</div>
      </div>`).join("")
    : `<p class="empty">No messages yet.</p>`;
  $("queueNote").textContent = running > 1 ? `${running - 1} more in line` : "";

  // trace
  const sel = state.inbox.find((m) => m.id === state.selected);
  $("traceTitle").textContent = sel ? `· ${sel.from}${sel.model ? ` · ${MODEL_NAMES[sel.model] ?? sel.model}` : ""}` : "";
  $("trace").innerHTML = sel
    ? (sel.trace.map(eventLine).join("") || `<p class="empty">Waiting to start…</p>`) +
      (sel.status === "interrupted" || sel.status === "error" ? `<p><button data-rerun="${sel.id}">Run again</button></p>` : "")
    : `<p class="empty">Hand a customer message to the agents, or pick one from the inbox.</p>`;

  // approvals
  $("apprCount").hidden = pending.size === 0;
  $("apprCount").textContent = pending.size;
  $("approvals").innerHTML = pending.size
    ? [...pending].map(([id, { req }]) => {
        const a = req.args;
        const body = req.tool === "send_email"
          ? `<div class="stack"><div class="muted">To ${esc(a.to)}</div><input data-subj="${id}" value="${esc(a.subject)}" style="width:100%"><textarea data-body="${id}" rows="7">${esc(a.body)}</textarea></div>`
          : req.tool === "create_quote"
            ? `<table>${a.lines.map((l) => `<tr><td>${esc(l.item)}</td><td>${money(l.price)}</td></tr>`).join("")}<tr><td><b>Total for ${esc(a.customer_email)}</b></td><td><b>${money(a.total)}</b></td></tr></table>`
            : `<pre>${esc(JSON.stringify(a, null, 2))}</pre>`;
        return `<div class="appr">
          <div class="why">${esc(req.tool === "send_email" ? "Email to a customer" : req.tool === "create_quote" ? "Quote over the limit" : req.tool)}</div>
          <div class="muted" style="margin-bottom:6px">${esc(req.reason)} Asked by ${esc(req.agent)}.</div>
          ${body}
          <div class="row" style="margin-top:8px"><button class="ok" data-approve="${id}">Approve</button><button class="bad" data-decline="${id}">Decline</button></div>
        </div>`;
      }).join("")
    : `<p class="empty">Nothing waiting. Emails and big quotes stop here before anything happens.</p>`;

  // outbox
  $("outbox").innerHTML = d.outbox.length
    ? d.outbox.slice().reverse().map((m) => `
      <div class="mail">
        <div class="sub">${esc(m.subject)}</div>
        <div class="muted">To ${esc(m.to)}</div>
        <pre>${esc(m.body)}</pre>
        <a href="mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}">Send from my email app</a>
      </div>`).join("")
    : `<p class="empty">Approved emails appear here, ready to send from your email app.</p>`;

  // calendar
  $("calendar").innerHTML = `<table>${d.slots.map((s) => `<tr><td><b>${esc(s.start)}</b> · ${esc(s.tech)}${s.bookedFor ? `<div class="muted">${s.urgent ? "URGENT · " : ""}${esc(s.job ?? "")}</div>` : ""}</td><td>${s.bookedFor ? esc(s.bookedFor) : `<span class="muted">open</span>`}</td></tr>`).join("")}</table>`;

  // quotes
  $("quotes").innerHTML = d.quotes.length
    ? `<table>${d.quotes.map((q) => `<tr><td><b>${esc(q.id)}</b> · ${esc(q.customer_email)}<div class="muted">${q.lines.map((l) => esc(l.item)).join(", ")}</div></td><td>${money(q.total)}</td></tr>`).join("")}</table>`
    : `<p class="empty">No quotes yet.</p>`;
}

// ---------- events ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-id],[data-approve],[data-decline],[data-rerun],.samples button");
  if (!t) return;
  if (t.dataset.approve) decide(Number(t.dataset.approve), true);
  else if (t.dataset.decline) decide(Number(t.dataset.decline), false);
  else if (t.dataset.rerun) { const m = state.inbox.find((x) => x.id === t.dataset.rerun); if (m) enqueue(m); }
  else if (t.dataset.id) { state.selected = t.dataset.id; save(); render(); }
  else if (t.dataset.text) { $("from").value = t.dataset.from; $("text").value = t.dataset.text; }
});

$("sendBtn").addEventListener("click", () => {
  const from = $("from").value, text = $("text").value;
  if (!/\S+@\S+/.test(from) || !text.trim()) { $("text").focus(); return; }
  submit(from, text);
  $("text").value = "";
});

// company data editor
const dlg = $("settings");
const dataView = () => { const { quotes, outbox, ...rest } = state.data; return rest; };
$("settingsBtn").addEventListener("click", () => {
  $("dataJson").value = JSON.stringify(dataView(), null, 2);
  $("dataErr").textContent = "";
  dlg.showModal();
});
$("closeSettings").addEventListener("click", () => dlg.close());
$("saveData").addEventListener("click", () => {
  try {
    const next = JSON.parse($("dataJson").value);
    for (const k of ["client", "customers", "slots", "prices", "kb"]) if (!next[k]) throw new Error(`Missing "${k}".`);
    state.data = { ...state.data, ...next };
    save(); render(); dlg.close();
  } catch (err) {
    $("dataErr").textContent = `Not saved: ${err.message}`;
  }
});
$("resetData").addEventListener("click", () => {
  if (!confirm("Replace all company data, the inbox, quotes and outbox with the sample company?")) return;
  state = { data: clone(DEFAULT_DATA), inbox: [], selected: null };
  save(); render(); dlg.close();
});
$("exportData").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
  a.download = `agent-desk-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async (e) => {
  try {
    const s = JSON.parse(await e.target.files[0].text());
    if (!s.data || !Array.isArray(s.inbox)) throw new Error("This is not an Agent Desk backup.");
    state = s; save(); render(); dlg.close();
  } catch (err) {
    $("dataErr").textContent = `Not loaded: ${err.message}`;
  }
});

render();
refreshModelStatus();
