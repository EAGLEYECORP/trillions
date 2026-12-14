import { defaultData, formatMoney, runAgent } from "./team.js";
import { checkCode, chromeStatus, createChromeModel, createDemoModel, createServerModel, downloadChromeModel } from "./models.js";
import { LANG, setLang, t } from "./i18n.js";

const KEY = `trillions-agent-desk-v2-${LANG}`; // one workspace per language
const SERVER = localStorage.getItem("trillions-server") || "https://trillions-agents.netlify.app";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clone = (o) => JSON.parse(JSON.stringify(o));
const money = (n) => formatMoney(n, state.data.client);
const agentName = (id) => t(`agent_${id}`);

const SAMPLES = {
  en: [
    ["No heat", "dana@example.com", "Our furnace died last night and it's 28 degrees out. Kids are freezing. Help!"],
    ["Heat pump price", "sam@example.com", "How much to replace our old AC with a heat pump?"],
    ["Filter question", "dana@example.com", "How often should I change my furnace filter?"],
  ],
  fr: [
    ["Clim en panne", "salma@example.com", "Notre clim est tombée en panne cette nuit, il fait 41 degrés et mon père de 80 ans a du mal à respirer. Aidez-nous !"],
    ["Prix pompe à chaleur", "karim@example.com", "Combien pour remplacer notre vieux climatiseur par une pompe à chaleur réversible ?"],
    ["Question filtres", "salma@example.com", "Tous les combien faut-il nettoyer les filtres de la clim ?"],
  ],
}[LANG];

// ---------- static text ----------
document.documentElement.lang = LANG;
document.title = t("pageTitle");
for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll("[data-i18n-ph]")) el.placeholder = t(el.dataset.i18nPh);
$("langBtn").textContent = t("otherLang");
$("langBtn").addEventListener("click", () => setLang(t("otherLangCode")));
$("samples").innerHTML = SAMPLES.map(([label, from, text], i) => `<button data-sample="${i}">${esc(label)}</button>`).join("");
$("from").value = SAMPLES[0][1];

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
  return { data: defaultData(LANG), inbox: [], selected: null };
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

// ---------- models ----------
const account = {
  get code() { return localStorage.getItem("trillions-code") ?? ""; },
  get client() { return localStorage.getItem("trillions-client") ?? ""; },
};
const MODELS = {
  claude: createServerModel(() => SERVER, () => account.code),
  chrome: createChromeModel(LANG),
  demo: createDemoModel(LANG),
};
const model = () => MODELS[$("modelSelect").value] ?? MODELS.demo;
let chromeState = "unsupported";

async function refreshModelStatus() {
  chromeState = await chromeStatus(LANG);
  const signedIn = Boolean(account.code);
  const sel = $("modelSelect"), pill = $("modelStatus"), banner = $("banner");
  sel.querySelector('[value="claude"]').disabled = !signedIn;
  sel.querySelector('[value="chrome"]').disabled = chromeState !== "available";
  $("downloadBtn").hidden = signedIn || !(chromeState === "downloadable" || chromeState === "downloading");
  $("signInBtn").textContent = signedIn ? t("signedIn", { client: account.client }) : t("signIn");

  // The saved choice if usable, else Claude, else Chrome AI, else demo.
  const saved = localStorage.getItem("trillions-model");
  const usable = (v) => v && !sel.querySelector(`[value="${v}"]`)?.disabled;
  sel.value = usable(saved) ? saved : signedIn ? "claude" : chromeState === "available" ? "chrome" : "demo";

  const v = sel.value;
  pill.className = v === "demo" ? "pill warn" : "pill ok";
  pill.textContent = t(`pill_${v}`, { client: account.client });
  banner.innerHTML = v === "demo" ? t("bannerDemo") : "";
  banner.classList.toggle("show", v === "demo");
}

$("modelSelect").addEventListener("change", (e) => { localStorage.setItem("trillions-model", e.target.value); refreshModelStatus(); });

$("downloadBtn").addEventListener("click", async () => {
  const btn = $("downloadBtn");
  btn.disabled = true;
  try {
    await downloadChromeModel(LANG, (p) => { btn.textContent = t("downloading", { pct: Math.round(p * 100) }); });
    localStorage.setItem("trillions-model", "chrome");
  } catch (err) {
    alert(t("chromeFailed", { error: err.message }));
  }
  btn.disabled = false;
  btn.textContent = t("turnOnChrome");
  refreshModelStatus();
});

// ---------- sign in ----------
$("signInBtn").addEventListener("click", async () => {
  $("codeInput").value = account.code;
  $("codeErr").textContent = "";
  $("usageNote").textContent = "";
  $("signOut").hidden = !account.code;
  $("signInDlg").showModal();
  if (account.code) {
    try {
      const u = await checkCode(SERVER, account.code);
      $("usageNote").textContent = t("usage", { used: u.usedToday, daily: u.daily });
    } catch {}
  }
});
$("codeClose").addEventListener("click", () => $("signInDlg").close());
$("signOut").addEventListener("click", () => {
  localStorage.removeItem("trillions-code");
  localStorage.removeItem("trillions-client");
  if (localStorage.getItem("trillions-model") === "claude") localStorage.removeItem("trillions-model");
  $("signInDlg").close();
  refreshModelStatus();
});
$("codeSave").addEventListener("click", async () => {
  const code = $("codeInput").value.trim();
  if (!code) return;
  const btn = $("codeSave");
  btn.disabled = true;
  $("codeErr").textContent = t("checking");
  try {
    const u = await checkCode(SERVER, code);
    localStorage.setItem("trillions-code", code);
    localStorage.setItem("trillions-client", u.client);
    localStorage.setItem("trillions-model", "claude");
    $("codeErr").textContent = "";
    $("signInDlg").close();
    refreshModelStatus();
  } catch (err) {
    $("codeErr").textContent = t("badCode", { error: err?.status === 401 ? t("unknownCode") : err?.message ?? err });
  }
  btn.disabled = false;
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
    notify(t("approvalNeeded", { what: t(`kind_${req.tool}`) }));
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
  p.resolve(approved ? { approved: true, by: t("you") } : { approved: false, by: t("you"), reason: t("declinedReason") });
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
    lang: LANG,
    log: (e) => { msg.trace.push({ ...e, at: Date.now() }); save(); render(); },
    approve: approve(msg.id),
    save,
  };
  const task = LANG === "fr" ? `Nouveau message de ${msg.from} : « ${msg.text} »` : `New email from ${msg.from}: '${msg.text}'`;
  try {
    msg.answer = await runAgent("frontdesk", task, state.data, ctx);
    msg.status = "done";
  } catch (err) {
    msg.trace.push({ type: "error", text: String(err?.message ?? err) });
    msg.status = "error";
  }
  save(); render();
}

// ---------- rendering ----------
const STATUS_CLASS = { done: "ok", waiting: "warn", error: "warn", interrupted: "warn" };

function short(v, n = 160) {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > n ? s.slice(0, n) + "…" : s;
}

function eventLine(e) {
  const pad = "  ".repeat(e.depth ?? 0);
  const who = `<span class="who">${esc(e.agent ? agentName(e.agent) : "")}</span>`;
  switch (e.type) {
    case "start": return `<div class="ev">${pad}▶ ${who} ${t("ev_got")} ${esc(short(e.text, 220))}</div>`;
    case "tool": return `<div class="ev">${pad}  ${who} · ${esc(e.tool)}(${esc(short(e.args, 120))})</div>`;
    case "result": return e.tool.startsWith("ask_") ? "" : `<div class="ev result">${pad}    → ${esc(short(e.result))}</div>`;
    case "approval": return `<div class="ev approval">${pad}  ⏸ ${esc(e.tool)} ${t("ev_waits")} ${esc(e.reason)}</div>`;
    case "decision": return `<div class="ev decision ${e.approved ? "yes" : "no"}">${pad}  ${esc(t(e.approved ? "ev_approved" : "ev_declined", { by: e.by }))}</div>`;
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
        <div class="from"><span>${esc(m.from)}</span><span class="pill ${STATUS_CLASS[m.status] ?? ""}">${esc(t(`status_${m.status}`))}</span></div>
        <div class="text">${esc(m.text)}</div>
      </div>`).join("")
    : `<p class="empty">${esc(t("inboxEmpty"))}</p>`;
  $("queueNote").textContent = running > 1 ? t("inLine", { n: running - 1 }) : "";

  // trace
  const sel = state.inbox.find((m) => m.id === state.selected);
  $("traceTitle").textContent = sel ? `· ${sel.from}${sel.model ? ` · ${t(`modelName_${sel.model}`)}` : ""}` : "";
  $("trace").innerHTML = sel
    ? (sel.trace.map(eventLine).join("") || `<p class="empty">${esc(t("traceWaiting"))}</p>`) +
      (sel.status === "interrupted" || sel.status === "error" ? `<p><button data-rerun="${sel.id}">${esc(t("runAgain"))}</button></p>` : "")
    : `<p class="empty">${esc(t("traceEmpty"))}</p>`;

  // approvals
  $("apprCount").hidden = pending.size === 0;
  $("apprCount").textContent = pending.size;
  $("approvals").innerHTML = pending.size
    ? [...pending].map(([id, { req }]) => {
        const a = req.args;
        const body = req.tool === "send_email"
          ? `<div class="stack"><div class="muted">${esc(t("to", { to: a.to }))}</div><input data-subj="${id}" value="${esc(a.subject)}" style="width:100%"><textarea data-body="${id}" rows="7">${esc(a.body)}</textarea></div>`
          : req.tool === "create_quote"
            ? `<table>${a.lines.map((l) => `<tr><td>${esc(l.item)}</td><td>${esc(money(l.price))}</td></tr>`).join("")}<tr><td><b>${esc(t("totalFor", { email: a.customer_email }))}</b></td><td><b>${esc(money(a.total))}</b></td></tr></table>`
            : `<pre>${esc(JSON.stringify(a, null, 2))}</pre>`;
        return `<div class="appr">
          <div class="why">${esc(t(`kind_${req.tool}`))}</div>
          <div class="muted" style="margin-bottom:6px">${esc(req.reason)} ${esc(t("askedBy", { agent: agentName(req.agent) }))}</div>
          ${body}
          <div class="row" style="margin-top:8px"><button class="ok" data-approve="${id}">${esc(t("approve"))}</button><button class="bad" data-decline="${id}">${esc(t("decline"))}</button></div>
        </div>`;
      }).join("")
    : `<p class="empty">${esc(t("approvalsEmpty"))}</p>`;

  // outbox
  $("outbox").innerHTML = d.outbox.length
    ? d.outbox.slice().reverse().map((m) => `
      <div class="mail">
        <div class="sub">${esc(m.subject)}</div>
        <div class="muted">${esc(t("to", { to: m.to }))}</div>
        <pre>${esc(m.body)}</pre>
        <a href="mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}">${esc(t("sendFromApp"))}</a>
      </div>`).join("")
    : `<p class="empty">${esc(t("outboxEmpty"))}</p>`;

  // calendar
  $("calendar").innerHTML = `<table>${d.slots.map((s) => `<tr><td><b>${esc(s.start)}</b> · ${esc(s.tech)}${s.bookedFor ? `<div class="muted">${s.urgent ? `${esc(t("urgent"))} · ` : ""}${esc(s.job ?? "")}</div>` : ""}</td><td>${s.bookedFor ? esc(s.bookedFor) : `<span class="muted">${esc(t("open"))}</span>`}</td></tr>`).join("")}</table>`;

  // quotes
  $("quotes").innerHTML = d.quotes.length
    ? `<table>${d.quotes.map((q) => `<tr><td><b>${esc(q.id)}</b> · ${esc(q.customer_email)}<div class="muted">${q.lines.map((l) => esc(l.item)).join(", ")}</div></td><td>${esc(money(q.total))}</td></tr>`).join("")}</table>`
    : `<p class="empty">${esc(t("quotesEmpty"))}</p>`;
}

// ---------- events ----------
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-id],[data-approve],[data-decline],[data-rerun],[data-sample]");
  if (!el) return;
  if (el.dataset.approve) decide(Number(el.dataset.approve), true);
  else if (el.dataset.decline) decide(Number(el.dataset.decline), false);
  else if (el.dataset.rerun) { const m = state.inbox.find((x) => x.id === el.dataset.rerun); if (m) enqueue(m); }
  else if (el.dataset.id) { state.selected = el.dataset.id; save(); render(); }
  else if (el.dataset.sample) { const [, from, text] = SAMPLES[Number(el.dataset.sample)]; $("from").value = from; $("text").value = text; }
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
    for (const k of ["client", "customers", "slots", "prices", "kb"]) if (!next[k]) throw new Error(t("missingField", { field: k }));
    state.data = { ...state.data, ...next };
    save(); render(); dlg.close();
  } catch (err) {
    $("dataErr").textContent = t("notSaved", { error: err.message });
  }
});
$("resetData").addEventListener("click", () => {
  if (!confirm(t("resetConfirm"))) return;
  state = { data: defaultData(LANG), inbox: [], selected: null };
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
    if (!s.data || !Array.isArray(s.inbox)) throw new Error(t("notBackup"));
    state = s; save(); render(); dlg.close();
  } catch (err) {
    $("dataErr").textContent = t("notLoaded", { error: err.message });
  }
});

render();
refreshModelStatus();
