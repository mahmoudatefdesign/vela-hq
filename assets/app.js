/* Vela — single-screen dashboard */
(function () {
  "use strict";

  /* ---------- service worker: registered before anything else ---------- */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  var PAYLOAD = self.VELA_PAYLOAD || null;
  var DATA = null;
  var state = { view: "overview", filter: "all", projectFilter: "all", projMode: "cards", done: new Set() };

  try {
    var raw = localStorage.getItem("vela.done.v1");
    if (raw) JSON.parse(raw).forEach(function (id) { state.done.add(id); });
  } catch (e) {}

  function saveDone() {
    try { localStorage.setItem("vela.done.v1", JSON.stringify(Array.from(state.done))); } catch (e) {}
  }

  /* ---------- write path: queue + sync ---------- */
  var ACT_KEY = "vela.actions.v1";
  var actions = [];
  var remote = {};
  var remoteClosed = {};
  try { actions = JSON.parse(localStorage.getItem(ACT_KEY) || "[]") || []; } catch (e) { actions = []; }
  function saveActions() { try { localStorage.setItem(ACT_KEY, JSON.stringify(actions)); } catch (e) {} }
  function syncCfg() { return (DATA && DATA.sync) || null; }
  function uid() {
    var a = new Uint8Array(9); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  function stateOf(a) {
    var r = remote[a.id];
    if (r && r.status === "applied") return "applied";
    if (r && r.status === "failed") return "failed";
    return a.sent ? "sent" : "queued";
  }
  function closeActionFor(taskId) {
    var found = null;
    actions.forEach(function (a) {
      if (a.type === "close" && a.task === taskId && stateOf(a) !== "failed") found = a;
    });
    return found;
  }
  function isTaskDone(t) {
    if (t.state === "done") return true;
    if (remoteClosed[t.id]) return true;
    var ca = closeActionFor(t.id);
    return !!(ca && stateOf(ca) === "applied");
  }
  function canonicalOf(o) {
    var keys = Object.keys(o).filter(function (k) { return k !== "sig"; }).sort();
    var m = {};
    keys.forEach(function (k) { m[k] = o[k]; });
    return JSON.stringify(m);
  }
  function b64ToBytes(b) {
    var s2 = String(b).replace(/-/g, "+").replace(/_/g, "/");
    while (s2.length % 4) s2 += "=";
    var bin = atob(s2), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function b64FromBytes(arr) {
    var bin = "";
    for (var i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }
  async function hmacB64(text, keyB64) {
    if (!keyB64 || !window.crypto || !crypto.subtle) return "";
    try {
      var k = await crypto.subtle.importKey("raw", b64ToBytes(keyB64), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      var mac = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text));
      return b64FromBytes(new Uint8Array(mac));
    } catch (e) { return ""; }
  }
  async function signBody(o) {
    o.n = uid();
    o.sig = await hmacB64(canonicalOf(o), (DATA && DATA.sign) || "");
    return o;
  }
  async function sealBody(o) {
    o.n = uid();
    var ek = (DATA && DATA.enc) || "";
    if (!ek || !window.crypto || !crypto.subtle) return await signBody(o);
    try {
      var k = await crypto.subtle.importKey("raw", b64ToBytes(ek), { name: "AES-GCM" }, false, ["encrypt"]);
      var iv = crypto.getRandomValues(new Uint8Array(12));
      var pt = new TextEncoder().encode(JSON.stringify(o));
      var ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, pt));
      var env = { v: 2, iv: b64FromBytes(iv), e: b64FromBytes(ct) };
      env.sig = await hmacB64(JSON.stringify({ v: env.v, iv: env.iv, e: env.e }), (DATA && DATA.sign) || "");
      return env;
    } catch (e) { return await signBody(o); }
  }
  async function unsealReply(d) {
    // الردود بقت مشفرة زي الأكشنز: {v:2, iv, e, sig}. القديم النص الصريح لسه بيتقرا.
    if (!d || d.v !== 2 || !d.iv || !d.e) return d;
    try {
      var ek = (DATA && DATA.enc) || "";
      if (!ek || !window.crypto || !crypto.subtle) return null;
      var k = await crypto.subtle.importKey("raw", b64ToBytes(ek), { name: "AES-GCM" }, false, ["decrypt"]);
      var pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(d.iv) }, k, b64ToBytes(d.e));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch (e) { return null; }
  }
  async function pushAction(a) {
    var c = syncCfg();
    if (!c) { a.error = "مفيش إعداد مزامنة"; saveActions(); return; }
    if (!navigator.onLine) { a.sent = false; a.error = "مفيش نت"; saveActions(); return; }
    try {
      var r = await fetch(c.base + "/" + c.queue, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(await sealBody(bodyOf(a)))
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      a.sent = true; a.error = null;
    } catch (e) { a.sent = false; a.error = String(e.message || e); }
    saveActions();
  }
  async function pullStatus() {
    var c = syncCfg(); if (!c) return false;
    var changed = false;
    try {
      var r = await fetch(c.base + "/" + c.status + "/json?poll=1&since=all", { cache: "no-store" });
      if (r.ok) {
        var txt = await r.text();
        txt.split("\n").forEach(function (line) {
          if (!line.trim()) return;
          try {
            var m = JSON.parse(line);
            if (m.event !== "message" || !m.message) return;
            var d = JSON.parse(m.message);
            if (d && d.id) {
              remote[d.id] = d;
              if (d.status === "applied" && d.task) {
                var _a = actions.filter(function (x) { return x.id === d.id; })[0];
                if (d.kind === "close" || (!d.kind && _a && _a.type === "close")) remoteClosed[d.task] = true;
              }
              changed = true;
            }
          } catch (e) {}
        });
      }
    } catch (e) {}
    return changed;
  }
  async function syncTick() {
    if (!DATA) return;
    var changed = await pullStatus();
    var pending = actions.filter(function (a) { return !a.sent && stateOf(a) !== "applied"; });
    for (var i = 0; i < pending.length; i++) { await pushAction(pending[i]); changed = true; }
    if (changed) { saveActions(); refresh(); }
  }
  function refresh() {
    if (!DATA) return;
    renderOverview(); renderTasks(); renderFollowups(); renderIdeas(); renderPortfolio(); renderLibrary(); updateStamp();
    if (document.getElementById("chat-log")) chatRender();
  }
  function startSync() {
    syncTick();
    setInterval(syncTick, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) syncTick(); });
    window.addEventListener("online", function () { syncTick(); });
  }
  async function queueAdd(title, project, due) {
    var a = { id: uid(), type: "add", title: title, project: project, due: due || null, at: new Date().toISOString(), sent: false };
    actions.push(a); saveActions(); refresh();
    await pushAction(a); refresh();
  }
  async function queueClose(taskId) {
    if (closeActionFor(taskId)) return;
    var a = { id: uid(), type: "close", task: taskId, at: new Date().toISOString(), sent: false };
    actions.push(a); saveActions(); refresh();
    await pushAction(a); refresh();
  }
  function titleOfTask(id) {
    var t = DATA.tasks.filter(function (x) { return x.id === id; })[0];
    return t ? t.title : id;
  }

  function bodyOf(a) {
    var o = { id: a.id, type: a.type, at: a.at, auth: (DATA && DATA.auth) || "" };
    ["title", "project", "due", "task", "followup", "until", "text", "audio", "audioType", "audioEnc", "audioIv", "audioSig", "source", "urgent"].forEach(function (k) {
      if (a[k] != null && a[k] !== "") o[k] = a[k];
    });
    return o;
  }
  function whoOf(fid) {
    var f = DATA.followups.filter(function (x) { return x.id === fid; })[0];
    return f ? f.who : fid;
  }
  var FU_KINDS = ["reply", "drop", "snooze"];
  function fuAction(fid) {
    var found = null;
    actions.forEach(function (a) {
      if (a.followup === fid && FU_KINDS.indexOf(a.type) >= 0 && stateOf(a) !== "failed") found = a;
    });
    return found;
  }
  function fuStatus(fid) {
    var a = fuAction(fid);
    if (!a) return "open";
    return stateOf(a) === "applied" ? "applied" : "pending";
  }
  function daysSince(d) {
    if (!d) return 0;
    var ms = now() - new Date(d).getTime();
    return Math.max(0, Math.floor(ms / 86400000));
  }
  function daysLabel(n2) {
    if (n2 <= 0) return "من النهاردة";
    if (n2 === 1) return "من يوم";
    if (n2 === 2) return "من يومين";
    if (n2 < 11) return "من " + n2 + " أيام";
    return "من " + n2 + " يوم";
  }
  async function queueSimple(type, obj) {
    var a = { id: uid(), type: type, at: new Date().toISOString(), sent: false };
    Object.keys(obj).forEach(function (k) { a[k] = obj[k]; });
    actions.push(a); saveActions(); refresh();
    await pushAction(a); refresh();
  }
  function queueFollowup(fid, kind) {
    if (fuAction(fid)) return;
    queueSimple(kind, { followup: fid, until: kind === "snooze" ? "غدًا" : null });
  }
  function queueIdea(text, source) {
    var t = (text || "").trim();
    if (!t) return;
    queueSimple("idea", { text: t, title: t, source: source || "typed" });
  }
  function openTasks() {
    return DATA.tasks.filter(function (t) { return t.state !== "done" && !isTaskDone(t); });
  }
  function norm(x) {
    return String(x || "").toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[\u0623\u0625\u0622]/g, "\u0627")
      .replace(/\u0629/g, "\u0647")
      .replace(/\u0649/g, "\u064A");
  }
  function searchAll(q) {
    var s = norm(q).trim();
    if (s.length < 2 || !DATA) return [];
    var out = [];
    DATA.tasks.forEach(function (t) {
      if (norm(t.title + " " + pname(t.project) + " " + (t.note || "")).indexOf(s) >= 0)
        out.push({ k: "مهمة", t: t.title, s: pname(t.project), view: "tasks" });
    });
    DATA.projects.forEach(function (p) {
      if (norm(p.name + " " + p.summary).indexOf(s) >= 0)
        out.push({ k: "مشروع", t: p.name, s: p.summary, view: "projects" });
    });
    DATA.followups.forEach(function (f) {
      if (norm(f.who + " " + f.text + " " + f.where).indexOf(s) >= 0)
        out.push({ k: "متابعة", t: f.who, s: f.text, view: "followups" });
    });
    DATA.ideas.forEach(function (i) {
      if (norm(i.title + " " + pname(i.project)).indexOf(s) >= 0)
        out.push({ k: "فكرة", t: i.title, s: pname(i.project), view: "ideas" });
    });
    return out.slice(0, 30);
  }
  function buildSearch() {
    if (document.getElementById("searchbar")) return;
    var bar = el("div", "searchbar");
    bar.id = "searchbar";
    var inp = document.createElement("input");
    inp.id = "q";
    inp.type = "search";
    inp.placeholder = "دوّر على مهمة أو مشروع…";
    inp.autocomplete = "off";
    var res = el("div", "sres");
    res.id = "sres";
    res.hidden = true;
    function run() {
      var hits = searchAll(inp.value);
      res.textContent = "";
      if (norm(inp.value).trim().length < 2) { res.hidden = true; return; }
      if (!hits.length) {
        res.appendChild(el("div", "sempty", "مفيش نتيجة في السجل المحفوظ."));
      } else {
        hits.forEach(function (h) {
          var b = el("button", "srow");
          b.type = "button";
          b.appendChild(el("span", "sk", h.k));
          b.appendChild(el("span", "st", h.t));
          b.appendChild(el("span", "ss", h.s || ""));
          b.addEventListener("click", function () {
            go(h.view); res.hidden = true; inp.value = "";
          });
          res.appendChild(b);
        });
      }
      res.hidden = false;
    }
    inp.addEventListener("input", run);
    inp.addEventListener("search", run);
    inp.addEventListener("focus", run);
    inp.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { inp.value = ""; res.hidden = true; inp.blur(); }
    });
    var row = el("div", "searchrow");
    row.appendChild(inp);
    var mtop = el("button", "micbtn-top", "");
    mtop.appendChild(micSvg());
    mtop.type = "button";
    mtop.id = "micbtn-top";
    mtop.setAttribute("aria-label", "\u0642\u0648\u0644 \u0641\u0643\u0631\u0629 \u0628\u0627\u0644\u0635\u0648\u062A");
    mtop.addEventListener("click", function () { openCapture(); });
    row.appendChild(mtop);
    bar.appendChild(row);
    var tfb = el("div", "micfb");
    tfb.id = "mic-top-fb";
    tfb.hidden = true;
    var ti = document.createElement("input");
    ti.id = "mic-top-text";
    ti.placeholder = "\u0627\u0643\u062A\u0628 \u0627\u0644\u0641\u0643\u0631\u0629 \u0647\u0646\u0627";
    ti.maxLength = 200;
    var tb = el("button", "primary", "\u0633\u062C\u0651\u0644");
    tb.type = "button";
    tb.addEventListener("click", function () { queueIdea(ti.value); ti.value = ""; tfb.hidden = true; });
    tfb.appendChild(ti); tfb.appendChild(tb);
    bar.appendChild(tfb);
    bar.appendChild(res);
    var app = $("#app");
    app.insertBefore(bar, app.firstChild);
  }

  function topThree() {
    var o = openTasks();
    var overdue = o.filter(function (t) { return t.due && new Date(t.due) < now(); })
      .sort(function (a, b) { return new Date(a.due) - new Date(b.due); })[0] || null;
    var fu = DATA.followups.filter(function (f) { return f.direction === "you" && fuStatus(f.id) === "open"; })
      .sort(function (a, b) { return new Date(a.since) - new Date(b.since); })[0] || null;
    var soon = o.filter(function (t) {
      if (!t.due) return false;
      var d = new Date(t.due).getTime();
      return d >= now() && d - now() <= 2 * 86400000;
    }).sort(function (a, b) { return new Date(a.due) - new Date(b.due); })[0] || null;
    return { overdue: overdue, fu: fu, soon: soon };
  }
  function updateStamp() {
    if (!DATA) return;
    var stamp = "بيانات " + DATA.generated_label;
    var pending = actions.filter(function (a) { return stateOf(a) !== "applied"; }).length;
    if (pending) stamp += " · " + n(pending) + " في الطابور";
    var a1 = $("#stamp-chip"), a2 = $("#side-stamp");
    if (a1) a1.textContent = stamp;
    if (a2) a2.textContent = "بيانات " + DATA.generated_label + " — من " + DATA.sources;
  }
  var pwMem = null;
  async function refreshSnapshot() {
    if (!pwMem) return false;
    try {
      var r = await fetch("assets/data.js", { cache: "no-store" });
      if (!r.ok) return false;
      var txt = await r.text();
      var m = txt.match(/self\.VELA_PAYLOAD=([\s\S]*?);\s*$/);
      if (!m) return false;
      var fresh = JSON.parse(m[1]);
      var d = await decryptWith(fresh, pwMem);
      if (!d || !d.generated_at) return false;
      if (DATA && DATA.generated_at && new Date(d.generated_at) <= new Date(DATA.generated_at)) return false;
      PAYLOAD = fresh;
      DATA = d;
      refresh(); updateStamp();
      return true;
    } catch (e) { return false; }
  }

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function b64d(s) {
    var bin = atob(s), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  var ACCENTS = [
    ["#22d3ee", "rgba(34,211,238,.13)", "rgba(34,211,238,.42)"],
    ["#a855f7", "rgba(168,85,247,.14)", "rgba(168,85,247,.42)"],
    ["#34d399", "rgba(52,211,153,.13)", "rgba(52,211,153,.42)"],
    ["#f59e0b", "rgba(245,158,11,.13)", "rgba(245,158,11,.42)"],
    ["#fb7185", "rgba(251,113,133,.13)", "rgba(251,113,133,.42)"],
    ["#60a5fa", "rgba(96,165,250,.13)", "rgba(96,165,250,.42)"]
  ];
  function accentOf(key) {
    var h = 0, s2 = String(key || "");
    for (var i = 0; i < s2.length; i++) { h = (h * 31 + s2.charCodeAt(i)) >>> 0; }
    return ACCENTS[h % ACCENTS.length];
  }
  function projectAccent(p) {
    var i = 0;
    for (var k = 0; k < (DATA.projects || []).length; k++) { if (DATA.projects[k].id === p.id) { i = k; break; } }
    return ACCENTS[i % ACCENTS.length];
  }
  function paintAccent(node, key) {
    var a = Array.isArray(key) ? key : accentOf(key);
    node.style.setProperty("--accent", a[0]);
    node.style.setProperty("--accent-soft", a[1]);
    node.style.setProperty("--accent-line", a[2]);
    return node;
  }
  var AR_D = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long" });
  var AR_WD = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });
  var AR_T = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" });
  function fmtDay(d) { return AR_D.format(d); }
  function fmtWhen(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var hasTime = iso.indexOf("T") > -1;
    var sameYear = d.getFullYear() === new Date().getFullYear();
    var base = hasTime ? AR_WD.format(d) + " · " + AR_T.format(d) : AR_WD.format(d);
    return sameYear ? base : base + " " + d.getFullYear();
  }
  function days(a, b) { return Math.round((a - b) / 86400000); }
  function n(x) { return String(x); }

  var DAY = 86400000;
  function now() { return new Date(); }

  /* ---------- derived numbers (all computed from the data) ---------- */
  function compute() {
    var d = DATA, t = now();
    var projects = d.projects, tasks = d.tasks;
    var open = tasks.filter(function (x) { return x.state !== "done" && x.state !== "paused"; });
    var overdue = tasks.filter(function (x) { return x.due && x.state !== "done" && new Date(x.due) < t; });
    var waitYou = tasks.filter(function (x) { return x.state === "waiting_you"; });
    var waitThem = tasks.filter(function (x) { return x.state === "waiting_them"; });
    var blocked = tasks.filter(function (x) { return x.state === "blocked"; });
    var closed = tasks.filter(function (x) { return x.state === "done" && x.closed; });
    var fuYou = d.followups.filter(function (f) { return f.direction === "you"; });
    var fuThem = d.followups.filter(function (f) { return f.direction === "them"; });
    var byStatus = {};
    projects.forEach(function (p) { byStatus[p.status] = (byStatus[p.status] || 0) + 1; });
    var week = t.getTime() - 7 * DAY;
    var added7 = tasks.filter(function (x) { return x.added && new Date(x.added).getTime() >= week; });
    var closed7 = tasks.filter(function (x) { return x.closed && new Date(x.closed).getTime() >= week; });
    var act7 = d.activity.filter(function (a) { return new Date(a.at).getTime() >= week; });
    var score = {};
    added7.concat(closed7).forEach(function (x) { score[x.project] = (score[x.project] || 0) + 1; });
    var moveScore = {};
    act7.forEach(function (a) { moveScore[a.project] = (moveScore[a.project] || 0) + 1; });
    added7.concat(closed7).forEach(function (x) { moveScore[x.project] = (moveScore[x.project] || 0) + 0.5; });
    return {
      projects: projects, tasks: tasks, open: open, overdue: overdue, waitYou: waitYou, waitThem: waitThem,
      blocked: blocked, closed: closed, fuYou: fuYou, fuThem: fuThem, byStatus: byStatus,
      added7: added7, closed7: closed7, act7: act7, score: score, moveScore: moveScore,
      today: tasks.filter(function (x) {
        if (!x.due || x.state === "done") return false;
        var due = new Date(x.due);
        return due >= t && due - t < 2 * DAY;
      })
    };
  }

  function srcLabel(src) {
    if (!src) return "";
    if (src.indexOf("todo-") === 0) return "قائمة المهام";
    if (src.indexOf("ذاكرة") === 0) return "ذاكرة المشاريع";
    if (src.indexOf("واتساب") === 0) return "واتساب";
    return src;
  }
  function pname(id) {
    var p = DATA.projects.filter(function (x) { return x.id === id; })[0];
    return p ? p.name : "عام";
  }
  var STATE_LABEL = { open: "مفتوحة", waiting_you: "مستني ردك", waiting_them: "مستني حد", blocked: "متعطلة", paused: "موقوفة", done: "خلصت" };
  var STATE_CLASS = { open: "open", waiting_you: "you", waiting_them: "them", blocked: "blocked", paused: "paused", done: "done" };
  var PROJ_LABEL = { draft: "تحت التحديد", active: "شغال", waiting: "مستني", blocked: "متعطل", paused: "متوقف", done: "خلص" };
  var PROJ_CLASS = { draft: "draft", active: "open", waiting: "you", blocked: "blocked", paused: "paused", done: "done" };

  /* ---------- views ---------- */
  var VIEWS = [
    { id: "overview", label: "نظرة عامة", icon: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z" },
    { id: "tasks", label: "المهام", icon: "M4 7l2 2 3-3M4 14l2 2 3-3M13 7h7M13 14h7" },
    { id: "forget", label: "حاجات أنساها", icon: "M12 8v4l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" },
    { id: "projects", label: "المشاريع", icon: "M4 5h7v6H4V5Zm9 0h7v6h-7V5ZM4 13h7v6H4v-6Zm9 0h7v6h-7v-6Z" },
    { id: "portfolio", label: "مشاريعي", icon: "M3 8h18v12H3V8Zm0 0 3-4h5l2 4" },
    { id: "library", label: "المكتبة", icon: "M4 5h4v14H4V5Zm6 0h4v14h-4V5Zm6 1 3 1-4 12-3-1 4-12Z" },
    { id: "followups", label: "المتابعات", icon: "M4 6h16v10H9l-5 4V6Z" },
    { id: "ideas", label: "الأفكار", icon: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11v2h6v-2a6 6 0 0 0-3-11Z" },
    { id: "activity", label: "سجل النشاط", icon: "M4 6h16M4 12h10M4 18h13" },
    { id: "week", label: "الأسبوع", icon: "M7 3v4m10-4v4M4 8h16v12H4V8Zm0 5h16" }
  ];
  var TABS = ["overview", "tasks", "projects", "portfolio", "library", "followups", "week"];

  function icon(path) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", path);
    svg.appendChild(p);
    return svg;
  }

  function buildNav() {
    var side = $("#side-nav"), tab = $("#tabbar");
    side.textContent = ""; tab.textContent = "";
    VIEWS.forEach(function (v) {
      var b = el("button", "", null);
      b.type = "button";
      b.appendChild(icon(v.icon));
      b.appendChild(el("span", "", v.label));
      b.addEventListener("click", function () { go(v.id); });
      b.dataset.view = v.id;
      side.appendChild(b);
    });
    TABS.forEach(function (id) {
      var v = VIEWS.filter(function (x) { return x.id === id; })[0];
      var b = el("button", "", null);
      b.type = "button";
      b.appendChild(icon(v.icon));
      b.appendChild(el("span", "", v.label));
      b.addEventListener("click", function () {
        go(id);
        try { b.scrollIntoView({ inline: "center", block: "nearest" }); } catch (e) {}
      });
      b.dataset.tab = id;
      tab.appendChild(b);
    });
  }

  function go(id) {
    state.view = id;
    VIEWS.forEach(function (v) {
      var sec = $("#v-" + v.id);
      if (sec) sec.hidden = v.id !== id;
    });
    Array.prototype.forEach.call(document.querySelectorAll("#side-nav button"), function (b) {
      b.classList.toggle("on", b.dataset.view === id);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#tabbar button"), function (b) {
      b.classList.toggle("on", b.dataset.tab === id);
    });
    if (id === "week") drawWeekCard();
    if (id === "portfolio") renderPortfolio();
    if (id === "library") { renderLibrary(); libStartPoll(); } else { libStopPoll(); }
    window.scrollTo(0, 0);
  }

  function statCard(cls, num, label, meta, i) {
    var c = el("div", "stat " + (cls || ""));
    c.style.setProperty("--i", i);
    var acc0 = ACCENTS[i % ACCENTS.length];
    c.style.setProperty("--accent", acc0[0]);
    c.style.setProperty("--accent-soft", acc0[1]);
    c.style.setProperty("--accent-line", acc0[2]);
    var numNode = el("div", "n", "0");
    c.appendChild(numNode);
    if (typeof num === "string" && isNaN(Number(num))) numNode.textContent = num; else countUp(numNode, num);
    c.appendChild(el("div", "l", label));
    if (meta) c.appendChild(el("div", "m", meta));
    return c;
  }

  function renderOverview() {
    var c = compute(), host = $("#v-overview");
    host.textContent = "";

    var top = topThree();
    var t3 = el("div", "top3");
    t3.appendChild(el("div", "top3-h", "النهاردة — 3 حاجات بس"));

    function topCard(kind, label, title, meta, view) {
      var card = el("button", "t3 " + kind);
      card.type = "button";
      card.appendChild(el("span", "t3-l", label));
      card.appendChild(el("span", "t3-t", title));
      card.appendChild(el("span", "t3-m", meta));
      card.addEventListener("click", function () { go(view); });
      if (!reduceMotion()) {
        card.classList.add("breath");
        card.style.setProperty("--bd", (t3.querySelectorAll(".t3").length * 0.7) + "s");
      }
      return card;
    }
    if (top.overdue) {
      t3.appendChild(topCard("bad", "متأخر", top.overdue.title,
        pname(top.overdue.project) + " · فات ميعادها " + daysLabel(daysSince(top.overdue.due)) + " (" + fmtWhen(top.overdue.due) + ")", "tasks"));
    } else {
      t3.appendChild(topCard("ok", "متأخر", "مفيش حاجة متأخرة", "كل المواعيد اللي في السجل لسه في وقتها", "tasks"));
    }
    if (top.fu) {
      t3.appendChild(topCard("warn", "مستني ردك من أطول وقت", top.fu.who,
        top.fu.where + " · " + daysLabel(daysSince(top.fu.since)), "followups"));
    } else {
      t3.appendChild(topCard("ok", "مستني ردك من أطول وقت", "مفيش حد مستني ردك", "مفيش متابعة مفتوحة مستنية قرارك", "followups"));
    }
    if (top.soon) {
      t3.appendChild(topCard("cyan", "جوه 48 ساعة", top.soon.title,
        pname(top.soon.project) + " · " + fmtWhen(top.soon.due), "tasks"));
    } else {
      t3.appendChild(topCard("ok", "جوه 48 ساعة", "مفيش حاجة جوه 48 ساعة", "أقرب مواعيد في قسم المهام", "tasks"));
    }
    t3.appendChild(el("p", "note", "التلاتة محسوبين من سجلك الحقيقي: أقدم موعد فات، وأقدم متابعة مستنية ردك، وأقرب موعد جوه 48 ساعة."));
    host.appendChild(t3);

    var lead = el("p", "lead");
    lead.appendChild(el("span", "", "أنت فين النهاردة: "));
    lead.appendChild(el("b", "", n(c.projects.length) + " مشروع"));
    lead.appendChild(el("span", "", "، منهم "));
    lead.appendChild(el("b", "", n(c.byStatus.active || 0) + " شغال"));
    lead.appendChild(el("span", "", "، و"));
    lead.appendChild(el("b", "", n(c.open.length) + " مهمة مفتوحة"));
    lead.appendChild(el("span", "", "، و"));
    lead.appendChild(el("b", "", n(c.overdue.length + c.waitYou.length + c.fuYou.length) + " حاجة مستنية منك"));
    lead.appendChild(el("span", "", "."));
    host.appendChild(lead);

    var grid = el("div", "stats");
    grid.appendChild(statCard("cyan", c.projects.length, "المشاريع", "شامل كل المشاريع المسجلة", 0));
    grid.appendChild(statCard("purple", c.open.length, "مهام مفتوحة", "من غير الموقوفة واللي خلصت", 1));
    grid.appendChild(statCard("bad", c.overdue.length, "متأخر", "فات ميعادها ولسه مفتوحة", 2));
    grid.appendChild(statCard("warn", c.waitYou.length + c.fuYou.length, "مستني ردك", "مهام و متابعات محتاجة قرارك", 3));
    grid.appendChild(statCard("", c.fuThem.length, "مستني ردهم", "متابعات مستنية رد من حد تاني", 4));
    grid.appendChild(statCard("ok", c.closed7.length, "خلصت في 7 أيام", "من سجل المهام", 5));
    host.appendChild(grid);

    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "النهاردة وبكرة"));
    h.appendChild(el("span", "sub", "المواعيد اللي جوه 48 ساعة"));
    host.appendChild(h);

    var soon = c.overdue.concat(c.today).sort(function (a, b) { return new Date(a.due) - new Date(b.due); }).slice(0, 6);
    if (!soon.length) {
      var empty = el("div", "card");
      empty.appendChild(el("div", "t", "مفيش حاجة مستعجلة في الـ48 ساعة الجايين."));
      empty.appendChild(el("div", "s", "أقرب مواعيدك موجودة في قسم المهام."));
      host.appendChild(empty);
    } else {
      var rows = el("div", "rows");
      soon.forEach(function (t, i) { rows.appendChild(taskRow(t, i, true)); });
      host.appendChild(rows);
    }

    var ask = el("a", "askbtn", "اسألني على واتساب");
    ask.href = "https://wa.me/" + ((DATA.me && DATA.me.phone) || "") + "?text=" + encodeURIComponent((DATA.me && DATA.me.wa_text) || "عندي سؤال في Vela");
    ask.target = "_blank";
    ask.rel = "noopener";
    host.appendChild(ask);

    var q = el("div", "quick");
    [["forget", "حاجات أنساها", computeForget().length], ["ideas", "أفكار", DATA.ideas.length], ["activity", "سجل النشاط", DATA.activity.length]]
      .forEach(function (x) {
        var b = el("button", "", null);
        b.type = "button";
        b.appendChild(el("span", "q-n", n(x[2])));
        b.appendChild(el("span", "q-l", x[1]));
        b.addEventListener("click", function () { go(x[0]); });
        q.appendChild(b);
      });
    host.appendChild(q);
  }

  function dueBadge(t) {
    if (!t.due) return null;
    var due = new Date(t.due), d = now();
    var over = due < d && t.state !== "done";
    var dd = el("span", "due" + (over ? " hot" : ""), (over ? "فات: " : "") + fmtWhen(t.due));
    return dd;
  }

  function checkSvg() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 12.5l5 5L20 6.5");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.4");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    return svg;
  }

  function taskRow(t, i, compact) {
    var done = isTaskDone(t);
    var row = el("div", "row" + (done ? " checked" : ""));
    row.style.setProperty("--i", i);
    var ca = closeActionFor(t.id);
    var busy = !!(ca && stateOf(ca) !== "applied");
    if (t.state !== "done" && t.state !== "paused" && !done) {
      var chk = el("button", "check" + (busy ? " on" : ""));
      chk.type = "button";
      chk.setAttribute("aria-label", "علّم كخلص");
      chk.appendChild(checkSvg());
      if (busy) { chk.disabled = true; }
      chk.addEventListener("click", function () { queueClose(t.id); });
      row.appendChild(chk);
    } else {
      row.appendChild(el("span", "check" + (done ? " on" : ""), ""));
    }
    var mid = el("div");
    mid.appendChild(el("div", "t", t.title));
    var s2 = el("div", "s");
    s2.appendChild(el("span", "", pname(t.project)));
    if (!compact && t.note) { s2.appendChild(el("span", "sep", "·")); s2.appendChild(el("span", "", t.note)); }
    mid.appendChild(s2);
    row.appendChild(mid);

    var endBox = el("div", "end");
    if (busy) endBox.appendChild(el("span", "pill you", "قيد الإغلاق"));
    else endBox.appendChild(el("span", "pill " + STATE_CLASS[t.state], STATE_LABEL[t.state]));
    var db = dueBadge(t);
    if (db) endBox.appendChild(db);
    row.appendChild(endBox);
    return row;
  }

  function renderTasks() {
    var host = $("#v-tasks");
    host.textContent = "";

    var head = el("div", "h-sec");
    head.appendChild(el("h2", "", "المهام"));
    var addBtn = el("button", "addbtn", "مهمة جديدة +");
    addBtn.type = "button";
    addBtn.addEventListener("click", function () { openSheet(); });
    head.appendChild(addBtn);
    host.appendChild(head);

    var counts = {};
    DATA.tasks.forEach(function (t) {
      if (t.state === "done" || isTaskDone(t)) return;
      counts[t.project] = (counts[t.project] || 0) + 1;
    });
    var openTotal = DATA.tasks.filter(function (t) { return t.state !== "done" && !isTaskDone(t); }).length;
    var projSeg = el("div", "seg");
    var allBtn = el("button", state.projectFilter === "all" ? "on" : "", "الكل · " + n(openTotal));
    allBtn.type = "button";
    allBtn.addEventListener("click", function () { state.projectFilter = "all"; renderTasks(); });
    projSeg.appendChild(allBtn);
    DATA.projects.forEach(function (p) {
      if (!counts[p.id]) return;
      var b = el("button", state.projectFilter === p.id ? "on" : "", p.name + " · " + n(counts[p.id]));
      b.type = "button";
      b.addEventListener("click", function () {
        state.projectFilter = state.projectFilter === p.id ? "all" : p.id;
        renderTasks();
      });
      projSeg.appendChild(b);
    });
    host.appendChild(projSeg);

    var filters = [["all", "الكل"], ["overdue", "متأخر"], ["today", "النهاردة"], ["waiting_you", "مستني ردك"], ["waiting_them", "مستني حد"], ["blocked", "متعطل"], ["done", "خلصت"]];
    var seg = el("div", "seg");
    filters.forEach(function (f) {
      var b = el("button", state.filter === f[0] ? "on" : "", f[1]);
      b.type = "button";
      b.addEventListener("click", function () { state.filter = f[0]; renderTasks(); });
      seg.appendChild(b);
    });
    host.appendChild(seg);

    var t0 = now();
    var list = DATA.tasks.filter(function (x) {
      if (state.projectFilter !== "all" && x.project !== state.projectFilter) return false;
      if (state.filter === "done") return x.state === "done" || isTaskDone(x);
      if (isTaskDone(x)) return false;
      if (state.filter === "all") return x.state !== "done";
      if (state.filter === "overdue") return x.due && x.state !== "done" && new Date(x.due) < t0;
      if (state.filter === "today") return x.due && x.state !== "done" && new Date(x.due) - t0 < DAY && new Date(x.due) >= t0;
      return x.state === state.filter;
    });
    list.sort(function (a, b) {
      var oa = a.due && a.state !== "done" && new Date(a.due) < t0 ? 0 : 1;
      var ob = b.due && b.state !== "done" && new Date(b.due) < t0 ? 0 : 1;
      if (oa !== ob) return oa - ob;
      var da = a.due ? new Date(a.due) : new Date(8.64e15);
      var db = b.due ? new Date(b.due) : new Date(8.64e15);
      return da - db;
    });

    var rows = el("div", "rows");
    list.forEach(function (x, i) { rows.appendChild(taskRow(x, i)); });
    host.appendChild(rows);
    if (!list.length) host.appendChild(el("div", "card", "مفيش مهام في الفلتر ده."));

    var pending = actions.filter(function (a) { return stateOf(a) !== "applied"; });
    if (pending.length) {
      var ph = el("div", "h-sec");
      ph.appendChild(el("h2", "", "قيد المزامنة"));
      ph.appendChild(el("span", "sub", n(pending.length) + " إجراء"));
      host.appendChild(ph);
      var prows = el("div", "rows");
      pending.forEach(function (a, i) {
        var st = stateOf(a);
        var r = el("div", "row act");
        r.style.setProperty("--i", i);
        r.appendChild(el("span", "dot", ""));
        var mid = el("div");
        var what = a.type === "add" ? (a.title || "مهمة جديدة")
          : a.type === "close" ? ("إغلاق: " + titleOfTask(a.task))
          : a.type === "idea" ? (a.text || a.title || "فكرة")
          : (a.type === "reply" ? "رديت على " : a.type === "drop" ? "مش مهم: " : "أجّل بكرة: ") + whoOf(a.followup);
        var kindLbl = { add: "إضافة مهمة", close: "إغلاق مهمة", idea: "فكرة جديدة", reply: "رديت", drop: "مش مهم", snooze: "أجّل بكرة" }[a.type] || a.type;
        mid.appendChild(el("div", "t", what));
        var s3 = el("div", "s");
        s3.appendChild(el("span", "", kindLbl));
        if (a.project) { s3.appendChild(el("span", "sep", "·")); s3.appendChild(el("span", "", pname(a.project))); }
        mid.appendChild(s3);
        if (a.error) mid.appendChild(el("div", "s err", a.error));
        r.appendChild(mid);
        var end2 = el("div", "end");
        var label = st === "failed" ? "فشلت" : st === "sent" ? "في الطابور" : "مستنية الشبكة";
        end2.appendChild(el("span", "pill " + (st === "failed" ? "blocked" : "you"), label));
        r.appendChild(end2);
        prows.appendChild(r);
      });
      host.appendChild(prows);
      host.appendChild(el("p", "note", "الإجراءات دي لسه ما اتكتبتش في سجلك الحقيقي. الشاشة ما بتقولش اتنفذت غير لما المزامنة تأكد."));
    }

    host.appendChild(el("p", "note", "كل مهمة جاية من سجل حقيقي (قائمة مهامك أو ذاكرة المشاريع) وبتاريخها."));
  }

  function computeForget() {
    var t = now(), out = [];
    DATA.tasks.forEach(function (x) {
      if (x.state === "done") return;
      if (x.due) {
        var d = new Date(x.due), dd = days(d, t);
        if (d < t) out.push({ sev: 0, title: x.title, project: x.project, reason: "فات ميعادها " + Math.abs(dd) + " يوم" });
        else if (dd <= 7) out.push({ sev: 1, title: x.title, project: x.project, reason: "الموعد بعد " + (dd === 0 ? "النهاردة" : dd + " يوم") });
      }
      if (x.state === "waiting_you" && x.added) {
        var age = days(t, new Date(x.added));
        if (age >= 3) out.push({ sev: 2, title: x.title, project: x.project, reason: "مستني قرارك من " + age + " يوم" });
      }
    });
    DATA.projects.forEach(function (p) {
      if ((p.status === "blocked" || p.status === "paused") && !p.next) {
        out.push({ sev: 3, title: p.name, project: p.id, reason: "واقف من غير موعد رجوع" });
      }
    });
    DATA.followups.forEach(function (f) {
      if (f.direction === "you" && f.since) {
        var age = days(t, new Date(f.since));
        if (age >= 5) out.push({ sev: 2, title: f.who + " — " + f.text, project: null, reason: "متابعة مفتوحة من " + age + " يوم" });
      }
    });
    return out.sort(function (a, b) { return a.sev - b.sev; });
  }

  function renderForget() {
    var host = $("#v-forget"), list = computeForget();
    host.textContent = "";
    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "حاجات ممكن أنساها"));
    h.appendChild(el("span", "sub", n(list.length) + " حاجة"));
    host.appendChild(h);
    var lead = el("p", "lead", "القايمة دي محسوبة من بياناتك: مواعيد قربت، قرارات مستنية منك، وحاجات واقفة من غير موعد رجوع.");
    host.appendChild(lead);
    if (!list.length) { host.appendChild(el("div", "card", "مفيش حاجة هتتنسي دلوقتي.")); return; }
    var rows = el("div", "rows");
    list.forEach(function (x, i) {
      var r = el("div", "row");
      r.style.setProperty("--i", i);
      r.appendChild(el("span", "dot", ""));
      var mid = el("div");
      mid.appendChild(el("div", "t", x.title));
      var s = el("div", "s");
      if (x.project) s.appendChild(el("span", "", pname(x.project)));
      mid.appendChild(s);
      r.appendChild(mid);
      var end = el("div", "end");
      end.appendChild(el("span", "pill " + (x.sev === 0 ? "over" : x.sev === 1 ? "you" : x.sev === 2 ? "open" : "paused"), x.reason));
      r.appendChild(end);
      rows.appendChild(r);
    });
    host.appendChild(rows);
  }

  function renderProjects() {
    var host = $("#v-projects");
    host.textContent = "";
    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "المشاريع"));
    h.appendChild(el("span", "sub", n(DATA.projects.length) + " مشروع"));
    host.appendChild(h);

    var seg = el("div", "seg");
    [["cards", "كروت"], ["kanban", "كانبان"]].forEach(function (m) {
      var b = el("button", "", m[1]);
      b.type = "button";
      if (state.projMode === m[0]) b.className = "on";
      b.addEventListener("click", function () { state.projMode = m[0]; renderProjects(); });
      seg.appendChild(b);
    });
    host.appendChild(seg);

    var openBy = {};
    DATA.tasks.forEach(function (t) { if (t.state !== "done") openBy[t.project] = (openBy[t.project] || 0) + 1; });

    if (state.projMode === "cards") {
      var g = el("div", "projgrid");
      DATA.projects.forEach(function (p, i) {
        var card = el("div", "proj");
        card.style.setProperty("--i", i);
        paintAccent(card, projectAccent(p));
        var ph = el("div", "ph");
        ph.appendChild(el("div", "pn", p.name));
        ph.appendChild(el("span", "pill " + PROJ_CLASS[p.status], PROJ_LABEL[p.status]));
        card.appendChild(ph);
        card.appendChild(el("div", "ps", p.summary));
        var f = el("div", "pf");
        var t1 = el("span");
        t1.appendChild(el("b", "", n(openBy[p.id] || 0)));
        t1.appendChild(document.createTextNode(" مهمة مفتوحة"));
        f.appendChild(t1);
        if (p.next) {
          var t2 = el("span");
          t2.appendChild(document.createTextNode("الجاي: "));
          t2.appendChild(el("b", "", fmtWhen(p.next.date)));
          f.appendChild(t2);
        }
        card.appendChild(f);
        if (p.last) card.appendChild(el("div", "pf", "آخر حركة: " + p.last.text + " — " + fmtWhen(p.last.date)));
        g.appendChild(card);
      });
      host.appendChild(g);
    } else {
      var cols = [["draft", "تحت التحديد"], ["active", "شغال"], ["waiting", "مستني"], ["blocked", "متعطل"], ["paused", "متوقف"]];
      var kb = el("div", "kanban");
      cols.forEach(function (c) {
        var col = el("div", "col");
        var items = DATA.projects.filter(function (p) { return p.status === c[0]; });
        var ch = el("div", "col-h");
        ch.appendChild(el("span", "", c[1]));
        ch.appendChild(el("span", "c", n(items.length)));
        col.appendChild(ch);
        items.forEach(function (p) {
          var m = el("div", "mini");
          paintAccent(m, projectAccent(p));
          m.appendChild(el("div", "mn", p.name));
          m.appendChild(el("div", "md", (openBy[p.id] || 0) + " مهمة مفتوحة"));
          if (p.next) m.appendChild(el("div", "md", "الجاي: " + fmtWhen(p.next.date)));
          col.appendChild(m);
        });
        if (!items.length) col.appendChild(el("div", "mini md", "فاضي"));
        kb.appendChild(col);
      });
      host.appendChild(kb);
    }
  }

  function renderFollowups() {
    var host = $("#v-followups");
    host.textContent = "";

    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "المتابعات"));
    h.appendChild(el("span", "sub", n(DATA.followups.length) + " متابعة"));
    host.appendChild(h);

    var mine = DATA.followups.filter(function (f) { return f.direction === "you"; })
      .sort(function (a, b) { return new Date(a.since) - new Date(b.since); });
    var theirs = DATA.followups.filter(function (f) { return f.direction === "them"; })
      .sort(function (a, b) { return new Date(a.since) - new Date(b.since); });

    var h1 = el("div", "h-sec");
    h1.appendChild(el("h2", "", "مستني ردك"));
    h1.appendChild(el("span", "sub", "الأقدم الأول · " + n(mine.filter(function (f) { return fuStatus(f.id) === "open"; }).length) + " مفتوح"));
    host.appendChild(h1);

    var rows = el("div", "rows");
    var any = false;
    mine.forEach(function (f, i) {
      var st = fuStatus(f.id);
      if (st === "applied") return;
      any = true;
      var r = el("div", "row fu" + (st === "pending" ? " busy" : ""));
      r.style.setProperty("--i", i);
      r.appendChild(el("span", "dot", ""));
      var mid = el("div");
      mid.appendChild(el("div", "t", f.who));
      var s1 = el("div", "s");
      s1.appendChild(el("span", "", f.where));
      s1.appendChild(el("span", "sep", "·"));
      s1.appendChild(el("span", "wait", "مستني " + daysLabel(daysSince(f.since))));
      mid.appendChild(s1);
      mid.appendChild(el("div", "s", f.text));
      if (st === "pending") {
        var act = fuAction(f.id);
        var lbl = act.type === "reply" ? "رديت" : act.type === "drop" ? "مش مهم" : "أجّل بكرة";
        mid.appendChild(el("div", "s pend", "اتسجل " + lbl + " — مستني المزامنة تأكد"));
      }
      r.appendChild(mid);
      var end = el("div", "end");
      end.appendChild(el("span", "pill you", "مستني ردك"));
      r.appendChild(end);
      if (st === "open") {
        var bar = el("div", "acts");
        [["reply", "رديت"], ["drop", "مش مهم"], ["snooze", "أجّل بكرة"]].forEach(function (k) {
          var b = el("button", "act-" + k[0], k[1]);
          b.type = "button";
          b.addEventListener("click", function () { queueFollowup(f.id, k[0]); });
          bar.appendChild(b);
        });
        r.appendChild(bar);
      }
      rows.appendChild(r);
    });
    if (!any) rows.appendChild(el("div", "card", "مفيش متابعة مستنية ردك."));
    host.appendChild(rows);

    var h2 = el("div", "h-sec");
    h2.appendChild(el("h2", "", "مستني ردهم"));
    h2.appendChild(el("span", "sub", n(theirs.length) + " متابعة"));
    host.appendChild(h2);
    var rows2 = el("div", "rows");
    theirs.forEach(function (f, i) {
      var r = el("div", "row");
      r.style.setProperty("--i", i);
      r.appendChild(el("span", "dot", ""));
      var mid = el("div");
      mid.appendChild(el("div", "t", f.who));
      var s2 = el("div", "s");
      s2.appendChild(el("span", "", f.where));
      s2.appendChild(el("span", "sep", "·"));
      s2.appendChild(el("span", "", daysLabel(daysSince(f.since))));
      mid.appendChild(s2);
      mid.appendChild(el("div", "s", f.text));
      r.appendChild(mid);
      var end2 = el("div", "end");
      end2.appendChild(el("span", "pill them", "مستني ردهم"));
      r.appendChild(end2);
      rows2.appendChild(r);
    });
    host.appendChild(rows2);

    var done = DATA.followups.filter(function (f) { return fuStatus(f.id) === "applied"; });
    if (done.length) {
      var h3 = el("div", "h-sec");
      h3.appendChild(el("h2", "", "اتصرفت"));
      h3.appendChild(el("span", "sub", n(done.length) + " من الشاشة دي"));
      host.appendChild(h3);
      var rows3 = el("div", "rows");
      done.forEach(function (f, i) {
        var a = fuAction(f.id);
        var lbl = a.type === "reply" ? "رديت" : a.type === "drop" ? "مش مهم" : "أجّل بكرة";
        var r = el("div", "row");
        r.style.setProperty("--i", i);
        r.appendChild(el("span", "check on", ""));
        var mid = el("div");
        mid.appendChild(el("div", "t", f.who));
        mid.appendChild(el("div", "s", lbl + " — اترفعت في سجلك الحقيقي"));
        r.appendChild(mid);
        rows3.appendChild(r);
      });
      host.appendChild(rows3);
    }

    var pend = actions.filter(function (a) { return FU_KINDS.indexOf(a.type) >= 0 && stateOf(a) !== "applied"; });
    if (pend.length) {
      host.appendChild(el("p", "note", n(pend.length) + " إجراء متابعة لسه ما اتكتبش في سجلك — الشاشة بتقول اتنفذ لما المزامنة تأكد بس."));
    }
  }

  function renderIdeas() {
    var host = $("#v-ideas");
    host.textContent = "";
    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "الأفكار"));
    h.appendChild(el("span", "sub", n(DATA.ideas.length) + " فكرة"));
    host.appendChild(h);
    host.appendChild(el("p", "lead", "أفكار محفوظة من محادثاتك وملفات الشغل — مفيش ولا واحدة اتنفذت من غير موافقتك."));

    var micWrap = el("div", "micwrap");
    var mic = el("button", "mic", "");
    mic.appendChild(micSvg());
    mic.appendChild(el("span", "", "قول فكرة"));
    mic.type = "button";
    mic.id = "micbtn";
    mic.addEventListener("click", function () { openCapture(); });
    micWrap.appendChild(mic);
    micWrap.appendChild(el("p", "note", "بيسجل بصوت المتصفح نفسه — مفيش خدمة مدفوعة. الفكرة بتتحفظ في الطابور وتتكتب في سجلك لما المزامنة تشتغل."));
    var fb = el("div", "micfb");
    fb.id = "mic-fallback";
    fb.hidden = true;
    var fi = document.createElement("input");
    fi.id = "mic-text";
    fi.placeholder = "اكتب الفكرة هنا";
    fi.maxLength = 200;
    var fbBtn = el("button", "primary", "سجّل");
    fbBtn.type = "button";
    fbBtn.addEventListener("click", function () { queueIdea(fi.value); fi.value = ""; fb.hidden = true; });
    fb.appendChild(fi); fb.appendChild(fbBtn);
    micWrap.appendChild(fb);
    host.appendChild(micWrap);

    var pendIdeas = actions.filter(function (a) { return a.type === "idea" && stateOf(a) !== "applied"; });
    if (pendIdeas.length) {
      var ph = el("div", "h-sec");
      ph.appendChild(el("h2", "", "أفكار في الطابور"));
      ph.appendChild(el("span", "sub", n(pendIdeas.length)));
      host.appendChild(ph);
      var prow = el("div", "rows");
      pendIdeas.forEach(function (a, i) {
        var st = stateOf(a);
        var r = el("div", "row act");
        r.style.setProperty("--i", i);
        r.appendChild(el("span", "dot", ""));
        var mid = el("div");
        mid.appendChild(el("div", "t", a.text || a.title || "فكرة"));
        mid.appendChild(el("div", "s", st === "failed" ? "فشلت — هتتحاول تاني" : st === "sent" ? "وصلت الطابور، مستنية المزامنة" : "مستنية الشبكة"));
        r.appendChild(mid);
        prow.appendChild(r);
      });
      host.appendChild(prow);
    }

    var rows = el("div", "rows");
    DATA.ideas.forEach(function (x, i) {
      var r = el("div", "row");
      r.style.setProperty("--i", i);
      r.appendChild(el("span", "dot", ""));
      var mid = el("div");
      mid.appendChild(el("div", "t", x.title));
      var s = el("div", "s");
      s.appendChild(el("span", "", pname(x.project)));
      if (x.date) { s.appendChild(el("span", "sep", "·")); s.appendChild(el("span", "", fmtWhen(x.date))); }
      mid.appendChild(s);
      r.appendChild(mid);
      r.appendChild(el("div", "end", ""));
      rows.appendChild(r);
    });
    host.appendChild(rows);
  }

  function renderActivity() {
    var host = $("#v-activity");
    host.textContent = "";
    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "سجل النشاط"));
    h.appendChild(el("span", "sub", n(DATA.activity.length) + " حدث — شامل كل السجل المحفوظ"));
    host.appendChild(h);
    var groups = {};
    DATA.activity.slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); }).forEach(function (a) {
      var d = new Date(a.at);
      var k = d.toDateString();
      (groups[k] = groups[k] || []).push(a);
    });
    Object.keys(groups).forEach(function (k) {
      var box = el("div", "day");
      box.appendChild(el("div", "day-h", AR_WD.format(new Date(groups[k][0].at))));
      groups[k].forEach(function (a) {
        var ev = el("div", "ev");
        ev.appendChild(el("div", "time", AR_T.format(new Date(a.at))));
        var txt = el("div");
        txt.appendChild(el("div", "txt", a.text));
        txt.appendChild(el("div", "src", pname(a.project) + " · " + srcLabel(a.source)));
        ev.appendChild(txt);
        box.appendChild(ev);
      });
      host.appendChild(box);
    });
  }

  function renderWeek() {
    var host = $("#v-week"), c = compute();
    host.textContent = "";
    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "الأسبوع"));
    h.appendChild(el("span", "sub", "آخر 7 أيام"));
    host.appendChild(h);

    var grid = el("div", "weekgrid");
    grid.appendChild(statCard("cyan", c.added7.length, "مهمة اتضافت", "من بيانات المهام", 0));
    grid.appendChild(statCard("ok", c.closed7.length, "مهمة اتقفلت", "من بيانات المهام", 1));
    grid.appendChild(statCard("purple", c.act7.length, "حدث في السجل", "من سجل النشاط المحفوظ", 2));
    grid.appendChild(statCard("ok", c.closed7.length ? Math.round(100 * c.closed7.length / (c.closed7.length + c.added7.length)) + "%" : "0%", "نسبة الإقفال", "اللي اتقفل ÷ اللي اتضاف", 3));
    host.appendChild(grid);

    var moved = Object.keys(c.moveScore).sort(function (a, b) { return c.moveScore[b] - c.moveScore[a]; })[0];
    var mcard = el("div", "card moved");
    mcard.appendChild(el("div", "mv-l", "أكتر مشروع اتحرك"));
    mcard.appendChild(el("div", "mv-n", moved ? pname(moved) : "—"));
    mcard.appendChild(el("div", "mv-m", moved ? c.moveScore[moved] + " حركة في 7 أيام (نشاط + مهام)" : "مفيش حركة مسجلة"));
    host.appendChild(mcard);

    var keys = Object.keys(c.score).sort(function (a, b) { return c.score[b] - c.score[a]; }).slice(0, 5);
    if (keys.length) {
      var box = el("div", "card");
      box.appendChild(el("div", "t", "أعلى المشاريع حركة"));
      var bars = el("div", "bars");
      var max = c.score[keys[0]] || 1;
      keys.forEach(function (k) {
        var b = el("div", "bar");
        b.appendChild(el("span", "bt", pname(k)));
        b.appendChild(el("span", "bv", n(c.score[k]) + " حركة"));
        var tr = el("div", "track"), fl = el("div", "fill");
        tr.appendChild(fl);
        b.appendChild(tr);
        bars.appendChild(b);
        requestAnimationFrame(function () { fl.style.width = Math.round(100 * c.score[k] / max) + "%"; });
      });
      box.appendChild(bars);
      host.appendChild(box);
    }

    var ch = el("div", "h-sec");
    ch.appendChild(el("h2", "", "كارت الأسبوع"));
    ch.appendChild(el("span", "sub", "1080×1350"));
    host.appendChild(ch);
    var wrap = el("div", "cardwrap");
    var cv = document.createElement("canvas");
    cv.id = "weekcard";
    cv.width = 1080; cv.height = 1350;
    cv.setAttribute("aria-label", "كارت الأسبوع 1080×1350");
    wrap.appendChild(cv);
    host.appendChild(wrap);
    host.appendChild(el("p", "note", "الكارت بيتولد من نفس بيانات الشاشة: المهام اللي اتضافت واللي اتقفلت في 7 أيام، أعلى المشاريع، وأكتر مشروع اتحرك. أرقام وأسماء مشاريع بس — من غير أسماء مهام ولا إيميلات ولا أرقام تليفون. بيتولّد كل يوم أحد."));
    drawWeekCard();
  }

  /* ---------- weekly card: 1080 x 1350 ---------- */
  function drawWeekCard() {
    var cv = document.getElementById("weekcard");
    if (!cv || !DATA) return;
    var x = cv.getContext("2d");
    var W = 1080, H = 1350;
    var c = compute();

    var g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#08080f"); g.addColorStop(1, "#0d0b18");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var rg = x.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, W * 0.9);
    rg.addColorStop(0, "rgba(34,211,238,.16)"); rg.addColorStop(1, "rgba(34,211,238,0)");
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
    var rg2 = x.createRadialGradient(0, H, 0, 0, H, W * 0.8);
    rg2.addColorStop(0, "rgba(168,85,247,.18)"); rg2.addColorStop(1, "rgba(168,85,247,0)");
    x.fillStyle = rg2; x.fillRect(0, 0, W, H);

    x.direction = "rtl";
    x.textAlign = "right";
    var F = '"SF Arabic","Geeza Pro","Segoe UI",Tahoma,"Noto Sans Arabic",sans-serif';

    /* brand */
    x.fillStyle = "#ffffff";
    x.font = "700 84px " + F;
    x.fillText("Vela", W - 88, 150);
    x.fillStyle = "rgba(255,255,255,.55)";
    x.font = "400 36px " + F;
    x.fillText("كارت الأسبوع", W - 88, 210);

    var end = now(), start = new Date(end.getTime() - 6 * DAY);
    x.fillStyle = "rgba(255,255,255,.42)";
    x.font = "400 30px " + F;
    x.fillText(fmtDay(start) + " – " + fmtDay(end) + " " + end.getFullYear(), W - 88, 268);

    /* accent line */
    var lg = x.createLinearGradient(W - 88, 0, 88, 0);
    lg.addColorStop(0, "#22d3ee"); lg.addColorStop(1, "#a855f7");
    x.fillStyle = lg; x.fillRect(88, 300, W - 176, 3);

    /* two numbers */
    function bigNum(val, label, x0, y0) {
      x.textAlign = "right";
      x.fillStyle = "#ffffff";
      x.font = "700 190px " + F;
      x.fillText(String(val), x0, y0);
      x.fillStyle = "rgba(255,255,255,.55)";
      x.font = "400 36px " + F;
      x.fillText(label, x0, y0 + 54);
    }
    bigNum(c.added7.length, "مهمة اتضافت", W - 88, 480);
    bigNum(c.closed7.length, "مهمة اتقفلت", W / 2 - 20, 480);

    /* top projects */
    x.textAlign = "right";
    x.fillStyle = "rgba(255,255,255,.8)";
    x.font = "600 40px " + F;
    x.fillText("أعلى المشاريع حركة", W - 88, 650);

    var keys = Object.keys(c.score).sort(function (a, b) { return c.score[b] - c.score[a]; }).slice(0, 4);
    var max = keys.length ? c.score[keys[0]] : 1;
    var y = 716;
    if (!keys.length) {
      x.fillStyle = "rgba(255,255,255,.4)";
      x.font = "400 34px " + F;
      x.fillText("مفيش حركة مسجلة في الفترة دي", W - 88, y + 30);
    }
    keys.forEach(function (k) {
      x.textAlign = "right";
      x.fillStyle = "rgba(255,255,255,.92)";
      x.font = "600 38px " + F;
      x.fillText(pname(k), W - 88, y + 38);
      x.textAlign = "left";
      x.fillStyle = "rgba(255,255,255,.5)";
      x.font = "400 34px " + F;
      x.fillText(String(c.score[k]), 88, y + 38);
      var barW = (W - 176) * (c.score[k] / max);
      x.fillStyle = "rgba(255,255,255,.08)";
      x.fillRect(88, y + 58, W - 176, 10);
      var bg = x.createLinearGradient(W - 88, 0, 88, 0);
      bg.addColorStop(0, "#22d3ee"); bg.addColorStop(1, "#a855f7");
      x.fillStyle = bg;
      x.fillRect(W - 88 - barW, y + 58, barW, 10);
      y += 104;
    });

    /* most moved */
    var moved = Object.keys(c.moveScore).sort(function (a, b) { return c.moveScore[b] - c.moveScore[a]; })[0];
    x.textAlign = "right";
    x.fillStyle = "rgba(255,255,255,.5)";
    x.font = "400 34px " + F;
    x.fillText("أكتر مشروع اتحرك", W - 88, 1160);
    x.fillStyle = "#ffffff";
    x.font = "700 52px " + F;
    x.fillText(moved ? pname(moved) : "—", W - 88, 1236);

    x.fillStyle = "rgba(255,255,255,.32)";
    x.font = "400 26px " + F;
    x.textAlign = "right";
    x.fillText("أرقام محسوبة من بيانات Vela · من غير أسماء مهام", W - 88, 1312);
    x.textAlign = "left";
    x.fillText("Vela", 88, 1312);
  }

  /* ---------- celebration ---------- */
  var celTimer = null;
  function celebrate() {
    var c = $("#celebrate");
    if (!c) return;
    c.hidden = false;
    var svg = c.querySelector("svg");
    svg.style.animation = "none";
    void svg.offsetWidth;
    svg.style.animation = "";
    var ring = c.querySelector(".ring");
    ring.style.animation = "none";
    void ring.getBoundingClientRect();
    ring.style.animation = "";
    clearTimeout(celTimer);
    celTimer = setTimeout(function () { c.hidden = true; }, 1100);
  }


  /* ---------- motion ---------- */
  function reduceMotion() {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }
  var revealIO = null;
  function revealInit() {
    if (revealIO || reduceMotion() || !window.IntersectionObserver) return;
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var t = en.target;
        revealIO.unobserve(t);
        t.classList.add("in");
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
  }
  function armReveal(root) {
    revealInit();
    if (!revealIO) return;
    var host = root && root.querySelectorAll ? root : document;
    var els = host.querySelectorAll("#app .row, #app .card, #app .t3, #app .stat, #app .proj, #app .mini, #app .h-sec, #app .quick, #app .askbtn, #app .micwrap");
    Array.prototype.forEach.call(els, function (el2, i) {
      if (el2.dataset.rv) return;
      if (el2.closest("#weekcard")) return;
      el2.dataset.rv = "1";
      el2.classList.add("rv");
      el2.style.setProperty("--d", ((i % 6) * 50) + "ms");
      revealIO.observe(el2);
    });
  }
  var revealWatch = null;
  function revealStart() {
    armReveal();
    if (revealWatch || !window.MutationObserver) return;
    var queued = false;
    revealWatch = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; armReveal(); });
    });
    var app = $("#app");
    if (app) revealWatch.observe(app, { childList: true, subtree: true });
  }
  var counted = {};
  function countUp(node, target) {
    if (!node) return;
    var key = (node.parentNode && node.parentNode.querySelector(".l") ? node.parentNode.querySelector(".l").textContent : "") + "|" + target;
    if (reduceMotion() || counted[key]) { node.textContent = n(target); return; }
    counted[key] = 1;
    var t0 = 0, dur = 520;
    function step(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      node.textContent = n(Math.round(target * e));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------- capture sheet: a tap always shows something ---------- */
  var capRec = null, capStream = null, capTimer = null, capChunks = [], capAudioFailed = false;

  function buildCapture() {
    if (document.getElementById("capsheet")) return;
    var sheet = el("div", "sheet");
    sheet.id = "capsheet";
    sheet.hidden = true;
    var card = el("div", "sheet-card");
    card.appendChild(el("h3", "", "فكرة جديدة"));

    var st = el("div", "cap-state", "بيجهز…");
    st.id = "cap-state";
    card.appendChild(st);

    var note = el("p", "note", "");
    note.id = "cap-note";
    card.appendChild(note);

    var input = document.createElement("input");
    input.id = "cap-text";
    input.placeholder = "اكتب الفكرة هنا";
    input.maxLength = 200;
    card.appendChild(input);

    var row = el("div", "sheet-actions");
    var stop = el("button", "", "اقفل التسجيل");
    stop.type = "button";
    stop.id = "cap-stop";
    stop.addEventListener("click", function () { stopCapture(); });
    var save = el("button", "primary", "احفظ");
    save.type = "button";
    save.id = "cap-save";
    save.addEventListener("click", function () {
      if (capRec && capRec.state === "recording") {
        setCapState("بيبعت… استنى التسجيل يخلص", "rec");
        capNote("فيه تسجيل شغال. دوس اقفل التسجيل عشان الصوت يتبعت.");
        return;
      }
      var t = input.value.trim();
      if (!t) { input.focus(); setCapState("اكتب الفكرة الأول", "warn"); return; }
      input.value = "";
      queueIdea(t, capAudioFailed ? "typed-after-failed-audio" : "typed");
      setCapState("اتسجلت ✓", "ok");
      capNote(capAudioFailed
        ? "اتسجلت كنص، مش صوت — التسجيل اللي قبله ما اتبعتش."
        : "الفكرة في الطابور — هتتكتب في سجلك لما المزامنة تشتغل.");
      setTimeout(closeCapture, 1600);
    });
    var retry = el("button", "cap-retry", "جرّب تاني");
    retry.type = "button";
    retry.id = "cap-retry";
    retry.hidden = true;
    retry.addEventListener("click", function () {
      capRetry(false);
      capAudioFailed = false;
      capChunks = [];
      setCapState("بيجهز…", "rec");
      capNote("");
      startCapture();
    });
    card.insertBefore(retry, card.querySelector(".sheet-actions"));
    var close = el("button", "", "إغلاق");
    close.type = "button";
    close.addEventListener("click", closeCapture);
    row.appendChild(stop); row.appendChild(save); row.appendChild(close);
    card.appendChild(row);

    sheet.appendChild(card);
    sheet.addEventListener("click", function (ev) { if (ev.target === sheet) closeCapture(); });
    document.body.appendChild(sheet);
  }
  function setCapState(txt, kind) {
    var st = document.getElementById("cap-state");
    if (!st) return;
    st.textContent = txt;
    st.className = "cap-state" + (kind ? " " + kind : "");
  }
  function capNote(txt) {
    var n2 = document.getElementById("cap-note");
    if (n2) n2.textContent = txt || "";
  }
  function capStopVisible(v) {
    var b = document.getElementById("cap-stop");
    if (b) b.hidden = !v;
  }
  function closeCapture() {
    stopCapture(true);
    var sh = document.getElementById("capsheet");
    if (sh && !sh.hidden && !reduceMotion()) {
      sh.classList.add("closing");
      setTimeout(function () { sh.hidden = true; sh.classList.remove("closing"); }, 170);
    } else if (sh) { sh.hidden = true; }
    var mb = document.getElementById("micbtn-top");
    if (mb) mb.classList.remove("rec");
  }
  function stopCapture(quiet) {
    if (capTimer) { clearTimeout(capTimer); capTimer = null; }
    if (capRec && capRec.state === "recording") {
      try { capRec.stop(); } catch (e) {}
    } else if (capStream) {
      capStream.getTracks().forEach(function (t) { t.stop(); });
      capStream = null;
    }
    if (quiet) {
      var mb = document.getElementById("micbtn-top");
      if (mb) mb.classList.remove("rec");
    }
  }
  function capFocus() {
    var i = document.getElementById("cap-text");
    if (i) { try { i.focus(); } catch (e) {} }
  }
  function capTextOnly(reason) {
    setCapState("مقفول — اكتب الفكرة تحت", "warn");
    capNote(reason);
    capStopVisible(false);
    capFocus();
  }
  function openCapture() {
    buildCapture();
    capAudioFailed = false;
    var sh = document.getElementById("capsheet");
    if (sh) sh.hidden = false;
    setCapState("بيجهز…", "rec");
    capNote("");
    capStopVisible(false);
    var i = document.getElementById("cap-text");
    if (i) i.value = "";
    setTimeout(startCapture, 0);
  }
  async function startAudio() {
    if (capTimer) { clearTimeout(capTimer); capTimer = null; }
    setCapState("بيسمع… بسجل صوت", "rec");
    capNote("بنسجل الصوت من الميكروفون. دوس اقفل التسجيل لما تخلص.");
    capStopVisible(true);
    try {
      capStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      var mime = "";
      try {
        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) mime = "audio/webm;codecs=opus";
        else if (MediaRecorder.isTypeSupported("audio/mp4")) mime = "audio/mp4";
      } catch (e) {}
      capChunks = [];
      capRec = mime ? new MediaRecorder(capStream, { mimeType: mime }) : new MediaRecorder(capStream);
      capRec.ondataavailable = function (ev) { if (ev.data && ev.data.size) capChunks.push(ev.data); };
      capRec.onstop = function () { finishRecording(); };
      capRec.start();
      var mb = document.getElementById("micbtn-top");
      if (mb) mb.classList.add("rec");
      capTimer = setTimeout(function () { stopCapture(); }, 60000);
    } catch (e) {
      capAudioFailed = true;
      var why = (e && (e.name === "NotAllowedError" || e.name === "SecurityError"))
        ? "صلاحية الميكروفون مقفولة. افتحها من إعدادات المتصفح أو من إعدادات التطبيق، وبعدين جرّب تاني."
        : (e && e.name === "NotFoundError") ? "مفيش ميكروفون متاح للمتصفح."
        : "الميكروفون مش متاح دلوقتي.";
      capTextOnly((capSRWhy ? capSRWhy + ". " : "") + why);
    }
  }

  async function startCapture() {
    var canRec = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    if (!canRec) {
      capTextOnly("المتصفح ده مش بيدعم تسجيل الصوت. اكتب الفكرة تحت، وهتتحفظ كنص.");
      return;
    }
    startAudio();
  }

  async function audioLooksReal(blob) {
    if (!blob || blob.size < 2000) return { ok: false, why: "التسجيل فاضي — مفيش صوت" };
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return { ok: true };
    try {
      var ab = await blob.arrayBuffer();
      var ctx = new AC();
      var buf = await new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); });
      var ch = buf.getChannelData(0);
      var step = Math.max(1, Math.floor(ch.length / 20000));
      var sum = 0, n = 0, peak = 0;
      for (var i = 0; i < ch.length; i += step) {
        var v = ch[i];
        sum += v * v; n++;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
      var rms = Math.sqrt(sum / Math.max(1, n));
      try { ctx.close(); } catch (e) {}
      if (peak < 0.01 || rms < 0.0015) return { ok: false, why: "الصوت مسجل بس مفيش كلام مسموع" };
      return { ok: true, dur: buf.duration, rms: rms };
    } catch (e) {
      return { ok: false, why: "الملف مش صوت مقروء" };
    }
  }
  function capRetry(show) {
    var b = document.getElementById("cap-retry");
    if (b) b.hidden = !show;
  }
  async function uploadAudio(blob) {
    var c = syncCfg();
    if (!c || !blob || !blob.size) return null;
    var type = blob.type || "audio/mp4";
    var name = "idea-" + uid() + (type.indexOf("mp4") >= 0 ? ".m4a" : ".webm");
    var ek = (DATA && DATA.enc) || "";
    var payload = blob;
    var headers = { "Filename": name, "Content-Type": type };
    var meta = null;
    if (ek && window.crypto && crypto.subtle) {
      try {
        var k = await crypto.subtle.importKey("raw", b64ToBytes(ek), { name: "AES-GCM" }, false, ["encrypt"]);
        var iv = crypto.getRandomValues(new Uint8Array(12));
        var ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, await blob.arrayBuffer());
        var ivb = b64FromBytes(iv);
        var sig = await hmacB64(JSON.stringify({ v: 2, kind: "audio", iv: ivb }), (DATA && DATA.sign) || "");
        meta = { v: 2, kind: "audio", iv: ivb, sig: sig };
        payload = new Blob([ct], { type: "application/octet-stream" });
        headers = { "Filename": name + ".enc", "Content-Type": "application/octet-stream", "X-Message": JSON.stringify(meta) };
      } catch (e) {
        payload = blob; meta = null;
        headers = { "Filename": name, "Content-Type": type };
      }
    }
    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        var r = await fetch(c.base + "/" + c.queue, { method: "PUT", headers: headers, body: payload });
        if (!r.ok) continue;
        var j = await r.json();
        if (!j || !j.attachment || !j.attachment.url) continue;
        var out = { url: j.attachment.url, id: j.id, size: j.attachment.size || payload.size };
        if (meta) { out.enc = true; out.iv = meta.iv; out.sig = meta.sig; }
        return out;
      } catch (e) { }
    }
    return null;
  }
  async function finishRecording() {
    var mb = document.getElementById("micbtn-top");
    if (mb) mb.classList.remove("rec");
    capStopVisible(false);
    if (capStream) { capStream.getTracks().forEach(function (t) { t.stop(); }); capStream = null; }
    var type = (capRec && capRec.mimeType) || "audio/mp4";
    var blob = new Blob(capChunks, { type: type });
    capChunks = [];
    capRec = null;
    setCapState("بيتأكد من الصوت…", "rec");
    capNote("");
    capRetry(false);
    var chk = await audioLooksReal(blob);
    if (!chk.ok) {
      capAudioFailed = true;
      setCapState("فشل — " + chk.why, "warn");
      capNote("مفيش حاجة اتبعتت للسيرفر. جرّب تسجل تاني، أو اكتب الفكرة تحت.");
      capRetry(true);
      capFocus();
      return;
    }
    setCapState("بيبعت…", "rec");
    capNote("الصوت " + Math.round(blob.size / 1024) + " كيلوبايت" + (chk.dur ? " · " + Math.round(chk.dur) + " ثانية" : ""));
    var up = await uploadAudio(blob);
    if (up) {
      await queueSimple("idea", { text: "(فكرة صوتية)", title: "فكرة صوتية", audio: up.url, audioType: type, audioEnc: up.enc ? true : null, audioIv: up.iv || null, audioSig: up.sig || null, source: "audio" });
      setCapState("وصلت ✓", "ok");
      capNote("السيرفر استلم الصوت — مرجع " + up.id + " · " + Math.round((up.size || blob.size) / 1024) + " كيلوبايت. هيتحول لكلام، والفكرة بتتكتب في سجلك لما المزامنة تشتغل.");
      capRetry(false);
      setTimeout(closeCapture, 2600);
    } else {
      capAudioFailed = true;
      setCapState("فشل الإرسال — مفيش حاجة وصلت", "warn");
      capNote("الصوت مش اترفع للسيرفر. جرّب تاني، أو اكتب الفكرة فوق.");
      capRetry(true);
      capFocus();
    }
  }

  /* ---------- voice idea ---------- */
  function micSvg() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "20"); svg.setAttribute("height", "20");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9"); svg.setAttribute("stroke-linecap", "round");
    var r1 = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    r1.setAttribute("x", "9"); r1.setAttribute("y", "3"); r1.setAttribute("width", "6"); r1.setAttribute("height", "11"); r1.setAttribute("rx", "3");
    var p2 = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p2.setAttribute("d", "M5 11a7 7 0 0 0 14 0M12 18v3");
    svg.appendChild(r1); svg.appendChild(p2);
    return svg;
  }
  function micFallbackTop(msg) {
    var box = document.getElementById("mic-top-fb");
    if (box) {
      box.hidden = false;
      var note = document.getElementById("mic-top-msg");
      if (!note) { note = el("p", "note", ""); note.id = "mic-top-msg"; box.appendChild(note); }
      note.textContent = msg || "";
      var i = document.getElementById("mic-top-text");
      if (i) i.focus();
    }
  }
  function micStart(btn, fb) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var fallback = fb || micFallback;
    if (!SR) { fallback("المتصفح ده مش بيدعم التسجيل بالصوت — اكتب الفكرة."); return; }
    var rec = new SR();
    rec.lang = "ar-EG";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    if (btn) { btn.classList.add("rec"); btn.disabled = true; }
    rec.onresult = function (ev) {
      var txt = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || "";
      if (txt.trim()) queueIdea(txt);
      else fallback("ماسمعتش حاجة — جرب تاني أو اكتبها.");
    };
    rec.onerror = function (ev) {
      var m = ev && ev.error === "not-allowed" ? "الميكروفون مقفول — افتح الصلاحية من المتصفح أو اكتب الفكرة." : "التسجيل وقف — اكتب الفكرة.";
      fallback(m);
    };
    rec.onend = function () { if (btn) { btn.classList.remove("rec"); btn.disabled = false; } };
    try { rec.start(); } catch (e) { fallback("التسجيل مش متاح دلوقتي — اكتب الفكرة."); }
  }
  function micFallback(msg) {
    var box = document.getElementById("mic-fallback");
    var btn = document.getElementById("micbtn");
    if (btn) { btn.classList.remove("rec"); btn.disabled = false; }
    if (box) {
      box.hidden = false;
      var note = document.getElementById("mic-msg");
      if (!note) { note = el("p", "note", ""); note.id = "mic-msg"; box.appendChild(note); }
      note.textContent = msg || "";
      var i = document.getElementById("mic-text");
      if (i) i.focus();
    }
  }

  /* ---------- add-task sheet ---------- */
  function buildSheet() {
    if (document.getElementById("sheet")) return;
    var sheet = el("div", "sheet");
    sheet.id = "sheet";
    sheet.hidden = true;
    var form = el("form", "sheet-card");
    form.id = "add-form";
    form.appendChild(el("h3", "", "مهمة جديدة"));

    var l1 = el("label", "", "العنوان");
    var i1 = document.createElement("input");
    i1.id = "f-title"; i1.required = true; i1.maxLength = 120; i1.placeholder = "اكتب المهمة";
    l1.appendChild(i1); form.appendChild(l1);

    var l2 = el("label", "", "المشروع");
    var sel = document.createElement("select");
    sel.id = "f-project";
    DATA.projects.forEach(function (p) {
      var o = document.createElement("option");
      o.value = p.id; o.textContent = p.name;
      sel.appendChild(o);
    });
    l2.appendChild(sel); form.appendChild(l2);

    var l3 = el("label", "", "الموعد (اختياري)");
    var i3 = document.createElement("input");
    i3.id = "f-due"; i3.type = "date";
    l3.appendChild(i3); form.appendChild(l3);

    var acts = el("div", "sheet-actions");
    var cancel = el("button", "", "إلغاء"); cancel.type = "button";
    cancel.addEventListener("click", closeSheet);
    var ok = el("button", "primary", "أضف"); ok.type = "submit";
    acts.appendChild(cancel); acts.appendChild(ok);
    form.appendChild(acts);

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var title = i1.value.trim();
      if (!title) { i1.focus(); return; }
      var project = sel.value, due = i3.value || null;
      closeSheet();
      i1.value = ""; i3.value = "";
      queueAdd(title, project, due);
    });

    sheet.appendChild(form);
    sheet.addEventListener("click", function (ev) { if (ev.target === sheet) closeSheet(); });
    document.body.appendChild(sheet);
  }
  function openSheet() {
    var sheet = document.getElementById("sheet");
    if (!sheet) return;
    if (state.projectFilter !== "all") document.getElementById("f-project").value = state.projectFilter;
    sheet.hidden = false;
    var t = document.getElementById("f-title");
    if (t) t.focus();
  }
  function closeSheet() {
    var sheet = document.getElementById("sheet");
    if (!sheet || sheet.hidden) return;
    if (reduceMotion()) { sheet.hidden = true; return; }
    sheet.classList.add("closing");
    setTimeout(function () { sheet.hidden = true; sheet.classList.remove("closing"); }, 170);
  }

  /* ---------- مشاريعي: portfolio ---------- */
  var PORT_GROUPS = [
    { id: "active", label: "بشتغل عليه" },
    { id: "client", label: "عميل حقيقي" },
    { id: "concept", label: "كونسبت" },
    { id: "linkedin", label: "شغل لينكد إن" }
  ];
  function domainOf(u) {
    try { return String(u).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""); } catch (e) { return ""; }
  }
  function renderPortfolio() {
    var host = $("#v-portfolio");
    if (!host) return;
    host.textContent = "";
    var items = (DATA && DATA.portfolio) || [];
    var h = el("div", "h-sec");
    h.appendChild(el("h2", "", "مشاريعي"));
    h.appendChild(el("span", "sub", n(items.length) + " موقع"));
    host.appendChild(h);
    host.appendChild(el("p", "p-note", "كل المواقع اللي بنيتها في مكان واحد. اضغط على الكارت يفتح الموقع."));
    PORT_GROUPS.forEach(function (g) {
      var list = items.filter(function (x) { return x.group === g.id; });
      var sec = el("div", "p-group");
      var gh = el("div", "p-gh");
      gh.appendChild(el("span", "p-gt", g.label));
      gh.appendChild(el("span", "p-gc", n(list.length)));
      sec.appendChild(gh);
      if (!list.length) {
        sec.appendChild(el("p", "p-empty", g.id === "linkedin"
          ? "لسه مفيش شغل لينكد إن محفوظ هنا — أول ما يبقى فيه أصل حقيقي هيظهر."
          : "مفيش حاجة في المجموعة دي."));
      }
      list.forEach(function (sp, i) {
        var a = document.createElement("a");
        a.className = "pcard";
        a.href = sp.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.style.setProperty("--i", i);
        paintAccent(a, sp.id);
        if (sp.ph) {
          var tile = el("div", "ptile");
          tile.appendChild(el("span", "ptile-n", sp.name));
          tile.appendChild(el("span", "ptile-s", "تصميم لسه شغال عليه"));
          a.appendChild(tile);
        } else {
          var im = document.createElement("img");
          im.className = "pshot"; im.src = sp.shot; im.alt = ""; im.loading = "lazy"; im.decoding = "async";
          a.appendChild(im);
        }
        var body = el("div", "pbody");
        var top = el("div", "ptop");
        top.appendChild(el("span", "pname", sp.name));
        top.appendChild(el("span", "pchip", sp.chip));
        body.appendChild(top);
        body.appendChild(el("div", "pdesc", sp.desc));
        if (sp.step && !sp.note) {
          var stp = el("div", "pstep");
          stp.appendChild(el("span", "pstep-k", "اللي بعده"));
          stp.appendChild(el("span", "pstep-t", sp.step));
          body.appendChild(stp);
        }
        if (sp.note) {
          var nt = el("div", "pnote");
          nt.appendChild(el("span", "pdot"));
          nt.appendChild(el("span", "", sp.note));
          body.appendChild(nt);
        }
        var foot = el("div", "pfoot");
        foot.appendChild(el("span", "pdom", domainOf(sp.url)));
        foot.appendChild(el("span", "popen", "افتح ↗"));
        body.appendChild(foot);
        a.appendChild(body);
        sec.appendChild(a);
      });
      host.appendChild(sec);
    });
  }

  /* ---------- المكتبة: saved links and ideas ---------- */
  var LIB_KEY = "vela.lib.v1";
  var libStore = { items: [], hidden: {} };
  try { var lj = JSON.parse(localStorage.getItem(LIB_KEY) || "null"); if (lj) { libStore.items = lj.items || []; libStore.hidden = lj.hidden || {}; } } catch (e) {}
  var libTag = "all", libQuery = "", libTimer = null, libBusy = false;
  var KIND_LABEL = { link: "لينك", idea: "فكرة", note: "ملاحظة" };
  function libSave() { try { localStorage.setItem(LIB_KEY, JSON.stringify(libStore)); } catch (e) {} }
  function libCfg() { var c = syncCfg(); return (c && c.library) ? c : null; }
  function libAll() {
    var seen = {}, out = [];
    ((DATA && DATA.library) || []).concat(libStore.items).forEach(function (x) {
      if (!x || !x.id || seen[x.id]) return;
      seen[x.id] = 1; out.push(x);
    });
    out.sort(function (a, b) { return (new Date(b.at || 0)) - (new Date(a.at || 0)); });
    return out;
  }
  function libVisible() { return libAll().filter(function (x) { return !libStore.hidden[x.id]; }); }
  function libTagList() {
    var seen = {}, out = [];
    ((DATA && DATA.library_tags) || []).forEach(function (t) { if (!seen[t]) { seen[t] = 1; out.push(t); } });
    libVisible().forEach(function (x) { var t = x.tag || "بدون"; if (!seen[t]) { seen[t] = 1; out.push(t); } });
    return out;
  }
  function renderLibrary() {
    var host = $("#v-library");
    if (!host) return;
    if (!host.dataset.built) {
      host.textContent = "";
      var h = el("div", "h-sec");
      h.appendChild(el("h2", "", "المكتبة"));
      var cnt = el("span", "sub", ""); cnt.id = "lib-count";
      h.appendChild(cnt);
      host.appendChild(h);
      host.appendChild(el("p", "p-note", "كل لينك وفكرة وملاحظة بعتها — في مكان واحد. اضغط على الكارت يفتح اللينك."));
      var f = el("div", "libfilter");
      var inp = document.createElement("input");
      inp.id = "lib-q"; inp.type = "search"; inp.placeholder = "دوّر باسم مشروع أو كلمة…";
      inp.setAttribute("aria-label", "فلتر المكتبة");
      inp.addEventListener("input", function () { libQuery = inp.value.trim(); libList(); });
      f.appendChild(inp);
      host.appendChild(f);
      var chips = el("div", "libchips"); chips.id = "lib-chips"; host.appendChild(chips);
      var list = el("div", "liblist"); list.id = "lib-list"; host.appendChild(list);
      host.dataset.built = "1";
    }
    libList();
  }
  function libList() {
    var list = $("#lib-list");
    if (!list) return;
    var chips = $("#lib-chips");
    var items = libVisible();
    if (chips) {
      chips.textContent = "";
      var all = el("button", "lchip" + (libTag === "all" ? " on" : ""), "الكل");
      all.type = "button";
      all.addEventListener("click", function () { libTag = "all"; libList(); });
      chips.appendChild(all);
      libTagList().forEach(function (t) {
        var b = el("button", "lchip" + (libTag === t ? " on" : ""), t);
        b.type = "button";
        b.addEventListener("click", function () { libTag = (libTag === t) ? "all" : t; libList(); });
        chips.appendChild(b);
      });
    }
    var q = libQuery.toLowerCase();
    var shown = items.filter(function (x) {
      if (libTag !== "all" && (x.tag || "بدون") !== libTag) return false;
      if (!q) return true;
      return [x.title, x.text, x.tag, x.url].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    var cnt = $("#lib-count");
    if (cnt) cnt.textContent = n(items.length) + " حاجة محفوظة";
    list.textContent = "";
    if (!shown.length) {
      var msg = "المكتبة فاضية لسه — أي لينك أو فكرة توصل هتظهر هنا لوحدها.";
      if (items.length && libTag === "لينكد إن") msg = "لسه مفيش ليستة — هتتجمّع لما نبدأ.";
      else if (items.length && libTag !== "all") msg = "مفيش حاجة تحت التاج ده لسه.";
      else if (items.length) msg = "مفيش حاجة بالاسم ده.";
      list.appendChild(el("p", "p-empty", msg));
      return;
    }
    shown.forEach(function (x, i) { list.appendChild(libCard(x, i)); });
  }
  function libCard(x, i) {
    var wrap = el("div", "litem");
    wrap.style.setProperty("--i", i);
    paintAccent(wrap, x.id);
    var main = x.url ? document.createElement("a") : el("div");
    if (x.url) { main.href = x.url; main.target = "_blank"; main.rel = "noopener noreferrer"; }
    main.className = "lmain";
    var top = el("div", "ltop");
    top.appendChild(el("span", "lkind " + (x.kind || "note"), KIND_LABEL[x.kind] || "ملاحظة"));
    if (x.tag) {
      var tb = el("button", "ltag", x.tag);
      tb.type = "button";
      tb.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        libTag = (libTag === x.tag) ? "all" : x.tag; libList();
      });
      top.appendChild(tb);
    }
    top.appendChild(el("span", "ldate", fmtWhen(x.at)));
    main.appendChild(top);
    main.appendChild(el("div", "ltitle", x.title || "بدون عنوان"));
    if (x.url) main.appendChild(el("div", "lsub", domainOf(x.url)));
    if (x.text) main.appendChild(el("div", "lsub", x.text));
    wrap.appendChild(main);
    var hide = el("button", "lhide", "إخفاء");
    hide.type = "button";
    hide.setAttribute("aria-label", "إخفاء من جهازي");
    hide.addEventListener("click", function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      libStore.hidden[x.id] = 1; libSave(); libList();
    });
    wrap.appendChild(hide);
    return wrap;
  }
  async function libPollNow() {
    var c = libCfg();
    if (!c || libBusy) return;
    libBusy = true;
    var got = false;
    try {
      var r = await fetch(c.base + "/" + c.library + "/json?poll=1&since=all", { cache: "no-store" });
      if (r.ok) {
        var txt = await r.text();
        txt.split("\n").forEach(function (line) {
          if (!line.trim()) return;
          var m; try { m = JSON.parse(line); } catch (e) { return; }
          if (m.event !== "message" || !m.message) return;
          var d; try { d = JSON.parse(m.message); } catch (e) { return; }
          if (!d || !d.id) return;
          if (!d.title && !d.text && !d.url) return;
          var known = libStore.items.some(function (x) { return x.id === d.id; });
          var inSnap = ((DATA && DATA.library) || []).some(function (x) { return x.id === d.id; });
          if (known || inSnap) return;
          libStore.items.push({
            id: String(d.id),
            at: d.at || new Date((m.time || 0) * 1000).toISOString(),
            kind: d.kind || "note",
            title: d.title || "",
            url: d.url || "",
            text: d.text || "",
            tag: d.tag || ""
          });
          got = true;
        });
      }
    } catch (e) {}
    libBusy = false;
    if (got) { libSave(); if (state.view === "library") libList(); updateStamp(); }
  }
  function libStartPoll() { libStopPoll(); libPollNow(); libTimer = setInterval(libPollNow, 15000); }
  function libStopPoll() { if (libTimer) { clearInterval(libTimer); libTimer = null; } }

  /* ---------- chat with me ---------- */
  var CHAT_KEY = "vela.chat.v1";
  var chatLog = [];
  try { chatLog = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]") || []; } catch (e) { chatLog = []; }
  var chatUrgent = false, chatTimer = null, chatBusy = false;

  function chatSave() { try { localStorage.setItem(CHAT_KEY, JSON.stringify(chatLog.slice(-80))); } catch (e) {} }
  function chatCfg() { var c = syncCfg(); return (c && c.reply) ? c : null; }
  function chatFind(id) { return chatLog.filter(function (m) { return m.id === id; })[0] || null; }
  function chatAction(id) { return actions.filter(function (a) { return a.id === id; })[0] || null; }
  function chatClock(iso) { try { return AR_T.format(new Date(iso)); } catch (e) { return ""; } }

  function chatMeta(m) {
    var a = chatAction(m.id);
    var st = a ? stateOf(a) : "sent";
    var when = chatClock(m.at);
    if (st === "failed") return { txt: "لسه ما اتبعتتش · " + when + " — هحاول تاني", cls: "fail" };
    if (st === "queued") return { txt: "في الطابور · " + when, cls: "pend" };
    if (m.replies && m.replies.length) return { txt: "اتبعت " + when + " · اترد عليه", cls: "done" };
    return { txt: "اتبعت " + when + " · مستني الرد", cls: "sent" };
  }

  function chatRender() {
    var log = $("#chat-log");
    if (!log) return;
    var hint = $("#chat-hint");
    if (hint) hint.textContent = navigator.onLine ? "الرد بيوصلك هنا أول ما يوصل." : "مفيش نت — الرسالة هتتبعت لوحدها أول ما النت يرجع.";
    log.textContent = "";
    if (!chatLog.length) {
      var e = el("div", "chat-empty");
      e.appendChild(el("p", "ce-t", "مفيش رسايل لسه."));
      e.appendChild(el("p", "ce-s", "اكتب سؤالك أو الحاجة اللي في دماغك، وأنا أرد عليك هنا."));
      log.appendChild(e);
      return;
    }
    chatLog.forEach(function (m) {
      var wrap = el("div", "cb");
      wrap.appendChild(el("div", "cb-t", m.text));
      if (m.urgent) wrap.appendChild(el("span", "cb-u", "عاجل"));
      var meta = chatMeta(m);
      wrap.appendChild(el("div", "cb-m " + meta.cls, meta.txt));
      log.appendChild(wrap);
      (m.replies || []).forEach(function (r) {
        var rw = el("div", "cb rep");
        rw.appendChild(el("div", "cb-t", r.text));
        var mk = document.createElement("img");
        mk.className = "cb-mark"; mk.src = "icons/star-96.png"; mk.alt = "";
        rw.appendChild(mk);
        log.appendChild(rw);
        var rm = el("div", "cb-m done");
        rm.style.alignSelf = "flex-end";
        rm.textContent = "الرد · " + chatClock(r.at);
        log.appendChild(rm);
      });
    });
    log.scrollTop = log.scrollHeight;
  }

  async function chatSend() {
    var ta = $("#chat-text");
    if (!ta) return;
    var t = (ta.value || "").trim();
    if (!t) { ta.focus(); return; }
    var a = { id: uid(), type: "chat", at: new Date().toISOString(), text: t, urgent: !!chatUrgent, source: "chat", sent: false };
    actions.push(a); saveActions();
    chatLog.push({ id: a.id, text: t, at: a.at, urgent: !!chatUrgent, replies: [] });
    chatSave();
    ta.value = ""; ta.style.height = "auto";
    chatUrgent = false; chatUrgentUI();
    chatRender(); updateStamp();
    try { await pushAction(a); } catch (e) {}
    chatRender(); updateStamp();
    chatPollNow();
  }

  async function chatPollNow() {
    var c = chatCfg();
    if (!c || chatBusy) return;
    chatBusy = true;
    var got = false;
    try {
      var r = await fetch(c.base + "/" + c.reply + "/json?poll=1&since=all", { cache: "no-store" });
      if (r.ok) {
        var txt = await r.text();
        var lines = txt.split("\n");
        for (var li = 0; li < lines.length; li++) {
          var line = lines[li];
          if (!line.trim()) continue;
          var m; try { m = JSON.parse(line); } catch (e) { continue; }
          if (m.event !== "message" || !m.message) continue;
          var d; try { d = JSON.parse(m.message); } catch (e) { continue; }
          d = await unsealReply(d);
          if (!d || !d.id || !d.text) continue;
          var msg = chatFind(d.id);
          if (!msg) continue;
          var at = d.at || new Date((m.time || 0) * 1000).toISOString();
          msg.replies = msg.replies || [];
          var dup = msg.replies.some(function (x) { return x.at === at && x.text === String(d.text); });
          if (dup) continue;
          msg.replies.push({ text: String(d.text), at: at });
          got = true;
        }
      }
    } catch (e) {}
    chatBusy = false;
    if (got) { chatSave(); chatRender(); updateStamp(); }
  }
  function chatStartPoll() { chatStopPoll(); chatPollNow(); chatTimer = setInterval(chatPollNow, 5000); }
  function chatStopPoll() { if (chatTimer) { clearInterval(chatTimer); chatTimer = null; } }

  function chatUrgentUI() {
    var b = $("#chat-urgent");
    if (!b) return;
    b.setAttribute("aria-pressed", chatUrgent ? "true" : "false");
    b.classList.toggle("on", chatUrgent);
  }

  function openChat() {
    var sheet = $("#chat");
    if (!sheet) return;
    sheet.hidden = false;
    chatRender();
    chatStartPoll();
    setTimeout(function () { var t = $("#chat-text"); if (t) t.focus(); }, 80);
  }
  function closeChat() {
    var sheet = $("#chat");
    if (!sheet || sheet.hidden) return;
    chatStopPoll();
    var t = $("#chat-text"); if (t) t.blur();
    if (reduceMotion()) { sheet.hidden = true; return; }
    sheet.classList.add("closing");
    setTimeout(function () { sheet.hidden = true; sheet.classList.remove("closing"); }, 170);
  }

  function buildChat() {
    var sheet = $("#chat");
    if (!sheet || sheet.dataset.wired) return;
    sheet.dataset.wired = "1";
    var open = $("#chat-open"); if (open) open.addEventListener("click", openChat);
    var x = $("#chat-close"); if (x) x.addEventListener("click", closeChat);
    sheet.addEventListener("click", function (ev) { if (ev.target === sheet) closeChat(); });
    var form = $("#chat-form");
    if (form) form.addEventListener("submit", function (ev) { ev.preventDefault(); chatSend(); });
    var ta = $("#chat-text");
    if (ta) {
      ta.addEventListener("input", function () {
        ta.style.height = "auto";
        ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
      });
      ta.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); chatSend(); }
      });
    }
    var u = $("#chat-urgent");
    if (u) u.addEventListener("click", function () { chatUrgent = !chatUrgent; chatUrgentUI(); });
    chatUrgentUI();
    chatRender();
  }

  /* ---------- boot / unlock ---------- */

  /* ---------- unlock on this device ---------- */
  var LS = { pw: "vela.pw.v1", cred: "vela.cred.v1", bio: "vela.bio.v1", rem: "vela.remember.v1" };
  var SS = "vela.sess.v1", SS_TTL = 12 * 3600 * 1000, IDLE_MS = 30 * 60 * 1000;
  function sessSave(pw) { try { sessionStorage.setItem(SS, JSON.stringify({ pw: pw, exp: Date.now() + SS_TTL })); } catch (e) {} }
  function sessGet() {
    try {
      var j = JSON.parse(sessionStorage.getItem(SS) || "null");
      if (j && j.exp > Date.now() && j.pw) return j.pw;
    } catch (e) {}
    return null;
  }
  function sessClear() { try { sessionStorage.removeItem(SS); } catch (e) {} }
  var idleTimer = null;
  function armIdle() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
      sessClear();
      if (document.hidden) return;
      DATA = null; pwMem = null;
      $("#app").hidden = true;
      $("#lock").hidden = false;
      renderLock();
      if (!deviceState().bio) showPwForm();
    }, IDLE_MS);
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function rand(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function b64e(buf) {
    var b = new Uint8Array(buf), out = "";
    for (var i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
    return btoa(out);
  }
  function b64b(str) {
    var bin = atob(str), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function bioSupported() {
    return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && window.isSecureContext);
  }
  function deviceState() {
    var pw = lsGet(LS.pw);
    return { bio: lsGet(LS.bio) === "1" && !!pw, rem: lsGet(LS.rem) === "1" && !!pw, hasKey: !!pw };
  }
  function setOffer(txt, kind) {
    var t = document.getElementById("offer-state");
    if (!t) return;
    t.textContent = txt || "";
    t.className = "offer-state" + (kind ? " " + kind : "");
  }
  async function bioEnroll() {
    if (!pwMem) { setOffer("افتح بكلمة السر الأول", "warn"); return; }
    if (!bioSupported()) { setOffer("المتصفح ده مش بيدعم البصمة", "warn"); return; }
    setOffer("بيسأل البصمة…", "rec");
    try {
      var cred = await navigator.credentials.create({
        publicKey: {
          challenge: rand(32),
          rp: { name: "Vela", id: location.hostname },
          user: { id: rand(16), name: "mahmoud", displayName: "Mahmoud" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
          timeout: 60000,
          attestation: "none"
        }
      });
      if (!cred || !cred.rawId) throw new Error("no-credential");
      lsSet(LS.cred, b64e(cred.rawId));
      lsSet(LS.pw, pwMem);
      lsSet(LS.bio, "1");
      setOffer("اتسجلت ✓ المرة الجاية افتح بالبصمة", "ok");
      setTimeout(hideOffer, 2200);
      renderLock();
    } catch (e) {
      var why = e && e.name === "NotAllowedError" ? "مرفوضة أو اتلغت — جرّب تاني"
        : e && e.name === "InvalidStateError" ? "البصمة متسجلة بالفعل على الجهاز"
        : "مش متاحة دلوقتي — كلمة السر شغالة عادي";
      setOffer(why, "warn");
    }
  }
  async function bioAssert() {
    var btn = document.getElementById("bio-btn");
    var setL = function (t, k) {
      var e = document.getElementById("bio-state");
      if (e) { e.textContent = t; e.className = "bio-state" + (k ? " " + k : ""); }
    };
    var credId = lsGet(LS.cred), pw = lsGet(LS.pw);
    if (!credId || !pw) { setL("مفيش بصمة متسجلة على الجهاز", "warn"); renderLock(); return; }
    if (!bioSupported()) { setL("المتصفح ده مش بيدعم البصمة — استخدم كلمة السر", "warn"); return; }
    if (btn) btn.disabled = true;
    setL("بيسأل البصمة…", "rec");
    try {
      var res = await navigator.credentials.get({
        publicKey: {
          challenge: rand(32),
          rpId: location.hostname,
          allowCredentials: [{ id: b64b(credId), type: "public-key" }],
          userVerification: "required",
          timeout: 60000
        }
      });
      if (!res) throw new Error("cancelled");
      setL("بيفتح…", "rec");
      pwMem = pw;
      sessSave(pw);
      DATA = await unlock(pw);
      showApp();
    } catch (e) {
      setL("البصمة ما نجحتش — اكتب كلمة السر", "warn");
      showPwForm();
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  function showPwForm() {
    var f = $("#unlock-form"), b = document.getElementById("bio-form");
    if (f) f.hidden = false;
    if (b) b.hidden = true;
    var i = $("#pw");
    if (i) { try { i.focus(); } catch (e) {} }
  }
  function renderLock() {
    var card = document.querySelector(".lock-card");
    if (!card) return;
    var bf = document.getElementById("bio-form");
    if (!bf) {
      bf = el("div", "bioform");
      bf.id = "bio-form";
      var b = el("button", "bio-btn", "افتح بالبصمة");
      b.type = "button";
      b.id = "bio-btn";
      b.addEventListener("click", bioAssert);
      var st = el("p", "bio-state", "");
      st.id = "bio-state";
      var alt = el("button", "bio-alt", "استخدم كلمة السر");
      alt.type = "button";
      alt.addEventListener("click", showPwForm);
      bf.appendChild(b); bf.appendChild(st); bf.appendChild(alt);
      var form = $("#unlock-form");
      card.insertBefore(bf, form ? form.nextSibling : null);
    }
    var d = deviceState();
    var f = $("#unlock-form");
    if (d.bio) {
      if (f) f.hidden = true;
      bf.hidden = false;
    } else {
      if (f) f.hidden = false;
      bf.hidden = true;
    }
  }
  function buildOffer() {
    if (document.getElementById("offer")) return;
    var box = el("div", "offer");
    box.id = "offer";
    box.appendChild(el("div", "offer-t", "تفتحش كلمة السر كل مرة؟"));
    var st = el("p", "offer-state", "");
    st.id = "offer-state";
    box.appendChild(st);
    var row = el("div", "offer-row");
    var b1 = el("button", "primary", "افتح بالبصمة");
    b1.type = "button";
    b1.id = "offer-bio";
    b1.addEventListener("click", bioEnroll);
    var b2 = el("button", "", "افتكرني على الجهاز");
    b2.type = "button";
    b2.id = "offer-rem";
    b2.addEventListener("click", function () {
      if (!pwMem) { setOffer("افتح بكلمة السر الأول", "warn"); return; }
      lsSet(LS.pw, pwMem);
      lsSet(LS.rem, "1");
      setOffer("اتسجلت ✓ الجهاز ده هيفتح على طول", "ok");
      setTimeout(hideOffer, 2000);
    });
    var b3 = el("button", "", "مش دلوقتي");
    b3.type = "button";
    b3.addEventListener("click", hideOffer);
    row.appendChild(b1); row.appendChild(b2); row.appendChild(b3);
    box.appendChild(row);
    box.appendChild(el("p", "note", "البصمة والمفتاح بيتخزنوا على الجهاز ده بس، مش على السيرفر. لو قفلت الجهاز أو مسحت بيانات المتصفح، ترجع لكلمة السر."));
    var app = $("#app");
    app.appendChild(box);
  }
  function deviceOffer() {
    buildOffer();
    var box = document.getElementById("offer");
    var d = deviceState();
    if (d.bio || d.rem) { box.hidden = true; return; }
    if (!bioSupported()) {
      var b = document.getElementById("offer-bio");
      if (b) b.hidden = true;
    }
    box.hidden = false;
  }
  function hideOffer() {
    var box = document.getElementById("offer");
    if (box) box.hidden = true;
  }
  function forgetDevice() {
    sessClear();
    lsDel(LS.pw); lsDel(LS.cred); lsDel(LS.bio); lsDel(LS.rem);
    DATA = null; pwMem = null;
    hideOffer();
    $("#app").hidden = true;
    $("#lock").hidden = false;
    renderLock();
    showPwForm();
    var e = document.getElementById("lock-err");
    if (e) { e.textContent = "امسحنا البصمة والمفتاح من الجهاز. كلمة السر هي اللي هتفتح."; e.hidden = false; }
  }
  async function deviceBoot() {
    renderLock();
    var sp = sessGet();
    if (sp) {
      try {
        pwMem = sp;
        DATA = await unlock(sp);
        showApp();
        return;
      } catch (e) { sessClear(); }
    }
    var d = deviceState();
    if (d.bio) return;                       // one button, he taps it
    if (d.rem && lsGet(LS.pw)) {
      var i = $("#pw");
      if (i) i.value = "بيفتح…";
      try {
        pwMem = lsGet(LS.pw);
        DATA = await unlock(pwMem);
        showApp();
        return;
      } catch (e) {
        lsDel(LS.pw); lsDel(LS.rem);
        if (i) i.value = "";
        showPwForm();
      }
    }
    var p = $("#pw");
    if (p) { try { p.focus(); } catch (e) {} }
  }

  function rerender() {
    if (!DATA) return;
    renderOverview(); renderTasks(); renderForget(); renderProjects(); renderFollowups(); renderIdeas(); renderActivity(); renderWeek();
    go(state.view);
  }

  async function deriveKey(pw) {
    var enc = new TextEncoder();
    var base = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64d(PAYLOAD.salt), iterations: PAYLOAD.it, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  }

  async function unlock(pw) {
    return decryptWith(PAYLOAD, pw);
  }

  async function decryptWith(payload, pw) {
    var enc = new TextEncoder();
    var base = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]);
    var key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64d(payload.salt), iterations: payload.it, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    var pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(payload.iv) }, key, b64d(payload.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  function showApp() {
    $("#boot").hidden = true;
    $("#lock").hidden = true;
    $("#app").hidden = false;
    buildNav();
    var stamp = "بيانات " + DATA.generated_label;
    $("#stamp-chip").textContent = stamp;
    $("#side-stamp").textContent = stamp + " — من " + DATA.sources;
    rerender();
    buildSheet();
    buildSearch();
    buildChat();
    startSync();
    checkNet();
    refreshSnapshot();
    deviceOffer();
    revealStart();
    armIdle();
    ["pointerdown", "keydown", "touchstart"].forEach(function (ev) {
      document.addEventListener(ev, armIdle, { passive: true });
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) checkNet(); });
  }

  function initLock() {
    var form = $("#unlock-form"), input = $("#pw"), err = $("#lock-err"), btn = $("#unlock-btn");
    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      err.hidden = true;
      if (!PAYLOAD) { err.textContent = "البيانات مش موجودة على السيرفر."; err.hidden = false; return; }
      btn.disabled = true; btn.textContent = "بيفتح…";
      try {
        pwMem = input.value;
        sessSave(input.value);
        DATA = await unlock(input.value);
        input.value = "";
        showApp();
      } catch (e) {
        await new Promise(function (r) { setTimeout(r, 700); });
        err.textContent = "كلمة السر غلط. جرب تاني.";
        err.hidden = false;
        input.value = "";
        input.focus();
      } finally {
        btn.disabled = false; btn.textContent = "افتح";
      }
    });
  }

  /* ---------- offline / stale ---------- */
  async function checkNet() {
    var chip = $("#stale-chip");
    var online = true;
    try {
      var r = await fetch("manifest.webmanifest", { method: "HEAD", cache: "no-store" });
      online = r.ok;
    } catch (e) { online = false; }
    if (!navigator.onLine) online = false;
    if (!online && DATA) {
      chip.textContent = "⚠️ النت مقطوع — بتشوف نسخة محفوظة من " + DATA.generated_label;
      chip.hidden = false;
    } else {
      chip.hidden = true;
    }
  }
  window.addEventListener("online", function () { checkNet(); refreshSnapshot(); });
  window.addEventListener("offline", checkNet);

  function boot() {
    $("#boot").hidden = true;
    $("#lock").hidden = false;
    initLock();
    var side = $("#side-nav");
    if (side && !document.getElementById("forget")) {
      var fb = el("button", "forget", "اقفل وامسح البصمة من الجهاز");
      fb.type = "button";
      fb.id = "forget";
      fb.addEventListener("click", forgetDevice);
      side.parentNode.insertBefore(fb, side.nextSibling);
    }
    $("#relock").addEventListener("click", function () {
      sessClear();
      DATA = null; pwMem = null;
      $("#app").hidden = true;
      $("#lock").hidden = false;
      renderLock();
      var d = deviceState();
      if (!d.bio) showPwForm();
    });
    deviceBoot();
    checkNet();
    setTimeout(checkNet, 4000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
