/* VELA HQ — data, crypto, sync and state. Reads the dashboard payload, writes through the dashboard queue. */
import { createOffice } from './office.js';

/* ============ i18n ============ */
const DICT = {
  ar: {
    hq: 'المقر', office: 'المقر', team: 'الفريق', tasks: 'المهام', leads: 'العملاء', depts: 'الأقسام', settings: 'الإعدادات',
    board2d: 'لوحة 2D', view3d: 'المقر 3D', dash: 'الداشبورد', exportXls: 'تصدير Excel', close: 'اقفل',
    late: 'متأخر', today: 'النهاردة', waitingYou: 'مهام مستنية قرارك', open: 'مفتوح', done: 'خلصت',
    new: 'جديدة', active: 'قيد التنفيذ', review: 'بانتظار المراجعة', completed: 'مكتملة',
    addTask: 'مهمة جديدة', addPerson: 'إضافة شخص', addDept: 'إضافة قسم',
    title: 'العنوان', project: 'المشروع', owner: 'المسؤول', due: 'الموعد', state: 'الحالة', output: 'المخرج المطلوب',
    save: 'حفظ', cancel: 'إلغاء', send: 'ابعت', noDue: 'من غير موعد',
    myTasks: 'المهام الحالية', lastUpdate: 'آخر تحديث', workload: 'التحميل', resp: 'المسؤوليات',
    fromDashboard: 'من الداشبورد', localOnly: 'محلي', demo: 'تجريبي',
    handoff: 'تسليم لقسم تاني', handoffFrom: 'سلّمها', handoffWhat: 'إيه اللي اتسلّم', handoffNext: 'الخطوة الجاية على مين',
    moveReview: 'انقلها للمراجعة', complete: 'خلّصها', reopen: 'رجّعها',
    integrations: 'التكاملات', notConnected: 'مش متصل', caseStudy: 'حوّلها كيس ستادي', copy: 'انسخ',
    clients: 'العملاء المحتملون', stage: 'المرحلة', lastContact: 'آخر تواصل', nextStep: 'الإجراء التالي', nextWhen: 'معاده',
    nothingHere: 'مفيش حاجة هنا.', loading: 'بيحمّل…',
    bioOpen: 'افتح بالبصمة', bioUsePw: 'استخدم كلمة السر', bioAsking: 'بيسأل البصمة…',
    bioOpening: 'بيفتح…', bioFailed: 'البصمة ما نجحتش — اكتب كلمة السر',
    bioNone: 'مفيش بصمة متسجلة على الجهاز', bioNoSupport: 'المتصفح ده مش بيدعم البصمة — استخدم كلمة السر',
    bioOfferT: 'تفتحش كلمة السر كل مرة؟', bioOfferNote: 'البصمة والمفتاح بيتخزنوا على الجهاز ده بس، مش على السيرفر. لو قفلت الجهاز أو مسحت بيانات المتصفح، ترجع لكلمة السر.',
    bioNotNow: 'مش دلوقتي', bioEnrolled: 'اتسجلت ✓ المرة الجاية افتح بالبصمة', bioNeedPw: 'افتح بكلمة السر الأول',
    bioRejected: 'مرفوضة أو اتلغت — جرّب تاني', bioAlready: 'البصمة متسجلة بالفعل على الجهاز', bioUnavailable: 'مش متاحة دلوقتي — كلمة السر شغالة عادي',
    savedLocal: 'اتحفظ على الجهاز', queued: 'في طابور المزامنة', applied: 'اتسجل في الداشبورد',
    unassigned: 'مش متحدد', suggested: 'مقترح', assignNow: 'تعيين',
    updateQueued: 'اتحفظ — في طابور المزامنة', updateFailed: 'فشل حفظ التعديل — رجع زي ما كان',
    ownerWiredHint: 'المسؤول جاي من بيانات الداشبورد. أي تغيير هنا بيتبعت عليها update على طول.',
    passwordWrong: 'كلمة السر غلط', refresh: 'تحديث البيانات', reset: 'رجّع الكاميرا',
    zone: 'قسم', people: 'أشخاص', tasksOpen: 'مهمة مفتوحة',
    dirYou: 'مستني ردك', dirThem: 'مستني ردهم',
    noData: 'مفيش بيانات من الداشبورد لسه.', demoNote: 'بيانات تجريبية معلّمة — اتمسح من الداشبورد.',
    addTaskHint: 'بتتبعت لطابور الداشبورد الحقيقي (add).', localHint: 'ده بيتحفظ على الجهاز بس لحد ما الداشبورد يبقى فيه الحقل ده.',
    all: 'الكل', overdueF: 'متأخر', todayF: 'النهاردة', reviewF: 'مراجعة',
    exportDone: 'الملف نزل', name: 'الاسم', role: 'المسمى', availability: 'التوفر',
    available: 'متاح', busy: 'مشغول', out: 'برا المقر', deptName: 'اسم القسم', color: 'اللون',
    stamp: 'بيانات', queue: 'في الطابور'
  },
  en: {
    hq: 'HQ', office: 'Office', team: 'Team', tasks: 'Tasks', leads: 'Leads', depts: 'Departments', settings: 'Settings',
    board2d: '2D board', view3d: '3D HQ', dash: 'Dashboard', exportXls: 'Export Excel', close: 'Close',
    late: 'Overdue', today: 'Today', waitingYou: 'Tasks waiting on you', open: 'Open', done: 'Done',
    new: 'New', active: 'In progress', review: 'Waiting review', completed: 'Completed',
    addTask: 'New task', addPerson: 'Add person', addDept: 'Add department',
    title: 'Title', project: 'Project', owner: 'Owner', due: 'Due', state: 'State', output: 'Required output',
    save: 'Save', cancel: 'Cancel', send: 'Send', noDue: 'No due date',
    myTasks: 'Current tasks', lastUpdate: 'Last update', workload: 'Workload', resp: 'Responsibilities',
    fromDashboard: 'From dashboard', localOnly: 'Local', demo: 'Demo',
    handoff: 'Hand off', handoffFrom: 'Handed off by', handoffWhat: 'What was delivered', handoffNext: 'Next step on',
    moveReview: 'Move to review', complete: 'Complete', reopen: 'Reopen',
    integrations: 'Integrations', notConnected: 'Not connected', caseStudy: 'Make case study', copy: 'Copy',
    clients: 'Leads', stage: 'Stage', lastContact: 'Last contact', nextStep: 'Next action', nextWhen: 'Due',
    nothingHere: 'Nothing here.', loading: 'Loading…',
    bioOpen: 'Open with fingerprint', bioUsePw: 'Use password', bioAsking: 'Waiting for your fingerprint…',
    bioOpening: 'Opening…', bioFailed: 'Fingerprint did not work — type the password',
    bioNone: 'No fingerprint enrolled on this device', bioNoSupport: 'This browser has no fingerprint support — use the password',
    bioOfferT: 'Stop typing the password every time?', bioOfferNote: 'The fingerprint and key stay on this device only, never on the server. If you reset the device or clear browser data, the password still works.',
    bioNotNow: 'Not now', bioEnrolled: 'Enrolled ✓ next time open with your fingerprint', bioNeedPw: 'Unlock with the password first',
    bioRejected: 'Rejected or cancelled — try again', bioAlready: 'Already enrolled on this device', bioUnavailable: 'Not available right now — the password still works',
    savedLocal: 'Saved on this device', queued: 'Queued for sync', applied: 'Recorded in dashboard',
    unassigned: 'Unassigned', suggested: 'Suggested', assignNow: 'Assign',
    updateQueued: 'Saved — queued for sync', updateFailed: 'Update failed — reverted',
    ownerWiredHint: 'The owner comes from the dashboard data. Any change here is sent as an update right away.',
    passwordWrong: 'Wrong password', refresh: 'Refresh data', reset: 'Reset camera',
    zone: 'Zone', people: 'people', tasksOpen: 'open tasks',
    dirYou: 'Waiting on you', dirThem: 'Waiting on them',
    noData: 'No dashboard data yet.', demoNote: 'Marked demo data — cleared from the dashboard.',
    addTaskHint: 'Sent to the real dashboard queue (add).', localHint: 'Saved on this device only until the dashboard has this field.',
    all: 'All', overdueF: 'Overdue', todayF: 'Today', reviewF: 'Review',
    exportDone: 'File downloaded', name: 'Name', role: 'Role', availability: 'Availability',
    available: 'Available', busy: 'Busy', out: 'Out', deptName: 'Department name', color: 'Colour',
    stamp: 'Data', queue: 'queued'
  }
};
let lang = 'ar';
const t = k => (DICT[lang] && DICT[lang][k]) || DICT.ar[k] || k;
const tr = k => (DICT[lang] && DICT[lang][k]) || DICT.ar[k] || k;

/* ============ storage keys (dashboard keys are read-only for us except the queue) ============ */
const SS = 'vela.sess.v1', SS_TTL = 12 * 3600 * 1000;
const ACT_KEY = 'vela.actions.v1';
const LOCAL_KEY = 'vela.hq.v1';

const BASE_PEOPLE = [
  {
    id: 'mahmoud', dept: 'vela', color: '#c9a227', status: 'busy',
    name: { ar: 'محمود عاطف', en: 'Mahmoud Atef' },
    role: { ar: 'المؤسس والمدير الإبداعي', en: 'Founder & Creative Director' },
    resp: {
      ar: ['الاتجاه والاستراتيجية', 'العلاقات والمبيعات', 'الموافقة النهائية على كل حاجة بتطلع'],
      en: ['Direction and strategy', 'Relationships and sales', 'Final approval on everything that ships']
    }
  },
  {
    id: 'karim', dept: 'costi', color: '#b8445e', status: 'available',
    name: { ar: 'كريم', en: 'Karim' },
    role: { ar: 'مصمم جرافيك وسينيور فيجوال', en: 'Senior Graphic / Visual Designer' },
    resp: {
      ar: ['الهوية والتصميم البصري', 'محتوى السوشيال', 'الموشن والبوسترات'],
      en: ['Identity and visual design', 'Social content', 'Motion and posters']
    }
  },
  {
    id: 'instinct', dept: 'all', color: '#7fa8c9', status: 'ai', ai: true,
    name: { ar: 'Instinct', en: 'Instinct' },
    role: { ar: 'مساعد محمود — Operations & Follow-through (AI)', en: 'Operations & Follow-through — AI assistant' },
    resp: {
      ar: ['متابعة المهام والتذكيرات', 'كتابة المحتوى والردود', 'البحث والتجهيز', 'تقفيل الحلقات الناقصة'],
      en: ['Task follow-through and reminders', 'Content and reply drafts', 'Research and preparation', 'Closing open loops']
    },
    ships: {
      ar: ['تذكيرات', 'مسودات', 'أبحاث', 'متابعات'],
      en: ['Reminders', 'Drafts', 'Research', 'Follow-ups']
    }
  },
  {
    id: 'claude', dept: 'all', color: '#d9a066', status: 'ai', ai: true,
    aliases: ['كلود', 'Claude'],
    name: { ar: 'كلود', en: 'Claude' },
    role: { ar: 'مساعد AI — كتابة وتحليل (متصل)', en: 'AI assistant — writing and analysis' },
    resp: {
      ar: ['صياغة ومراجعة النصوص', 'تحليل الملفات والبيانات', 'تجهيز المسودات'],
      en: ['Drafting and reviewing text', 'Reading files and data', 'Preparing drafts']
    }
  },
  {
    id: 'chatgpt', dept: 'all', color: '#6fbf9b', status: 'ai', ai: true,
    aliases: ['ChatGPT', 'شات جي بي تي'],
    name: { ar: 'ChatGPT', en: 'ChatGPT' },
    role: { ar: 'مساعد AI — أفكار وبحث (متصل)', en: 'AI assistant — ideas and research' },
    resp: {
      ar: ['أفكار وسكربتات', 'بحث سريع', 'حلول تقنية'],
      en: ['Ideas and scripts', 'Quick research', 'Technical answers']
    }
  },
  {
    id: 'ali', dept: 'nexus', color: '#c9ced8', status: 'available',
    name: { ar: 'علي', en: 'Ali' },
    role: { ar: 'مطوّر ويب', en: 'Web Developer' },
    resp: {
      ar: ['بناء المواقع وتنفيذها', 'Framer والكود المخصص', 'الربط والاختبار'],
      en: ['Building and shipping sites', 'Framer and custom code', 'Wiring and testing']
    }
  }
];

const BASE_DEPTS = [
  { id: 'vela', color: '#c9a227', name: { ar: 'VELA', en: 'VELA' }, match: /vela|فيلا/i },
  { id: 'costi', color: '#7a1f35', name: { ar: 'Costi Cost', en: 'Costi Cost' }, match: /costi|كوستي/i },
  { id: 'nexus', color: '#c9ced8', name: { ar: 'NEXUS', en: 'NEXUS' }, match: /nexus|نيكسوس/i }
];

const INTEGRATIONS = [
  { id: 'gmail', name: 'Gmail', note: { ar: 'matef99vela@gmail.com', en: 'matef99vela@gmail.com' } },
  { id: 'framer', name: 'Framer', note: { ar: 'بناء المواقع', en: 'Site builds' } },
  { id: 'gumroad', name: 'Gumroad', note: { ar: 'Costi Cost', en: 'Costi Cost' } },
  { id: 'instagram', name: 'Instagram', note: { ar: 'velastudio_agency', en: 'velastudio_agency' } },
  { id: 'linkedin', name: 'LinkedIn', note: { ar: 'VELA Studio', en: 'VELA Studio' } },
  { id: 'behance', name: 'Behance', note: { ar: 'بورتفوليو', en: 'Portfolio' } }
];

/* ============ tiny helpers ============ */
const $ = (s, r = document) => r.querySelector(s);
const enc = new TextEncoder(), dec = new TextDecoder();
function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}
function b64d(s) {
  const bin = atob(String(s)), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
function b64f(arr) {
  let bin = '';
  const a = new Uint8Array(arr);
  for (let i = 0; i < a.length; i++) bin += String.fromCharCode(a[i]);
  return btoa(bin);
}
function uid() {
  const a = new Uint8Array(9); crypto.getRandomValues(a);
  return Array.from(a).map(x => ('0' + x.toString(16)).slice(-2)).join('');
}
const now = () => Date.now();
const DAY = 86400000;
function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return '—';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB',
      { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
  } catch (e) { return dt.toISOString().slice(0, 10); }
}
function daysFrom(d) {
  if (!d) return 0;
  return Math.max(0, Math.floor((now() - new Date(d).getTime()) / DAY));
}

/* ============ crypto ============ */
async function deriveKey(payload, pw) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64d(payload.salt), iterations: payload.it, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
async function decryptPayload(payload, pw) {
  const key = await deriveKey(payload, pw);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(payload.iv) }, key, b64d(payload.ct));
  return JSON.parse(dec.decode(pt));
}

/* ============ local store (device only) ============ */
let local = {
  stage: {}, handoffs: [], people: [], depts: [], assign: {}, leads: {}, cases: [], patch: {},
  prefs: { lang: 'ar', view: '3d' }
};
function loadLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const j = JSON.parse(raw);
      local = Object.assign(local, j);
      local.prefs = Object.assign({ lang: 'ar', view: '3d' }, local.prefs || {});
    }
  } catch (e) { /* fresh */ }
}
function saveLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(local)); return true; }
  catch (e) { return false; }
}

/* ============ session ============ */
function readSession() {
  try {
    const j = JSON.parse(sessionStorage.getItem(SS) || 'null');
    if (j && j.pw && j.exp && j.exp > now()) return j;
  } catch (e) { /* none */ }
  return null;
}
function saveSession(pw) {
  try { sessionStorage.setItem(SS, JSON.stringify({ pw, exp: now() + SS_TTL })); } catch (e) { /* ignore */ }
}

/* ============ fingerprint (the dashboard's own enrollment, same origin) ============
   index.html and hq.html share localStorage, so the credential enrolled on the
   dashboard opens the office too: vela.pw.v1 (the password it unlocks with),
   vela.cred.v1 (the credential id), vela.bio.v1 === '1'. Nothing is re-enrolled. */
const LSK = { pw: 'vela.pw.v1', cred: 'vela.cred.v1', bio: 'vela.bio.v1' };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
const b64e = buf => { const b = new Uint8Array(buf); let o = ''; for (let i = 0; i < b.length; i++) o += String.fromCharCode(b[i]); return btoa(o); };
const b64b = str => { const bin = atob(str); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
const randBytes = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
function bioSupported() {
  return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && window.isSecureContext);
}
function bioEnrolled() { return lsGet(LSK.bio) === '1' && !!lsGet(LSK.pw); }
function setBioState(txt, kind) {
  const e = $('#bio-state');
  if (e) { e.textContent = txt || ''; e.className = 'bio-state' + (kind ? ' ' + kind : ''); }
}
function showBioForm() {
  const f = $('#unlock-form'), b = $('#bio-form');
  if (f) f.hidden = true;
  if (b) b.hidden = false;
}
function showPwForm() {
  const f = $('#unlock-form'), b = $('#bio-form');
  if (f) f.hidden = false;
  if (b) b.hidden = true;
  const i = $('#pw');
  if (i) { try { i.focus(); } catch (e) { /* ignore */ } }
}
/* one button on the lock when a fingerprint is already enrolled here */
/* fingerprint failed: keep the reason on screen and put the password form under it */
function showPwFormWithBio(msg) {
  setBioState(msg, 'warn');
  const f = $('#unlock-form'), a = $('#bio-alt'), i = $('#pw');
  if (f) f.hidden = false;
  if (a) a.hidden = true;
  if (i) { try { i.focus(); } catch (e) { /* ignore */ } }
}
function renderLockBio() {
  const b = $('#bio-form');
  if (!b) return;
  if (bioEnrolled() && bioSupported()) showBioForm();
  else showPwForm();
}
async function bioUnlock(pw) {
  DATA = await decryptPayload(self.VELA_PAYLOAD, pw);
  pwMem = pw;
  saveSession(pw);
  showApp();
}
async function bioAssert() {
  const btn = $('#bio-btn');
  const credId = lsGet(LSK.cred), pw = lsGet(LSK.pw);
  if (!credId || !pw) { showPwFormWithBio(t('bioNone')); return; }
  if (!bioSupported()) { showPwFormWithBio(t('bioNoSupport')); return; }
  if (btn) btn.disabled = true;
  setBioState(t('bioAsking'), 'rec');
  try {
    const res = await navigator.credentials.get({
      publicKey: {
        challenge: randBytes(32),
        rpId: location.hostname,
        allowCredentials: [{ id: b64b(credId), type: 'public-key' }],
        userVerification: 'required',
        timeout: 60000
      }
    });
    if (!res) throw new Error('cancelled');
    setBioState(t('bioOpening'), 'rec');
    await bioUnlock(pw);
  } catch (e) {
    showPwFormWithBio(t('bioFailed'));
  } finally {
    if (btn) btn.disabled = false;
  }
}
function setOfferState(txt, kind) {
  const e = $('#offer-state');
  if (e) { e.textContent = txt || ''; e.className = 'offer-state' + (kind ? ' ' + kind : ''); }
}
function hideBioOffer() { const o = $('#bio-offer'); if (o) o.hidden = true; }
async function bioEnroll() {
  if (!pwMem) { setOfferState(t('bioNeedPw'), 'warn'); return; }
  if (!bioSupported()) { setOfferState(t('bioNoSupport'), 'warn'); return; }
  setOfferState(t('bioAsking'), 'rec');
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: randBytes(32),
        rp: { name: 'Vela', id: location.hostname },
        user: { id: randBytes(16), name: 'mahmoud', displayName: 'Mahmoud' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60000,
        attestation: 'none'
      }
    });
    if (!cred || !cred.rawId) throw new Error('no-credential');
    lsSet(LSK.cred, b64e(cred.rawId));
    lsSet(LSK.pw, pwMem);
    lsSet(LSK.bio, '1');
    setOfferState(t('bioEnrolled'), 'ok');
    setTimeout(hideBioOffer, 2200);
  } catch (e) {
    const why = e && e.name === 'NotAllowedError' ? t('bioRejected')
      : e && e.name === 'InvalidStateError' ? t('bioAlready')
      : t('bioUnavailable');
    setOfferState(why, 'warn');
  }
}
/* after a password unlock: offer the fingerprint once, exactly like the dashboard */
function offerBioOnce() {
  const box = $('#bio-offer');
  if (!box) return;
  if (bioEnrolled() || !bioSupported()) { box.hidden = true; return; }
  const tt = $('#offer-t'), nt = $('#offer-note'), pb = $('#offer-bio'), sk = $('#offer-skip');
  if (tt) tt.textContent = t('bioOfferT');
  if (nt) nt.textContent = t('bioOfferNote');
  if (pb) pb.textContent = t('bioOpen');
  if (sk) sk.textContent = t('bioNotNow');
  box.hidden = false;
}

/* ============ sync (same queue the dashboard uses) ============ */
let actions = [];
try { actions = JSON.parse(localStorage.getItem(ACT_KEY) || '[]') || []; } catch (e) { actions = []; }
const saveActions = () => { try { localStorage.setItem(ACT_KEY, JSON.stringify(actions)); } catch (e) { /* ignore */ } };
let remote = {}, remoteClosed = {};

function canonicalOf(o) {
  const keys = Object.keys(o).filter(k => k !== 'sig').sort();
  const m = {};
  keys.forEach(k => { m[k] = o[k]; });
  return JSON.stringify(m);
}
async function hmacB64(text, keyB64) {
  if (!keyB64 || !crypto.subtle) return '';
  try {
    const k = await crypto.subtle.importKey('raw', b64d(keyB64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', k, enc.encode(text));
    return b64f(mac);
  } catch (e) { return ''; }
}
async function sealBody(o) {
  o.n = uid();
  const ek = (DATA && DATA.enc) || '';
  if (!ek || !crypto.subtle) { o.sig = await hmacB64(canonicalOf(o), (DATA && DATA.sign) || ''); return o; }
  const k = await crypto.subtle.importKey('raw', b64d(ek), { name: 'AES-GCM' }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(o))));
  const env = { v: 2, iv: b64f(iv), e: b64f(ct) };
  env.sig = await hmacB64(JSON.stringify({ v: env.v, iv: env.iv, e: env.e }), (DATA && DATA.sign) || '');
  return env;
}
function bodyOf(a) {
  const o = { id: a.id, type: a.type, at: a.at, auth: (DATA && DATA.auth) || '' };
  ['title', 'project', 'due', 'task', 'followup', 'until', 'text', 'source', 'urgent',
    'owner', 'stage', 'state'].forEach(k => {
    if (!(k in a) || a[k] === undefined) return;
    if ((a[k] === null || a[k] === '') && !['owner', 'stage', 'state'].includes(k)) return;
    o[k] = a[k];
  });
  return o;
}
function stateOfAction(a) {
  const r = remote[a.id];
  if (r && r.status === 'applied') return 'applied';
  if (r && r.status === 'failed') return 'failed';
  return a.sent ? 'sent' : 'queued';
}
async function pushAction(a) {
  const c = DATA && DATA.sync;
  if (!c) { a.error = 'no sync config'; saveActions(); return; }
  if (!navigator.onLine) { a.sent = false; a.error = 'offline'; saveActions(); return; }
  try {
    const r = await fetch(c.base + '/' + c.queue, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await sealBody(bodyOf(a)))
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    a.sent = true; a.error = null;
  } catch (e) { a.sent = false; a.error = String(e.message || e); }
  saveActions();
}
async function pullStatus() {
  const c = DATA && DATA.sync;
  if (!c) return false;
  let changed = false;
  try {
    const r = await fetch(c.base + '/' + c.status + '/json?poll=1&since=all', { cache: 'no-store' });
    if (r.ok) {
      const txt = await r.text();
      txt.split('\n').forEach(line => {
        if (!line.trim()) return;
        try {
          const m = JSON.parse(line);
          if (m.event !== 'message' || !m.message) return;
          const d = JSON.parse(m.message);
          if (d && d.id) {
            remote[d.id] = d;
            if (d.status === 'applied' && d.task) {
              const ac = actions.find(x => x.id === d.id);
              if (d.kind === 'close' || (!d.kind && ac && ac.type === 'close')) remoteClosed[d.task] = true;
            }
            if (d.status === 'failed') {
              const a = actions.find(x => x.id === d.id);
              if (a && a.type === 'update' && a.task) {
                delete (local.assign || {})[a.task];
                delete (local.stage || {})[a.task];
                saveLocal(); renderAll(); refreshSheet();
                toast(tr('updateFailed'), true);
              }
            }
            changed = true;
          }
        } catch (e) { /* skip line */ }
      });
    }
  } catch (e) { /* offline */ }
  return changed;
}

function queueAction(a) {
  actions.push(a); saveActions(); renderAll();
  return pushAction(a).then(() => renderAll());
}
const queueAdd = (title, project, due) =>
  queueAction({ id: uid(), type: 'add', title, project, due: due || null, at: new Date().toISOString(), sent: false });
const queueChat = text =>
  queueAction({ id: uid(), type: 'chat', text, at: new Date().toISOString(), sent: false });
const queueClose = taskId => {
  const dup = actions.find(a => a.type === 'close' && a.task === taskId && stateOfAction(a) !== 'failed');
  if (dup) return Promise.resolve();
  return queueAction({ id: uid(), type: 'close', task: taskId, at: new Date().toISOString(), sent: false });
};
/* owner / stage / due changes: show the change now, send `update` at once, and
   put it back with a clear error if the send fails. */
async function commitUpdate(taskId, patch) {
  const prevAssign = (local.assign || {})[taskId];
  const prevStage = (local.stage || {})[taskId];
  if ('owner' in patch) {
    local.assign = local.assign || {};
    if (patch.owner) local.assign[taskId] = patch.owner; else delete local.assign[taskId];
  }
  if (patch.stage) { local.stage = local.stage || {}; local.stage[taskId] = { stage: patch.stage, at: new Date().toISOString() }; }
  saveLocal(); renderAll(); refreshSheet();
  const a = Object.assign({ id: uid(), type: 'update', task: taskId, at: new Date().toISOString(), sent: false }, patch);
  await queueAction(a);
  const st = stateOfAction(a);
  if (st === 'failed' || !a.sent) {
    if ('owner' in patch) {
      local.assign = local.assign || {};
      if (prevAssign) local.assign[taskId] = prevAssign; else delete local.assign[taskId];
    }
    if (patch.stage) {
      if (prevStage) local.stage[taskId] = prevStage; else delete local.stage[taskId];
    }
    saveLocal(); renderAll(); refreshSheet();
    toast(tr('updateFailed'), true);
    return false;
  }
  if ('owner' in patch && patch.owner) ackPerson(patch.owner, 'تمام');
  toast(tr('updateQueued'));
  return true;
}
const queueFollowup = (fid, kind) =>
  queueAction({ id: uid(), type: kind, followup: fid, at: new Date().toISOString(), sent: false });

/* ============ app state ============ */
let DATA = null;
let office = null;
const ui = { view: '3d', filter: 'all', project: 'all', dept: 'all' };

function peopleList() {
  const custom = (local.people || []).map(p => ({
    id: p.id, dept: p.dept || 'vela', color: p.color || '#c9a227', status: p.status || 'available',
    name: { ar: p.name, en: p.name }, role: { ar: p.role, en: p.role },
    resp: { ar: p.resp || [], en: p.resp || [] }, custom: true
  }));
  const fromData = (((DATA && DATA.people) || [])).map(p => ({
    id: p.id, dept: p.dept || 'all', color: p.color || '#c9a227', status: p.status || 'available', ai: !!p.ai,
    name: { ar: p.name, en: p.name }, role: { ar: p.role || '', en: p.role || '' },
    resp: { ar: p.resp || [], en: p.resp || [] }, custom: false
  }));
  const seen = new Set(BASE_PEOPLE.map(p => p.id));
  const extra = [];
  for (const p of fromData.concat(custom)) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    extra.push(p);
  }
  return BASE_PEOPLE.concat(extra);
}
/* projects that belong to no brand of the user's own: they get their own group
   so the department numbers add up to the office total instead of looking short */
const CLIENT_DEPT = {
  id: 'clients', color: '#5b6472', virtual: true,
  name: { ar: 'مشاريع العملاء', en: 'Client projects' }
};
const isBrandProject = p => BASE_DEPTS.some(d => d.match &&
  (d.match.test(String(p.id || '')) || d.match.test(String(p.name || ''))));
function clientProjects() {
  return (((DATA && DATA.projects) || [])).filter(p => !isBrandProject(p));
}
function deptList() {
  const list = BASE_DEPTS.concat((local.depts || []).map(d => ({
    id: d.id, color: d.color || '#c9a227', name: { ar: d.name, en: d.name }, custom: true
  })));
  if (clientProjects().length) list.push(CLIENT_DEPT);
  return list;
}
function pname(id) {
  const p = ((DATA && DATA.projects) || []).find(x => x.id === id);
  return p ? p.name : (id || '—');
}
/* A brand can own several projects ("VELA — لينكدإن والعملاء", "VELA — إنستجرام").
   Match every project whose id or name carries the brand, not just the first one. */
function projectsOfDept(deptId) {
  const d = deptList().find(x => x.id === deptId);
  const projects = (DATA && DATA.projects) || [];
  if (!d) return [];
  if (d.virtual) return clientProjects();
  const test = d.match
    ? p => d.match.test(String(p.id || '')) || d.match.test(String(p.name || ''))
    : p => String(p.name || '').toLowerCase().includes(String(d.name.ar).toLowerCase());
  return projects.filter(test);
}
function projectOfDept(deptId) {
  const list = projectsOfDept(deptId);
  if (!list.length) return null;
  const d = deptList().find(x => x.id === deptId);
  const exact = d && list.find(p => String(p.name).trim().toLowerCase() === String(d.name.ar).trim().toLowerCase());
  return exact || list[0];
}
function isDone(t) {
  if (!t) return false;
  if (t.state === 'done') return true;
  if (remoteClosed[t.id]) return true;
  const ca = actions.find(a => a.type === 'close' && a.task === t.id && stateOfAction(a) !== 'failed');
  return !!(ca && stateOfAction(ca) === 'applied');
}
function stageOf(id) { return (local.stage || {})[id] || null; }
function bucketOf(t) {
  if (isDone(t)) return 'done';
  const st = stageOf(t.id);
  if (st && st.stage) return st.stage;
  if (t.state === 'waiting_you') return 'review';
  if (t.state === 'new' || t.state === 'draft' || !t.state) return 'new';
  return 'active';
}
function assigneeOf(id) { return (local.assign || {})[id] || null; }
const isPaused = t => !!(t && t.state === 'paused');
function overdueOf(t) {
  return !isDone(t) && !isPaused(t) && t.due && new Date(t.due).getTime() < now() - 12 * 3600 * 1000;
}
function isToday(t) {
  if (!t.due || isDone(t) || isPaused(t)) return false;
  const d = new Date(t.due).getTime();
  return d >= now() - 12 * 3600 * 1000 && d < now() + DAY;
}
/* who owns a task: an explicit choice, else the name inside the task text,
   else the default owner of the brand the task belongs to (shown as "افتراضي") */
const DEFAULT_OWNER = { vela: 'mahmoud', costi: 'karim', nexus: 'ali' };
const OWNER_RULES = [
  { id: 'instinct', re: /instinct|إنستنكت|انسكت/i },
  { id: 'karim', re: /كريم|karim/i },
  { id: 'ali', re: /(^|[\s،,.:;!?-])علي([\s،,.:;!?-]|$)|(^|\s)ali([\s.,]|$)/i },
  { id: 'mahmoud', re: /محمود|mahmoud/i }
];
function projectOwnerMap() {
  const m = {};
  deptList().forEach(d => {
    const own = DEFAULT_OWNER[d.id];
    if (!own) return;
    projectsOfDept(d.id).forEach(p => {
      if (p.id) m[p.id] = own;
      if (p.name) m[String(p.name)] = own;
    });
  });
  return m;
}
/* one switch for the owner field. While false the office keeps resolving the
   owner from the local pick, then a name inside the text, then the brand's
   default (shown as «افتراضي»). Flip to true only after the dashboard agent
   confirms `task.owner` and the `update` action are live: then the field is the
   only owner shown, a missing one reads «مش متحدد» with a «مقترح», and every
   change goes out as an `update` action. */
const OWNER_WIRED = true;
function ownerOf(t, pmap) {
  if (OWNER_WIRED) {
    const pend = (local.assign || {})[t.id];
    if (pend) return { id: pend, src: 'pending' };
    const f = t.owner;
    if (f) {
      const p = peopleList().find(x => x.id === f || x.name.en === f || x.name.ar === f || (x.aliases || []).includes(String(f)));
      if (p) return { id: p.id, src: 'field' };
      return { id: null, src: 'none', suggest: null };
    }
    const m = pmap || projectOwnerMap();
    return { id: null, src: 'none', suggest: m[t.project] || null };
  }
  const manual = (local.assign || {})[t.id];
  if (manual) return { id: manual, src: 'manual' };
  const hay = [t.title, t.note, t.text, t.source].filter(Boolean).join(' ');
  for (const r of OWNER_RULES) if (r.re.test(hay)) return { id: r.id, src: 'text' };
  const m = pmap || projectOwnerMap();
  const byProject = m[t.project];
  if (byProject) return { id: byProject, src: 'dept' };
  return null;
}
function queuedTasks() {
  return actions
    .filter(a => a.type === 'add' && stateOfAction(a) !== 'applied')
    .map(a => ({ id: 'add:' + a.id, project: a.project || '', title: a.title || '', state: 'new',
      added: a.at, due: a.due || null, closed: null, source: 'app', note: null, queued: true }));
}
function tasksAll() {
  const pmap = projectOwnerMap();
  return (((DATA && DATA.tasks) || []).concat(queuedTasks())).map(t => {
    const own = ownerOf(t, pmap);
    return {
      ...t,
      bucket: bucketOf(t),
      done: isDone(t),
      overdue: overdueOf(t),
      today: isToday(t),
      assignee: own ? own.id : null,
      ownerSrc: own ? own.src : null,
      ownerSuggest: (OWNER_WIRED && own && own.suggest) ? own.suggest : null
    };
  });
}
function counts() {
  const ts = tasksAll();
  const c = { new: 0, active: 0, review: 0, done: 0, late: 0, today: 0, waitYou: 0, open: 0 };
  ts.forEach(t => {
    c[t.bucket] = (c[t.bucket] || 0) + 1;
    if (!t.done && !isPaused(t)) {
      c.open++;
      if (t.overdue) c.late++;
      if (t.today) c.today++;
      if (t.bucket === 'review') c.waitYou++;
    }
  });
  return c;
}
function peopleStats() {
  const ts = tasksAll();
  return peopleList().map(p => {
    const mine = ts.filter(t => t.assignee === p.id && !t.done && !isPaused(t));
    return {
      ...p,
      open: mine.length,
      late: mine.filter(t => t.overdue).length,
      review: mine.filter(t => t.bucket === 'review').length,
      tasks: mine
    };
  });
}
function deptStats() {
  const ts = tasksAll();
  return deptList().map(d => {
    const projs = projectsOfDept(d.id);
    const ids = new Set(projs.map(p => p.id));
    const names = new Set(projs.map(p => String(p.name || '').trim()));
    const mine = ts.filter(t => ids.has(t.project) || names.has(String(t.project || '').trim()));
    return {
      ...d, project: projectOfDept(d.id), projects: projs,
      open: mine.filter(t => !t.done && !isPaused(t)).length,
      late: mine.filter(t => t.overdue).length, done: mine.filter(t => t.done).length, tasks: mine
    };
  });
}

/* ============ character acknowledgements ============ */
const acks = {};
function ackPerson(id, text) {
  if (!id) return;
  acks[id] = { text: text || 'تمام', at: new Date().toISOString() };
  if (office && office.say) { try { office.say(id, acks[id].text); } catch (e) { /* ignore */ } }
}

/* ============ ui primitives ============ */
let toastTimer = null;
function toast(msg, isErr) {
  const n = $('#toast');
  n.textContent = msg;
  n.hidden = false;
  n.className = 'toast' + (isErr ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { n.hidden = true; }, 2600);
}

let sheetBuilder = null;
function openSheet(title, sub, builder) {
  sheetBuilder = builder;
  $('#sheet-title').textContent = title;
  $('#sheet-sub').textContent = sub || '';
  const body = $('#sheet-body');
  body.textContent = '';
  builder(body);
  $('#sheet-layer').hidden = false;
  $('#sheet').scrollTop = 0;
}
function closeSheet() {
  $('#sheet-layer').hidden = true;
  sheetBuilder = null;
}
function refreshSheet() {
  if (!sheetBuilder || $('#sheet-layer').hidden) return;
  const body = $('#sheet-body');
  const y = body.scrollTop;
  body.textContent = '';
  sheetBuilder(body);
  body.scrollTop = y;
}

function pill(txt, kind) { return el('span', 'pill' + (kind ? ' ' + kind : ''), txt); }
function bucketPill(b) {
  const label = b === 'new' ? tr('new') : b === 'active' ? tr('active') : b === 'review' ? tr('review') : tr('completed');
  return pill(label, b === 'new' ? 'new' : b === 'active' ? 'active' : b === 'review' ? 'review' : 'done');
}
function secHead(title, sub) {
  const h = el('div', 'sec-h');
  h.appendChild(el('h3', null, title));
  if (sub) h.appendChild(el('span', null, sub));
  return h;
}
function field(labelText, input) {
  const w = el('div', 'field');
  const l = el('label', null, labelText);
  w.appendChild(l); w.appendChild(input);
  return w;
}
function inputEl(type, value, attrs = {}) {
  const i = el('input');
  i.type = type;
  if (value != null) i.value = value;
  Object.entries(attrs).forEach(([k, v]) => i.setAttribute(k, v));
  return i;
}
function selectEl(options, value) {
  const s = el('select');
  options.forEach(o => {
    const op = el('option', null, o.label);
    op.value = o.value;
    if (o.value === value) op.selected = true;
    s.appendChild(op);
  });
  return s;
}

/* ============ task row + actions ============ */
function dueLabel(t) {
  if (!t.due) return null;
  const d = new Date(t.due);
  const days = Math.round((d.getTime() - now()) / DAY);
  let extra = '';
  if (!t.done) {
    if (days < 0) extra = ' · ' + Math.abs(days) + (lang === 'ar' ? ' يوم متأخر' : 'd late');
    else if (days === 0) extra = lang === 'ar' ? ' · النهاردة' : ' · today';
  }
  return fmtDate(t.due) + extra;
}

function taskRow(t, opts = {}) {
  const row = el('div', 'row' + (opts.tap ? ' tap' : ''));
  const dot = el('span', 'ds-dot');
  dot.style.color = t.done ? 'var(--ok)' : t.overdue ? 'var(--bad)' : 'var(--gold)';
  dot.style.marginTop = '7px';
  row.appendChild(dot);
  const g = el('div', 'grow');
  g.appendChild(el('div', 't', t.title));
  const s = el('div', 's');
  s.appendChild(el('span', null, pname(t.project)));
  const dl = dueLabel(t);
  if (dl) { s.appendChild(el('span', 'sep', '·')); s.appendChild(el('span', null, dl)); }
  const who = t.assignee ? peopleList().find(p => p.id === t.assignee) : null;
  if (who) {
    s.appendChild(el('span', 'sep', '·'));
    s.appendChild(el('span', null, who.name[lang] + (t.ownerSrc === 'dept' ? (lang === 'ar' ? ' (افتراضي)' : ' (default)') : '')));
  } else if (OWNER_WIRED) {
    s.appendChild(el('span', 'sep', '·'));
    const un = el('span', null, tr('unassigned'));
    un.style.opacity = '.62';
    s.appendChild(un);
    const sug = t.ownerSuggest ? peopleList().find(p => p.id === t.ownerSuggest) : null;
    if (sug) s.appendChild(pill(tr('suggested') + ': ' + sug.name[lang], 'local'));
  }
  const stg = stageOf(t.id);
  if (stg && stg.at) {
    s.appendChild(el('span', 'sep', '·'));
    s.appendChild(pill(tr('localOnly'), 'local'));
  }
  g.appendChild(s);
  row.appendChild(g);
  const end = el('div');
  end.style.display = 'flex';
  end.style.flexDirection = 'column';
  end.style.gap = '5px';
  end.style.alignItems = 'flex-end';
  end.appendChild(bucketPill(t.bucket));
  if (t.overdue) end.appendChild(pill(tr('late'), 'late'));
  row.appendChild(end);
  if (opts.tap) row.addEventListener('click', () => taskSheet(t.id));
  return row;
}

function setStage(id, stage, extra = {}) {
  local.stage[id] = Object.assign({ stage, at: new Date().toISOString() }, extra);
  saveLocal();
  renderAll(); refreshSheet();
}
function clearStage(id) {
  delete local.stage[id];
  const i = actions.findIndex(a => a.type === 'close' && a.task === id && stateOfAction(a) !== 'applied');
  if (i >= 0) { actions.splice(i, 1); saveActions(); }
  saveLocal();
  renderAll(); refreshSheet();
}

function taskSheet(taskId) {
  const t0 = tasksAll().find(x => x.id === taskId);
  if (!t0) return;
  openSheet(t0.title, pname(t0.project) + ' · ' + fmtDate(t0.due), body => {
    /* re-read on every refresh, so a change sent from here shows up at once */
    const t = tasksAll().find(x => x.id === taskId) || t0;
    const kp = el('div', 'kpis');
    const k1 = el('div', 'kpi'); k1.appendChild(el('b', null, t.done ? '✓' : t.overdue ? '!' : '•'));
    k1.appendChild(el('span', null, t.done ? tr('completed') : t.overdue ? tr('late') : tr('open')));
    const k2 = el('div', 'kpi'); k2.appendChild(el('b', null, String(tasksAll().filter(x => x.project === t.project && !x.done).length)));
    k2.appendChild(el('span', null, tr('open')));
    const k3 = el('div', 'kpi'); k3.appendChild(el('b', null, t.due ? fmtDate(t.due).split(' ')[0] : '—'));
    k3.appendChild(el('span', null, tr('due')));
    kp.append(k1, k2, k3); body.appendChild(kp);

    // status
    body.appendChild(secHead(tr('state'), ''));
    const seg = el('div', 'seg');
    [['new', tr('new')], ['active', tr('active')], ['review', tr('review')], ['done', tr('completed')]].forEach(([k, lbl]) => {
      const b = el('button', t.bucket === k ? 'on' : '', lbl);
      b.type = 'button';
      b.addEventListener('click', () => {
        if (k === 'done') { setStage(t.id, 'done'); queueClose(t.id); toast(tr('queued')); }
        else if (OWNER_WIRED) {
          const map = { new: 'open', active: 'open', review: 'waiting_you' };
          commitUpdate(t.id, { stage: k, state: map[k] || null });
        }
        else if (k === 'review') { setStage(t.id, 'review'); toast(tr('savedLocal')); }
        else if (k === 'active') { setStage(t.id, 'active'); toast(tr('savedLocal')); }
        else { clearStage(t.id); toast(tr('savedLocal')); }
      });
      seg.appendChild(b);
    });
    body.appendChild(seg);

    // owner
    body.appendChild(secHead(tr('owner'), ''));
    const opts = [{ value: '', label: OWNER_WIRED ? tr('unassigned') : '—' }]
      .concat(peopleList().map(p => ({ value: p.id, label: p.name[lang] })));
    const ownerSel = selectEl(opts, t.assignee || '');
    ownerSel.addEventListener('change', () => {
      if (OWNER_WIRED) { commitUpdate(t.id, { owner: ownerSel.value || null }); return; }
      if (ownerSel.value) local.assign[t.id] = ownerSel.value; else delete local.assign[t.id];
      saveLocal(); renderAll(); toast(tr('savedLocal'));
      if (ownerSel.value) ackPerson(ownerSel.value, 'تمام');
    });
    body.appendChild(field(tr('owner'), ownerSel));
    if (OWNER_WIRED) {
      const sug = t.ownerSuggest ? peopleList().find(p => p.id === t.ownerSuggest) : null;
      if (!t.assignee && sug) {
        const row = el('div', 'btn-row');
        const sugLbl = el('span', 'sug-lbl', tr('suggested') + ': ' + sug.name[lang]);
        row.appendChild(sugLbl);
        const b = el('button', 'btn ghost', tr('assignNow'));
        b.type = 'button';
        b.addEventListener('click', () => commitUpdate(t.id, { owner: sug.id }));
        row.appendChild(b);
        body.appendChild(row);
      }
      const dd = inputEl('date', t.due ? String(t.due).slice(0, 10) : '');
      const saveDue = el('button', 'btn ghost', tr('save'));
      saveDue.type = 'button';
      saveDue.addEventListener('click', () => {
        commitUpdate(t.id, { due: dd.value ? new Date(dd.value + 'T12:00:00').toISOString() : null });
      });
      const df = el('div', 'form-grid');
      df.append(field(tr('due'), dd), saveDue);
      body.appendChild(df);
    }
    body.appendChild(el('p', 'note', tr(OWNER_WIRED ? 'ownerWiredHint' : 'localHint')));

    // handoff
    body.appendChild(secHead(tr('handoff'), ''));
    const hf = el('div', 'form-grid');
    const what = inputEl('text', '', { placeholder: lang === 'ar' ? 'إيه اللي اتسلّم' : 'What was delivered' });
    const nextOwner = selectEl(opts, t.assignee || '');
    const btn = el('button', 'btn gold', tr('handoff'));
    btn.type = 'button';
    btn.addEventListener('click', () => {
      const from = t.assignee || '';
      local.handoffs.unshift({
        task: t.id, title: t.title, from, to: nextOwner.value || null,
        what: what.value.trim() || '—', at: new Date().toISOString()
      });
      if (nextOwner.value) local.assign[t.id] = nextOwner.value;
      local.stage[t.id] = { stage: 'review', at: new Date().toISOString() };
      saveLocal(); renderAll(); refreshSheet();
      toast(tr('savedLocal'));
    });
    hf.append(field(tr('handoffWhat'), what), field(tr('handoffNext'), nextOwner), btn);
    body.appendChild(hf);

    const mine = (local.handoffs || []).filter(h => h.task === t.id);
    if (mine.length) {
      body.appendChild(secHead(lang === 'ar' ? 'سجل التسليم' : 'Handoff log', String(mine.length)));
      mine.forEach((h, i) => {
        const r = el('div', 'row');
        r.style.setProperty('--i', i);
        const g = el('div', 'grow');
        const fromN = h.from ? (peopleList().find(p => p.id === h.from) || {}).name : null;
        const toN = h.to ? (peopleList().find(p => p.id === h.to) || {}).name : null;
        g.appendChild(el('div', 't', h.what));
        g.appendChild(el('div', 's', (fromN ? fromN[lang] : '—') + ' → ' + (toN ? toN[lang] : tr('review')) + ' · ' + fmtDate(h.at)));
        r.appendChild(g);
        body.appendChild(r);
      });
    }

    // actions
    const acts = el('div', 'btn-row');
    const mk = (lbl, cls, fn) => { const b = el('button', 'btn ' + cls, lbl); b.type = 'button'; b.addEventListener('click', fn); return b; };
    if (!t.done) acts.appendChild(mk(tr('complete'), 'gold', () => { setStage(t.id, 'done'); queueClose(t.id); toast(tr('queued')); }));
    if (t.bucket === 'review') acts.appendChild(mk(tr('reopen'), 'ghost', () => { clearStage(t.id); toast(tr('savedLocal')); }));
    body.appendChild(acts);
    const st = actions.filter(a => a.task === t.id);
    if (st.length) {
      st.forEach(a => {
        const r = el('div', 'row');
        r.appendChild(el('div', 'grow', tr('queued') + ' · ' + a.type));
        r.appendChild(pill(stateOfAction(a) === 'applied' ? tr('applied') : tr('queued'), stateOfAction(a) === 'applied' ? 'real' : 'local'));
        body.appendChild(r);
      });
    }
  });
}

/* ============ panels ============ */
function personSheet(personId) {
  const p = peopleStats().find(x => x.id === personId);
  if (!p) return;
  openSheet(p.name[lang], p.role[lang], body => {
    const head = el('div', 'person-head');
    const av = el('div', 'avatar', p.name[lang].trim().charAt(0));
    av.style.setProperty('--av', p.color);
    av.style.color = '#0b0b10';
    head.appendChild(av);
    const info = el('div');
    info.appendChild(el('div', 't', p.name[lang]));
    info.appendChild(el('div', 's', p.role[lang]));
    const sd = el('span', 'status-dot ' + (p.status === 'busy' ? 'busy' : p.status === 'out' ? 'out' : ''));
    sd.appendChild(el('i'));
    sd.appendChild(el('span', null, p.ai ? (lang === 'ar' ? 'متصل' : 'connected')
      : t(p.status === 'busy' ? 'busy' : p.status === 'out' ? 'out' : 'available')));
    info.appendChild(sd);
    head.appendChild(info);
    body.appendChild(head);

    const pacts = el('div', 'btn-row');
    const talk = el('button', 'btn gold', lang === 'ar' ? 'كلّمه' : 'Message');
    talk.type = 'button';
    talk.addEventListener('click', () => askSheet(p.id));
    const newT = el('button', 'btn', t('addTask'));
    newT.type = 'button';
    newT.addEventListener('click', () => newTaskSheet(p.id));
    pacts.append(talk, newT);
    body.appendChild(pacts);
    if (acks[p.id]) {
      body.appendChild(el('p', 'note', (lang === 'ar' ? 'آخر رد: ' : 'Last reply: ') + acks[p.id].text + ' · ' +
        new Date(acks[p.id].at).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })));
    }

    if (p.ai) {
      const b = el('div', 'card');
      b.style.borderColor = 'rgba(127,168,201,.5)';
      b.style.background = 'rgba(127,168,201,.08)';
      b.appendChild(el('h4', null, lang === 'ar' ? 'مساعد AI متصل' : 'Connected AI assistant'));
      b.appendChild(el('p', null, lang === 'ar'
        ? 'ده مش موظف بشري ومش شخصية افتراضية للعرض. شغّال فعليًا على مهام محمود، وبيظهر هنا اللي بيسلّمه بس — مفيش إنجاز معروض مش حاصل.'
        : 'Not a human employee and not a display persona. It actually works on Mahmoud\'s tasks; only real deliverables are shown — no invented completions.'));
      body.appendChild(b);
      if (p.ships) {
        const sh = el('div', 'btn-row');
        (p.ships[lang] || p.ships.ar).forEach(x => sh.appendChild(pill(x)));
        body.appendChild(secHead(lang === 'ar' ? 'اللي بيسلّمه' : 'What it ships'));
        body.appendChild(sh);
      }
    }

    const kp = el('div', 'kpis');
    const mk = (v, lbl, cls) => { const k = el('div', 'kpi ' + (cls || '')); k.appendChild(el('b', null, String(v))); k.appendChild(el('span', null, lbl)); return k; };
    kp.append(mk(p.open, t('open'), 'gold'), mk(p.late, t('late'), p.late ? 'late' : ''), mk(p.review, t('review')));
    body.appendChild(kp);

    body.appendChild(secHead(t('resp')));
    (p.resp[lang] || p.resp.ar || []).forEach(r => {
      const row = el('div', 'row');
      row.appendChild(el('div', 'grow', '• ' + r));
      body.appendChild(row);
    });

    body.appendChild(secHead(t('myTasks'), String(p.tasks.length)));
    if (!p.tasks.length) body.appendChild(el('div', 'empty', t('nothingHere')));
    p.tasks.forEach((tt, i) => {
      const r = taskRow(tt, { tap: true });
      r.style.setProperty('--i', i);
      body.appendChild(r);
    });
    body.appendChild(el('p', 'note', t('localHint')));

    const acts = el('div', 'btn-row');
    const b1 = el('button', 'btn', lang === 'ar' ? 'قرّب الكاميرا' : 'Focus camera');
    b1.type = 'button';
    b1.addEventListener('click', () => { office && office.focus('person', p.id); closeSheet(); });
    const b2 = el('button', 'btn', lang === 'ar' ? 'أسند له مهمة' : 'Assign a task');
    b2.type = 'button';
    b2.addEventListener('click', () => newTaskSheet(p.id));
    acts.append(b1, b2);
    body.appendChild(acts);
  });
  office && office.focus('person', personId);
}

function deptSheet(deptId) {
  const d = deptStats().find(x => x.id === deptId);
  if (!d) return;
  openSheet(d.name[lang], d.project ? d.project.summary || '' : '', body => {
    const kp = el('div', 'kpis');
    const mk = (v, lbl, cls) => { const k = el('div', 'kpi ' + (cls || '')); k.appendChild(el('b', null, String(v))); k.appendChild(el('span', null, lbl)); return k; };
    kp.append(mk(d.open, t('open'), 'gold'), mk(d.late, t('late'), d.late ? 'late' : ''), mk(d.done, t('done'), 'ok'));
    body.appendChild(kp);

    if (d.project) {
      const card = el('div', 'card');
      card.appendChild(el('h4', null, d.project.name));
      const st = el('div', 's');
      st.appendChild(pill(d.project.status || '—', d.project.status === 'blocked' ? 'blocked' : 'active'));
      card.appendChild(st);
      if (d.project.last) card.appendChild(el('p', null, t('lastUpdate') + ': ' + d.project.last.text + ' — ' + fmtDate(d.project.last.date)));
      if (d.project.next) card.appendChild(el('p', null, (lang === 'ar' ? 'الجاي: ' : 'Next: ') + fmtDate(d.project.next.date)));
      body.appendChild(card);
    } else if (d.virtual) {
      body.appendChild(el('p', 'note', lang === 'ar'
        ? 'مشاريع عملاء مش تابعة لعلامة من علاماتك، بتتجمّع هنا عشان مجموع الأقسام يساوي رقم المقر.'
        : 'Client projects that belong to none of your brands; grouped here so the departments add up to the office total.'));
    } else {
      body.appendChild(el('div', 'empty', lang === 'ar' ? 'مفيش مشروع مربوط بالقسم ده في الداشبورد.' : 'No dashboard project linked to this department yet.'));
    }

    const ppl = peopleStats().filter(p => p.dept === d.id || p.dept === 'all');
    body.appendChild(secHead(t('people'), String(ppl.length)));
    if (!ppl.length) body.appendChild(el('div', 'empty', t('nothingHere')));
    ppl.forEach((p, i) => {
      const r = el('div', 'row tap');
      r.style.setProperty('--i', i);
      const g = el('div', 'grow');
      g.appendChild(el('div', 't', p.name[lang]));
      g.appendChild(el('div', 's', p.role[lang] + ' · ' + p.open + ' ' + t('tasksOpen')));
      r.appendChild(g);
      r.addEventListener('click', () => personSheet(p.id));
      body.appendChild(r);
    });

    body.appendChild(secHead(t('tasks'), String(d.tasks.length)));
    d.tasks.filter(x => !x.done).slice(0, 12).forEach((tt, i) => {
      const r = taskRow(tt, { tap: true });
      r.style.setProperty('--i', i);
      body.appendChild(r);
    });
    const acts = el('div', 'btn-row');
    const b1 = el('button', 'btn', lang === 'ar' ? 'قرّب الكاميرا' : 'Focus camera');
    b1.type = 'button';
    b1.addEventListener('click', () => { office && office.focus('dept', d.id); closeSheet(); });
    const b2 = el('button', 'btn', t('caseStudy'));
    b2.type = 'button';
    b2.addEventListener('click', () => caseSheet(d.id));
    acts.append(b1, b2);
    body.appendChild(acts);
  });
}

function tasksSheet(filter) {
  const c = counts();
  openSheet(t('tasks'), c.open + ' ' + t('open') + ' · ' + c.late + ' ' + t('late'), body => {
    const seg = el('div', 'seg');
    [['all', t('all')], ['late', t('overdueF')], ['today', t('todayF')], ['review', t('reviewF')]].forEach(([k, lbl]) => {
      const b = el('button', ui.filter === k ? 'on' : '', lbl);
      b.type = 'button';
      b.addEventListener('click', () => { ui.filter = k; refreshSheet(); });
      seg.appendChild(b);
    });
    body.appendChild(seg);

    let list = tasksAll();
    if (ui.filter === 'late') list = list.filter(x => x.overdue);
    if (ui.filter === 'today') list = list.filter(x => x.today);
    if (ui.filter === 'review') list = list.filter(x => x.bucket === 'review');

    const cols = [
      ['new', t('new')], ['active', t('active')], ['review', t('review')], ['done', t('completed')]
    ];
    const kb = el('div', 'kanban');
    cols.forEach(([key, label]) => {
      const items = list.filter(x => x.bucket === key);
      const col = el('div', 'kcol');
      const h = el('div', 'kcol-h');
      h.appendChild(el('b', null, label));
      h.appendChild(el('span', null, String(items.length)));
      col.appendChild(h);
      if (!items.length) col.appendChild(el('div', 'empty', t('nothingHere')));
      items.slice(0, 30).forEach(tt => {
        const card = el('div', 'ktask');
        card.appendChild(el('div', 't', tt.title));
        const m = el('div', 'm');
        m.appendChild(el('span', null, pname(tt.project)));
        if (tt.due) m.appendChild(el('span', null, '· ' + fmtDate(tt.due)));
        const who = tt.assignee ? peopleList().find(p => p.id === tt.assignee) : null;
        if (who) m.appendChild(el('span', null, '· ' + who.name[lang]));
        if (tt.overdue) m.appendChild(pill(t('late'), 'late'));
        card.appendChild(m);
        card.addEventListener('click', () => taskSheet(tt.id));
        col.appendChild(card);
      });
      kb.appendChild(col);
    });
    body.appendChild(kb);

    const acts = el('div', 'btn-row');
    const add = el('button', 'btn gold', '+ ' + t('addTask'));
    add.type = 'button';
    add.addEventListener('click', () => newTaskSheet(null));
    const exp = el('button', 'btn', t('exportXls'));
    exp.type = 'button';
    exp.addEventListener('click', exportExcel);
    acts.append(add, exp);
    body.appendChild(acts);
    body.appendChild(el('p', 'note', t('addTaskHint') + ' · ' + t('localHint')));
  });
}

function newTaskSheet(ownerId) {
  openSheet(t('addTask'), t('addTaskHint'), body => {
    const form = el('div', 'form-grid');
    const title = inputEl('text', '', { placeholder: lang === 'ar' ? 'عنوان المهمة' : 'Task title' });
    const projects = ((DATA && DATA.projects) || []).map(p => ({ value: p.id, label: p.name }));
    const proj = selectEl(projects.length ? projects : [{ value: '', label: '—' }], projects.length ? projects[0].value : '');
    const due = inputEl('date', '');
    const owner = selectEl([{ value: '', label: '—' }].concat(peopleList().map(p => ({ value: p.id, label: p.name[lang] }))), ownerId || '');
    const output = inputEl('text', '', { placeholder: lang === 'ar' ? 'المخرج المطلوب (محلي)' : 'Required output (local)' });
    form.append(field(t('title'), title), field(t('project'), proj), field(t('due'), due), field(t('owner'), owner), field(t('output'), output));
    body.appendChild(form);
    const acts = el('div', 'btn-row');
    const save = el('button', 'btn gold', t('send'));
    save.type = 'button';
    save.addEventListener('click', async () => {
      const tt = title.value.trim();
      if (!tt) { title.focus(); return; }
      save.disabled = true;
      await queueAdd(tt, proj.value, due.value ? new Date(due.value + 'T12:00:00').toISOString() : null);
      const created = ((DATA && DATA.tasks) || []).length;
      // remember owner/output locally, keyed by the newest queued add
      const added = actions.filter(a => a.type === 'add').slice(-1)[0];
      if (added) {
        if (owner.value) local.assign['add:' + added.id] = owner.value;
        local.stage['add:' + added.id] = { stage: 'new', at: new Date().toISOString(), output: output.value.trim() || null };
        saveLocal();
      }
      if (owner.value) ackPerson(owner.value, 'تمام');
      toast(t('queued'));
      closeSheet(); renderAll();
    });
    const cancel = el('button', 'btn ghost', t('cancel'));
    cancel.type = 'button';
    cancel.addEventListener('click', closeSheet);
    acts.append(save, cancel);
    body.appendChild(acts);
    body.appendChild(el('p', 'note', t('localHint')));
  });
}

/* talk to a person: log the request as a real task, or hand real work to Instinct */
function askSheet(personId) {
  const p = peopleStats().find(x => x.id === personId);
  if (!p) return;
  openSheet((lang === 'ar' ? 'كلّم ' : 'Tell ') + p.name[lang],
    lang === 'ar' ? 'الطلب بيتسجل في نفس بيانات الداشبورد' : 'The request lands in the same dashboard data',
    body => {
      const ta = el('textarea', 'input');
      ta.rows = 3;
      ta.placeholder = lang === 'ar' ? 'اكتب اللي عايزه منه…' : 'Write what you need…';
      body.appendChild(field(lang === 'ar' ? 'الطلب' : 'Request', ta));
      const due = inputEl('date', '');
      body.appendChild(field(t('due'), due));
      const row = el('div', 'btn-row');
      const rec = el('button', 'btn gold', lang === 'ar' ? 'سجّلها مهمة' : 'Log it as a task');
      const work = el('button', 'btn', lang === 'ar' ? 'شغل حقيقي → Instinct' : 'Real work → Instinct');
      const cancel = el('button', 'btn ghost', t('cancel'));
      [rec, work, cancel].forEach(b => { b.type = 'button'; });
      row.append(rec, work, cancel);
      body.appendChild(row);
      body.appendChild(el('p', 'note', lang === 'ar'
        ? 'المهمة بتتسجل في طابور الداشبورد الحقيقي (add) وبتظهر على طول على الشخص. الشغل اللي محتاج تنفيذ فعلي بيتبعت لـInstinct في نفس الطابور — الشخصية مش بتدّعي إنها نفذت حاجة.'
        : 'The task goes to the real dashboard queue (add) and shows on the person right away. Work that needs real execution goes to Instinct on the same queue — a character never claims work it did not do.'));

      rec.addEventListener('click', async () => {
        const text = ta.value.trim();
        if (!text) { ta.focus(); return; }
        rec.disabled = true;
        const proj = (projectsOfDept(p.dept)[0] || {}).id || null;
        await queueAdd(text, proj, due.value ? new Date(due.value + 'T12:00:00').toISOString() : null);
        const added = actions.filter(a => a.type === 'add').slice(-1)[0];
        if (added) { local.assign['add:' + added.id] = p.id; saveLocal(); }
        ackPerson(p.id, 'تمام');
        toast(t('queued'));
        closeSheet(); renderAll();
      });
      work.addEventListener('click', async () => {
        const text = ta.value.trim();
        if (!text) { ta.focus(); return; }
        work.disabled = true;
        await queueChat(text);
        ackPerson('instinct', 'وصلني');
        toast(lang === 'ar' ? 'اتبعتت لـInstinct' : 'Sent to Instinct');
        closeSheet(); renderAll();
      });
      cancel.addEventListener('click', closeSheet);
    });
}

function leadsSheet() {
  const fus = (DATA && DATA.followups) || [];
  openSheet(t('clients'), fus.length + (lang === 'ar' ? ' متابعة' : ' follow-ups'), body => {
    const groups = [['you', t('dirYou')], ['them', t('dirThem')]];
    groups.forEach(([dir, label]) => {
      const items = fus.filter(f => f.direction === dir);
      body.appendChild(secHead(label, String(items.length)));
      if (!items.length) body.appendChild(el('div', 'empty', t('nothingHere')));
      items.forEach((f, i) => {
        const row = el('div', 'row');
        row.style.setProperty('--i', i);
        const g = el('div', 'grow');
        g.appendChild(el('div', 't', f.who || '—'));
        const s = el('div', 's');
        if (f.where) s.appendChild(el('span', null, f.where));
        s.appendChild(el('span', 'sep', '·'));
        s.appendChild(el('span', null, t('lastContact') + ': ' + fmtDate(f.since) + ' (' + daysFrom(f.since) + (lang === 'ar' ? ' يوم)' : 'd)')));
        g.appendChild(s);
        if (f.text) g.appendChild(el('div', 's', f.text));
        const loc = (local.leads || {})[f.id];
        if (loc && loc.next) g.appendChild(el('div', 's', t('nextStep') + ': ' + loc.next + (loc.due ? ' · ' + fmtDate(loc.due) : '')));
        // next step editor (local)
        const ed = el('div', 'btn-row');
        ed.style.marginTop = '6px';
        const ni = inputEl('text', (loc && loc.next) || '', { placeholder: t('nextStep') });
        const nd = inputEl('date', loc && loc.due ? String(loc.due).slice(0, 10) : '');
        const sv = el('button', 'btn sm', t('save'));
        sv.type = 'button';
        sv.addEventListener('click', () => {
          local.leads[f.id] = { next: ni.value.trim(), due: nd.value || null, at: new Date().toISOString() };
          saveLocal(); toast(t('savedLocal')); refreshSheet();
        });
        ed.append(ni, nd, sv);
        g.appendChild(ed);
        row.appendChild(g);
        const end = el('div');
        end.style.display = 'flex'; end.style.flexDirection = 'column'; end.style.gap = '4px'; end.style.alignItems = 'flex-end';
        end.appendChild(pill(dir === 'you' ? t('dirYou') : t('dirThem'), dir === 'you' ? 'review' : 'new'));
        const pend = actions.find(a => a.followup === f.id && ['reply', 'drop', 'snooze'].includes(a.type));
        if (pend) end.appendChild(pill(stateOfAction(pend) === 'applied' ? t('applied') : t('queued'), stateOfAction(pend) === 'applied' ? 'real' : 'local'));
        row.appendChild(end);
        if (dir === 'you' && !pend) {
          const bar = el('div', 'btn-row');
          [['reply', lang === 'ar' ? 'رديت' : 'Replied'], ['drop', lang === 'ar' ? 'مش مهم' : 'Drop'], ['snooze', lang === 'ar' ? 'أجّل بكرة' : 'Snooze']].forEach(([k, lbl]) => {
            const b = el('button', 'btn sm', lbl);
            b.type = 'button';
            b.addEventListener('click', () => { queueFollowup(f.id, k); toast(t('queued')); });
            bar.appendChild(b);
          });
          row.appendChild(bar);
        }
        body.appendChild(row);
      });
    });
    const acts = el('div', 'btn-row');
    const exp = el('button', 'btn', t('exportXls'));
    exp.type = 'button';
    exp.addEventListener('click', exportExcel);
    acts.appendChild(exp);
    body.appendChild(acts);
    body.appendChild(el('p', 'note', t('localHint')));
  });
}

function teamSheet() {
  const ppl = peopleStats();
  openSheet(t('team'), ppl.length + (lang === 'ar' ? ' أشخاص' : ' people'), body => {
    ppl.forEach((p, i) => {
      const row = el('div', 'row tap');
      row.style.setProperty('--i', i);
      const av = el('div', 'avatar', p.name[lang].trim().charAt(0));
      av.style.setProperty('--av', p.color);
      av.style.color = '#0b0b10';
      av.style.width = '38px'; av.style.height = '38px'; av.style.fontSize = '14px';
      row.appendChild(av);
      const g = el('div', 'grow');
      g.appendChild(el('div', 't', p.name[lang]));
      g.appendChild(el('div', 's', p.role[lang]));
      g.appendChild(el('div', 's', p.open + ' ' + t('open') + ' · ' + p.late + ' ' + t('late') + ' · ' + p.review + ' ' + t('review')));
      row.appendChild(g);
      if (p.ai) row.appendChild(pill(lang === 'ar' ? 'AI متصل' : 'AI connected', 'real'));
      if (p.custom) row.appendChild(pill(t('localOnly'), 'local'));
      row.addEventListener('click', () => personSheet(p.id));
      body.appendChild(row);
    });
    body.appendChild(secHead(t('addPerson')));
    const form = el('div', 'form-grid');
    const nm = inputEl('text', '', { placeholder: t('name') });
    const rl = inputEl('text', '', { placeholder: t('role') });
    const dp = selectEl(deptList().filter(d => !d.virtual).map(d => ({ value: d.id, label: d.name[lang] })), 'vela');
    const cl = inputEl('color', '#c9a227');
    form.append(field(t('name'), nm), field(t('role'), rl), field(t('zone'), dp), field(t('color'), cl));
    body.appendChild(form);
    const acts = el('div', 'btn-row');
    const add = el('button', 'btn gold', t('save'));
    add.type = 'button';
    add.addEventListener('click', () => {
      if (!nm.value.trim()) { nm.focus(); return; }
      local.people.push({ id: 'p-' + uid().slice(0, 6), name: nm.value.trim(), role: rl.value.trim() || '—', dept: dp.value, color: cl.value, status: 'available' });
      saveLocal(); renderAll(); refreshSheet(); toast(t('savedLocal'));
    });
    acts.appendChild(add);
    body.appendChild(acts);
    body.appendChild(el('p', 'note', t('localHint')));
  });
}

function deptsSheet() {
  const ds = deptStats();
  openSheet(t('depts'), ds.length + '', body => {
    ds.forEach((d, i) => {
      const row = el('div', 'row tap');
      row.style.setProperty('--i', i);
      const dot = el('span', 'ds-dot');
      dot.style.color = d.color; dot.style.marginTop = '7px';
      row.appendChild(dot);
      const g = el('div', 'grow');
      g.appendChild(el('div', 't', d.name[lang]));
      g.appendChild(el('div', 's', d.open + ' ' + t('open') + ' · ' + d.late + ' ' + t('late') + ' · ' + d.done + ' ' + t('done')));
      row.appendChild(g);
      row.addEventListener('click', () => deptSheet(d.id));
      body.appendChild(row);
    });
    body.appendChild(secHead(t('addDept')));
    const form = el('div', 'form-grid');
    const nm = inputEl('text', '', { placeholder: t('deptName') });
    const cl = inputEl('color', '#c9a227');
    form.append(field(t('deptName'), nm), field(t('color'), cl));
    body.appendChild(form);
    const acts = el('div', 'btn-row');
    const add = el('button', 'btn gold', t('save'));
    add.type = 'button';
    add.addEventListener('click', () => {
      if (!nm.value.trim()) { nm.focus(); return; }
      local.depts.push({ id: 'd-' + uid().slice(0, 6), name: nm.value.trim(), color: cl.value });
      saveLocal(); renderAll(); refreshSheet(); toast(t('savedLocal'));
    });
    acts.appendChild(add);
    body.appendChild(acts);
    body.appendChild(el('p', 'note', t('localHint')));
  });
}

function caseSheet(deptId) {
  const d = deptStats().find(x => x.id === deptId);
  if (!d) return;
  const proj = d.project;
  const doneTasks = d.tasks.filter(x => x.done);
  const lines = [
    '# ' + (proj ? proj.name : d.name[lang]),
    proj && proj.summary ? proj.summary : '',
    '',
    lang === 'ar' ? '## المشكلة' : '## Problem',
    lang === 'ar' ? '— اكتب هنا المشكلة اللي العميل كان فيها.' : '— Client problem goes here.',
    '',
    lang === 'ar' ? '## اللي عملناه' : '## What we did',
    ...(doneTasks.length ? doneTasks.map(x => '- ' + x.title) : ['- ' + (lang === 'ar' ? 'مفيش مهام مكتملة متسجلة لسه.' : 'No completed tasks recorded yet.')]),
    '',
    lang === 'ar' ? '## النتيجة' : '## Result',
    lang === 'ar' ? '— أرقام أو أثر واضح.' : '— Numbers or a clear outcome.'
  ].filter(Boolean).join('\n');
  openSheet(t('caseStudy'), proj ? proj.name : d.name[lang], body => {
    const ta = el('textarea');
    ta.value = lines;
    ta.style.minHeight = '260px';
    ta.style.width = '100%';
    ta.style.background = '#08080d';
    ta.style.color = 'var(--text)';
    ta.style.border = '1px solid var(--line3)';
    ta.style.borderRadius = '12px';
    ta.style.padding = '12px';
    ta.style.fontFamily = 'inherit';
    ta.style.fontSize = '13px';
    body.appendChild(ta);
    const acts = el('div', 'btn-row');
    const cp = el('button', 'btn', t('copy'));
    cp.type = 'button';
    cp.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(ta.value); toast(t('savedLocal')); }
      catch (e) { ta.select(); toast(lang === 'ar' ? 'حدد النص وانسخه' : 'Select and copy', true); }
    });
    const sv = el('button', 'btn gold', t('save'));
    sv.type = 'button';
    sv.addEventListener('click', () => {
      local.cases.unshift({ dept: d.id, name: proj ? proj.name : d.name[lang], text: ta.value, at: new Date().toISOString() });
      saveLocal(); toast(t('savedLocal'));
    });
    acts.append(cp, sv);
    body.appendChild(acts);
    body.appendChild(el('p', 'note', t('localHint')));
  });
}

function settingsSheet() {
  openSheet(t('settings'), DATA ? (DATA.generated_label || '') : '', body => {
    // language + view
    const seg = el('div', 'seg');
    [['ar', 'العربي'], ['en', 'English']].forEach(([k, lbl]) => {
      const b = el('button', lang === k ? 'on' : '', lbl);
      b.type = 'button';
      b.addEventListener('click', () => setLang(k));
      seg.appendChild(b);
    });
    body.appendChild(field(lang === 'ar' ? 'اللغة' : 'Language', seg));

    const acts = el('div', 'btn-row');
    const rf = el('button', 'btn', t('refresh'));
    rf.type = 'button';
    rf.addEventListener('click', async () => {
      const ok = await refreshSnapshot();
      toast(ok ? (lang === 'ar' ? 'اتحدثت' : 'Updated') : (lang === 'ar' ? 'مفيش تحديث جديد' : 'No newer data'), !ok);
    });
    const rc = el('button', 'btn', t('reset'));
    rc.type = 'button';
    rc.addEventListener('click', () => { office && office.reset(); closeSheet(); });
    const ex = el('button', 'btn', t('exportXls'));
    ex.type = 'button';
    ex.addEventListener('click', exportExcel);
    acts.append(rf, rc, ex);
    body.appendChild(acts);

    // team + depts management
    const acts2 = el('div', 'btn-row');
    const b1 = el('button', 'btn', t('team'));
    b1.type = 'button'; b1.addEventListener('click', teamSheet);
    const b2 = el('button', 'btn', t('depts'));
    b2.type = 'button'; b2.addEventListener('click', deptsSheet);
    acts2.append(b1, b2);
    body.appendChild(acts2);

    // integrations
    body.appendChild(secHead(t('integrations'), t('notConnected')));
    const grid = el('div', 'integrations');
    INTEGRATIONS.forEach(i => {
      const it = el('div', 'integ');
      const nm = el('div');
      nm.appendChild(el('div', 'nm', i.name));
      nm.appendChild(el('div', 's', i.note[lang]));
      it.appendChild(nm);
      it.appendChild(el('span', 'st', t('notConnected')));
      grid.appendChild(it);
    });
    body.appendChild(grid);
    body.appendChild(el('p', 'note', lang === 'ar'
      ? 'التكاملات دي معروضة كخيارات مقفولة. المقر مش بيبعت رسالة ولا بينشر ولا بيغيّر أي بيانات برة من غير موافقة صريحة.'
      : 'Shown as disabled options. HQ never sends, posts or changes external data without explicit approval.'));

    // storage / honesty
    body.appendChild(secHead(lang === 'ar' ? 'البيانات' : 'Data'));
    const info = el('div', 'card');
    info.appendChild(el('h4', null, lang === 'ar' ? 'منين بتيجي البيانات' : 'Where the data comes from'));
    info.appendChild(el('p', null, lang === 'ar'
      ? 'المهام والمشاريع والمتابعات بتتقرا من نفس assets/data.js المشفّر. الإضافة والإغلاق بيتبعتوا لنفس طابور المزامنة (ntfy) اللي الداشبورد بيستخدمه. المسؤول والتسليم والمرحلة بيتحفظوا على الجهاز بس.'
      : 'Tasks, projects and follow-ups come from the same encrypted assets/data.js. Add and close go to the same ntfy queue the dashboard uses. Owner, handoff and stage are saved on this device only.'));
    body.appendChild(info);

    const clear = el('button', 'btn ghost', lang === 'ar' ? 'امسح بيانات المقر المحلية' : 'Clear HQ local data');
    clear.type = 'button';
    clear.addEventListener('click', () => {
      local = { stage: {}, handoffs: [], people: [], depts: [], assign: {}, leads: {}, cases: [], prefs: { lang, view: ui.view } };
      saveLocal(); renderAll(); refreshSheet(); toast(t('savedLocal'));
    });
    body.appendChild(clear);
    body.appendChild(el('p', 'note', DATA && DATA.generated_at
      ? (lang === 'ar' ? 'آخر تحديث للبيانات: ' : 'Data updated: ') + fmtDate(DATA.generated_at)
      : ''));
  });
}

function roomSheet(roomId) {
  if (roomId === 'meeting') {
    openSheet(lang === 'ar' ? 'غرفة الاجتماعات' : 'Meeting room', lang === 'ar' ? 'الاجتماع الجاي وقرارات الفريق' : 'Next meeting and team decisions', body => {
      const c = counts();
      const kp = el('div', 'kpis');
      const mk = (v, lbl, cls) => { const k = el('div', 'kpi ' + (cls || '')); k.appendChild(el('b', null, String(v))); k.appendChild(el('span', null, lbl)); return k; };
      kp.append(mk(c.late, t('late'), c.late ? 'late' : ''), mk(c.waitYou, t('review'), 'gold'), mk(c.open, t('open')));
      body.appendChild(kp);
      body.appendChild(el('div', 'empty', lang === 'ar'
        ? 'مفيش كاليندر متصل، فمفيش اجتماعات بتتقرا من مكان حقيقي. اللي هنا محسوب من مهامك.'
        : 'No calendar connected, so no real meetings are read. These numbers come from your tasks.'));
      const b = el('button', 'btn', t('tasks'));
      b.type = 'button'; b.addEventListener('click', () => tasksSheet());
      body.appendChild(b);
    });
    office && office.focus('room', 'meeting');
  } else if (roomId === 'board') {
    tasksSheet();
    office && office.focus('board', 'board');
  } else if (roomId === 'reception') {
    openSheet(lang === 'ar' ? 'الاستقبال' : 'Reception', lang === 'ar' ? 'نظرة سريعة على المقر' : 'Quick read on HQ', body => {
      const c = counts();
      const ps = peopleStats();
      const rows = [
        [t('tasks'), c.open + ' ' + t('open') + ' · ' + c.late + ' ' + t('late')],
        [t('team'), ps.map(p => p.name[lang] + ': ' + p.open).join(' · ')],
        [t('clients'), String(((DATA && DATA.followups) || []).length)],
        [t('depts'), deptStats().map(d => d.name[lang] + ': ' + d.open).join(' · ')]
      ];
      rows.forEach(([k, v], i) => {
        const r = el('div', 'row');
        r.style.setProperty('--i', i);
        const g = el('div', 'grow');
        g.appendChild(el('div', 't', k));
        g.appendChild(el('div', 's', v));
        r.appendChild(g);
        body.appendChild(r);
      });
      const b = el('button', 'btn', lang === 'ar' ? 'ارجع للمقر' : 'Back to the HQ');
      b.type = 'button'; b.addEventListener('click', closeSheet);
      body.appendChild(b);
    });
  }
}

/* ============ export ============ */
function xmlEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function sheetXml(name, cols, rows) {
  const head = '<Row>' + cols.map(c => '<Cell><Data ss:Type="String">' + xmlEsc(c) + '</Data></Cell>').join('') + '</Row>';
  const body = rows.map(r => '<Row>' + r.map(v => '<Cell><Data ss:Type="String">' + xmlEsc(v) + '</Data></Cell>').join('') + '</Row>').join('');
  return '<Worksheet ss:Name="' + xmlEsc(name.slice(0, 30)) + '"><Table>' + head + body + '</Table></Worksheet>';
}
function exportExcel() {
  const ts = tasksAll();
  const ppl = peopleStats();
  const fus = (DATA && DATA.followups) || [];
  const taskRows = ts.map(x => [
    x.title, pname(x.project), (peopleList().find(p => p.id === x.assignee) || { name: {} }).name[lang] || '',
    x.due ? fmtDate(x.due) : '', t(x.bucket), x.overdue ? '1' : '', x.state || '', x.source || ''
  ]);
  const leadRows = fus.map(f => {
    const loc = (local.leads || {})[f.id] || {};
    return [f.who || '', f.where || '', f.direction === 'you' ? t('dirYou') : t('dirThem'),
      fmtDate(f.since), f.text || '', loc.next || '', loc.due ? fmtDate(loc.due) : ''];
  });
  const peopleRows = ppl.map(p => [p.name[lang], p.role[lang], p.open, p.late, p.review, p.status]);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n'
    + '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'
    + sheetXml(lang === 'ar' ? 'المهام' : 'Tasks',
      [t('title'), t('project'), t('owner'), t('due'), t('state'), t('late'), 'state', 'source'], taskRows)
    + sheetXml(lang === 'ar' ? 'العملاء' : 'Leads',
      ['who', 'where', t('stage'), t('lastContact'), 'text', t('nextStep'), t('nextWhen')], leadRows)
    + sheetXml(lang === 'ar' ? 'الفريق' : 'Team',
      [t('name'), t('role'), t('open'), t('late'), t('review'), t('availability')], peopleRows)
    + '</Workbook>';
  try {
    const blob = new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vela-hq-' + new Date().toISOString().slice(0, 10) + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    toast(t('exportDone'));
  } catch (e) { toast(String(e.message || e), true); }
}

/* ============ render: hud, rail, strip, map ============ */
function refreshBioLabels() {
  const b = $('#bio-btn'), a = $('#bio-alt'), pb = $('#offer-bio'), sk = $('#offer-skip'),
    tt = $('#offer-t'), nt = $('#offer-note');
  if (b) b.textContent = t('bioOpen');
  if (a) a.textContent = t('bioUsePw');
  if (pb) pb.textContent = t('bioOpen');
  if (sk) sk.textContent = t('bioNotNow');
  if (tt) tt.textContent = t('bioOfferT');
  if (nt) nt.textContent = t('bioOfferNote');
}
function setLang(l) {
  lang = l === 'en' ? 'en' : 'ar';
  setTimeout(refreshBioLabels, 0);
  local.prefs.lang = lang;
  saveLocal();
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  $('#btn-lang').textContent = lang === 'ar' ? 'EN' : 'ع';
  $('#brand-sub').textContent = t('hq');
  $('#btn-view-txt').textContent = ui.view === '3d' ? t('board2d') : t('view3d');
  $('#btn-settings').textContent = t('settings');
  $('#btn-dash').textContent = t('dash');
  renderAll();
  refreshSheet();
}

function setView(v) {
  ui.view = v === '2d' ? '2d' : '3d';
  local.prefs.view = ui.view;
  saveLocal();
  const canvas = $('#stage'), map = $('#map2d');
  canvas.hidden = ui.view !== '3d';
  map.hidden = ui.view !== '2d';
  $('#btn-view').setAttribute('aria-pressed', ui.view === '2d' ? 'true' : 'false');
  $('#btn-view-txt').textContent = ui.view === '3d' ? t('board2d') : t('view3d');
  $('#hint').hidden = ui.view !== '3d';
  renderBusyPill();
  if (ui.view === '2d') { renderMap2d(); dockBars(true); }
  else { dockBars(false); initOffice(); if (office) { office.resize(); office.reset(); } }
}

function renderStamp() {
  const stamp = $('#stamp');
  if (!DATA) { stamp.textContent = '—'; return; }
  const pending = actions.filter(a => stateOfAction(a) !== 'applied').length;
  stamp.textContent = (DATA.generated_label || '—') + (pending ? ' · ' + pending + ' ' + t('queue') : '');
  stamp.className = 'stamp' + (pending ? ' warn' : '');
}

function renderRail() {
  const c = counts();
  const rail = $('#rail');
  rail.textContent = '';
  const items = [
    { id: 'office', label: t('office'), ic: '◆', fn: () => { if (ui.view === '3d' && office) office.reset(); else setView('3d'); closeSheet(); } },
    { id: 'team', label: t('team'), ic: '◍', cnt: peopleList().length, fn: teamSheet },
    { id: 'tasks', label: t('tasks'), ic: '▤', cnt: c.open, fn: () => tasksSheet() },
    { id: 'leads', label: t('leads'), ic: '◈', cnt: ((DATA && DATA.followups) || []).length, fn: leadsSheet },
    { id: 'depts', label: t('depts'), ic: '❖', cnt: deptStats().length, fn: deptsSheet }
  ];
  items.forEach(it => {
    const b = el('button', 'rail-btn');
    b.type = 'button';
    b.appendChild(el('span', 'ic', it.ic));
    b.appendChild(el('span', null, it.label));
    if (it.cnt != null) b.appendChild(el('span', 'cnt', String(it.cnt)));
    b.addEventListener('click', it.fn);
    rail.appendChild(b);
  });
}

function renderStrip() {
  const c = counts();
  const strip = $('#daystrip');
  strip.textContent = '';
  const items = [
    { cls: 'late', n: c.late, label: t('late'), fn: () => { ui.filter = 'late'; tasksSheet(); } },
    { cls: 'today', n: c.today, label: t('today'), fn: () => { ui.filter = 'today'; tasksSheet(); } },
    { cls: 'wait', n: c.waitYou, label: t('waitingYou'), fn: () => { ui.filter = 'review'; tasksSheet(); } },
    { cls: '', n: c.open, label: t('open'), fn: () => { ui.filter = 'all'; tasksSheet(); } }
  ];
  items.forEach((it, i) => {
    if (i) strip.appendChild(el('span', 'ds-sep'));
    const b = el('button', 'ds-item ' + it.cls);
    b.type = 'button';
    b.appendChild(el('span', 'ds-dot'));
    b.appendChild(el('b', null, String(it.n)));
    b.appendChild(el('span', null, it.label));
    b.addEventListener('click', it.fn);
    strip.appendChild(b);
  });
}

function dockBars(inMap) {
  const strip = $('#daystrip'), rail = $('#rail'), map = $('#map2d'), hq = $('#hq');
  if (!strip || !rail || !map || !hq) return;
  if (inMap) {
    const foot = map.querySelector('.m2d-foot');
    if (foot && strip.parentNode !== foot) { foot.appendChild(strip); foot.appendChild(rail); }
  } else if (strip.parentNode !== hq) {
    hq.insertBefore(strip, map);
    hq.insertBefore(rail, map);
  }
}

function renderMap2d() {
  const map = $('#map2d');
  let sc = map.querySelector('.m2d-scroll');
  if (!sc) {
    sc = el('div', 'm2d-scroll');
    map.appendChild(sc);
    map.appendChild(el('div', 'm2d-foot'));
  }
  sc.textContent = '';
  const head = el('div', 'map2d-head');
  const ttl = el('div');
  ttl.appendChild(el('h2', null, lang === 'ar' ? 'المقر' : 'HQ'));
  ttl.appendChild(el('p', null, lang === 'ar' ? 'لوحة 2D — كل حاجة بنفس الوظائف' : '2D board — same functions'));
  head.appendChild(ttl);
  const open3d = el('button', 'btn gold', lang === 'ar' ? 'افتح المقر 3D' : 'Open the 3D HQ');
  open3d.type = 'button';
  open3d.addEventListener('click', () => { setView('3d'); initOffice(); });
  head.appendChild(open3d);
  sc.appendChild(head);
  const wrap = el('div', 'map2d-in');
  const c = counts();
  const rooms = [
    { id: 'reception', name: lang === 'ar' ? 'الاستقبال' : 'Reception', accent: '#c9a227',
      sub: (lang === 'ar' ? 'نظرة سريعة: ' : 'Quick read: ') + c.open + ' ' + t('open') + ' · ' + c.late + ' ' + t('late'), fn: () => roomSheet('reception') }
  ];
  deptStats().forEach(d => {
    rooms.push({
      id: d.id, name: d.name[lang], accent: d.color,
      k: d.virtual ? (lang === 'ar' ? 'مجموعة' : 'Group') : t('zone'),
      sub: d.virtual
        ? (d.projects.length + (lang === 'ar' ? ' مشروع من غير علامة' : ' unbranded projects'))
        : (d.project ? (d.project.summary || '') : (lang === 'ar' ? 'مفيش مشروع مربوط' : 'No linked project')),
      chips: [d.open + ' ' + t('open'), d.late + ' ' + t('late'), d.done + ' ' + t('done')],
      people: peopleStats().filter(p => p.dept === d.id || p.dept === 'all'),
      fn: () => deptSheet(d.id)
    });
  });
  rooms.push({
    id: 'board', name: lang === 'ar' ? 'لوحة المهام' : 'Task board', accent: '#c478dc', k: lang === 'ar' ? 'غرفة' : 'Room',
    chips: [c.late + ' ' + t('late'), c.today + ' ' + t('today'), c.waitYou + ' ' + t('waitingYou'), c.open + ' ' + t('open')],
    fn: () => tasksSheet()
  });
  rooms.push({
    id: 'meeting', name: lang === 'ar' ? 'غرفة الاجتماعات' : 'Meeting room', accent: '#6aa6e0', k: lang === 'ar' ? 'غرفة' : 'Room',
    sub: lang === 'ar' ? 'مفيش كاليندر متصل' : 'No calendar connected', fn: () => roomSheet('meeting')
  });

  rooms.forEach((r, i) => {
    const card = el('div', 'room');
    card.style.setProperty('--room-accent', r.accent);
    card.style.animationDelay = (i * 40) + 'ms';
    const h = el('div', 'room-h');
    h.appendChild(el('div', 'room-name', r.name));
    if (r.k) h.appendChild(el('div', 'room-k', r.k));
    card.appendChild(h);
    if (r.sub) card.appendChild(el('div', 'room-sub', r.sub));
    if (r.chips) {
      const f = el('div', 'room-foot');
      r.chips.forEach(x => f.appendChild(pill(x)));
      card.appendChild(f);
    }
    if (r.people && r.people.length) {
      const pp = el('div', 'room-people');
      r.people.forEach(p => {
        const chip = el('button', 'pchip');
        chip.type = 'button';
        const d = el('span', 'pdot');
        d.style.setProperty('--dot', p.color);
        chip.appendChild(d);
        chip.appendChild(el('span', null, p.name[lang]));
        chip.addEventListener('click', ev => { ev.stopPropagation(); personSheet(p.id); });
        pp.appendChild(chip);
      });
      card.appendChild(pp);
    }
    card.addEventListener('click', r.fn);
    wrap.appendChild(card);
  });
  sc.appendChild(wrap);
  dockBars(true);
}

function officeModel() {
  const ps = peopleStats();
  const ds = deptStats();
  const c = counts();
  return {
    lang,
    people: ps.map(p => ({
      id: p.id, dept: p.dept, name: p.name[lang], color: p.color, ai: !!p.ai,
      label: p.ai ? (lang === 'ar' ? 'مساعد AI متصل' : 'AI assistant') : p.role[lang].split('/')[0].trim(),
      metrics: p.open + ' ' + t('open') + ' · ' + p.late + ' ' + t('late'),
      status: p.open === 0
        ? (lang === 'ar' ? 'متاح' : 'Available')
        : (lang === 'ar' ? 'شغال على ' + p.open + (p.open === 1 ? ' مهمة' : ' مهام') : 'Working on ' + p.open)
          + (p.late ? (lang === 'ar' ? ' · ' + p.late + ' متأخر' : ' · ' + p.late + ' late') : ''),
      busy: p.open > 0
    })),
    busyNow: ps.filter(p => p.open > 0).length,
    depts: ds.map(d => ({ id: d.id, name: d.name[lang], metrics: d.open + ' ' + t('open') + ' · ' + d.late + ' ' + t('late') })),
    board: { late: c.late, today: c.today, waitYou: c.waitYou, open: c.open }
  };
}

/* «شغالين دلوقتي» — the number of people who have work open right now */
function renderBusyPill() {
  const pill = $('#busy-pill'), lbl = $('#busy-lbl'), num = $('#busy-n');
  if (!pill) return;
  const busy = peopleStats().filter(p => p.open > 0).length;
  if (lbl) lbl.textContent = lang === 'ar' ? 'شغالين دلوقتي' : 'Working now';
  if (num) num.textContent = String(busy);
  pill.hidden = ui.view !== '3d';
}

function renderAll() {
  if (!DATA) return;
  renderStamp();
  renderRail();
  renderStrip();
  renderBusyPill();
  if (ui.view === '2d') renderMap2d();
  if (office) { try { office.update(officeModel()); } catch (e) { console.warn(e); } }
}

/* ============ snapshot refresh ============ */
let pwMem = null;
async function refreshSnapshot() {
  if (!pwMem) return false;
  try {
    const r = await fetch('assets/data.js', { cache: 'no-store' });
    if (!r.ok) return false;
    const txt = await r.text();
    const m = txt.match(/self\.VELA_PAYLOAD=([\s\S]*?);\s*$/);
    if (!m) return false;
    const fresh = JSON.parse(m[1]);
    const d = await decryptPayload(fresh, pwMem);
    if (!d || !d.generated_at) return false;
    if (DATA && DATA.generated_at && new Date(d.generated_at) <= new Date(DATA.generated_at)) return false;
    DATA = d;
    renderAll(); refreshSheet();
    return true;
  } catch (e) { return false; }
}

/* ============ sync loop ============ */
function startSync() {
  const tick = async () => {
    if (!DATA) return;
    let changed = await pullStatus();
    const pending = actions.filter(a => !a.sent && stateOfAction(a) !== 'applied');
    for (const a of pending) { await pushAction(a); changed = true; }
    if (changed) { saveActions(); renderAll(); refreshSheet(); }
  };
  tick();
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('online', tick);
}

/* ============ boot ============ */
function showLock(msg) {
  $('#boot').hidden = true;
  $('#hq').hidden = true;
  $('#lock').hidden = false;
  const err = $('#lock-err');
  if (msg) { err.textContent = msg; err.hidden = false; } else { err.hidden = true; }
}

function showApp() {
  $('#boot').hidden = true;
  $('#lock').hidden = true;
  $('#hq').hidden = false;
  setLang(local.prefs.lang || 'ar');
  const narrow = Math.min(window.innerWidth, window.innerHeight) < 420;
  const want2d = local.prefs.view === '2d' || !webglOk() || narrow;
  const ld = $('#office-loader');
  if (!want2d && ld) { ld.hidden = false; ld.classList.remove('done'); }
  setView(want2d ? '2d' : '3d');
  if (!want2d) initOffice();
  renderAll();
  startSync();
  setTimeout(() => { $('#hint').hidden = ui.view !== '3d'; }, 60);
  setTimeout(() => { $('#hint').hidden = true; }, 7000);
}

/* dashboard = the same app one click away: same origin, same session (vela.sess.v1), same data.js.
   index.html links back to hq.html, so hq never frames it (no nested copy, no loop). */
function goDashboard() { location.href = '/index.html'; }

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

function initOffice() {
  if (office) return;
  const loader = $('#office-loader');
  if (loader) { loader.hidden = false; loader.classList.remove('done'); }
  // let the loader paint before the (blocking) scene build
  requestAnimationFrame(() => setTimeout(buildOffice, 0));
}

function buildOffice() {
  if (office) return;
  const loader = $('#office-loader');
  try {
    office = createOffice($('#stage'), {
      onSelect: hit => {
        if (!hit) return;
        if (hit.type === 'person') personSheet(hit.id);
        else if (hit.type === 'dept') deptSheet(hit.id);
        else if (hit.type === 'board') { tasksSheet(); }
        else if (hit.type === 'room') roomSheet(hit.id);
      }
    });
    office.update(officeModel());
  } catch (e) {
    office = null;
    setView('2d');
    toast(lang === 'ar' ? 'المتصفح مش بيدعم 3D — فتحنا لوحة 2D' : 'No WebGL here — 2D board opened', true);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!loader) return;
    loader.classList.add('done');
    setTimeout(() => { loader.hidden = true; }, 380);
  }));
}

function wireEvents() {
  $('#unlock-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = $('#unlock-btn'), input = $('#pw');
    const pw = input.value;
    if (!pw) return;
    btn.disabled = true;
    const payload = self.VELA_PAYLOAD;
    if (!payload) { showLock(lang === 'ar' ? 'ملف البيانات مش موجود' : 'Payload missing'); btn.disabled = false; return; }
    try {
      DATA = await decryptPayload(payload, pw);
      pwMem = pw;
      saveSession(pw);
      input.value = '';
      setBioState('');
      showApp();
      offerBioOnce();
    } catch (e) {
      $('#lock-err').textContent = t('passwordWrong');
      $('#lock-err').hidden = false;
      input.select();
    } finally { btn.disabled = false; }
  });

  $('#bio-btn').addEventListener('click', bioAssert);
  $('#bio-alt').addEventListener('click', () => { setBioState(''); showPwForm(); });
  $('#offer-bio').addEventListener('click', bioEnroll);
  $('#offer-skip').addEventListener('click', hideBioOffer);

  $('#btn-lang').addEventListener('click', () => setLang(lang === 'ar' ? 'en' : 'ar'));
  $('#btn-view').addEventListener('click', () => setView(ui.view === '3d' ? '2d' : '3d'));
  $('#btn-settings').addEventListener('click', settingsSheet);
  $('#sheet-x').addEventListener('click', closeSheet);
  $('#sheet-scrim').addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    closeSheet();
  });
}

async function boot() {
  loadLocal();
  wireEvents();
  const payload = self.VELA_PAYLOAD;
  if (!payload) {
    showLock(lang === 'ar' ? 'مفيش ملف بيانات — ارفع assets/data.js' : 'No payload file — upload assets/data.js');
    return;
  }
  const sess = readSession();
  if (sess) {
    try {
      DATA = await decryptPayload(payload, sess.pw);
      pwMem = sess.pw;
      showApp();
      return;
    } catch (e) { /* fall through to lock */ }
  }
  showLock();
  renderLockBio();
}

boot();

/* ============ deep links + small public api ============ */
function routeHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (!h) return;
  const [key, val] = h.split('=');
  const map = {
    tasks: () => tasksSheet(), team: teamSheet, leads: leadsSheet, depts: deptsSheet, settings: settingsSheet,
    person: () => val && personSheet(val), dept: () => val && deptSheet(val), board: () => tasksSheet(),
    meeting: () => roomSheet('meeting'), reception: () => roomSheet('reception'), case: () => val && caseSheet(val),
    dashboard: () => goDashboard()
  };
  const fn = map[key];
  if (fn) setTimeout(() => { try { fn(); } catch (e) { /* ignore */ } }, 320);
}
window.addEventListener('hashchange', routeHash);
const _showApp = showApp;
showApp = function () { _showApp(); routeHash(); };

window.VELA_HQ = {
  open: {
    person: personSheet, dept: deptSheet, tasks: () => tasksSheet(), leads: leadsSheet, team: teamSheet,
    depts: deptsSheet, settings: settingsSheet, room: roomSheet, case: caseSheet
  },
  focus: (kind, id) => { if (office) office.focus(kind, id); },
  reset: () => { if (office) office.reset(); },
  view: setView, lang: setLang, close: closeSheet, refresh: refreshSnapshot,
  say: (id, text) => { if (office && office.say) office.say(id, text); },
  dashboard: goDashboard,
  info: () => ({
    lang, view: ui.view, hasData: !!DATA,
    stamp: DATA ? DATA.generated_label : null,
    counts: counts(),
    people: peopleStats().map(p => ({ id: p.id, open: p.open, late: p.late, review: p.review })),
    depts: deptStats().map(d => ({ id: d.id, open: d.open, late: d.late, done: d.done })),
    tasks: tasksAll().map(t => ({ id: t.id, bucket: t.bucket, done: t.done, assignee: t.assignee, overdue: t.overdue })),
    queue: actions.map(a => ({ type: a.type, id: a.id, sent: !!a.sent, state: stateOfAction(a) })),
    local: { people: (local.people || []).length, depts: (local.depts || []).length, handoffs: (local.handoffs || []).length, stages: Object.keys(local.stage || {}).length }
  })
};
