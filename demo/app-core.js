/* ============ 核心：共享工具、导航、初始化调度、云端同步 ============ */
window.WB = (function () {
  "use strict";
  const S = window.SEEDED || {};

  /* 需要云端同步的用户数据键 */
  const SYNC_KEYS = [
    "wb_events", "wb_todos", "wb_schedule_week", "wb_checkins", "wb_burn", "wb_diet", "wb_workout_plan", "wb_workout_week", "wb_holidays", "wb_kb_fav", "wb_user_content", "wb_ai_content",
  ];

  const inits = [];
  const renders = {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const KEYS = {
    events: "wb_events", todos: "wb_todos", schedule: "wb_schedule",
    checkins: "wb_checkins", theme: "wb_theme",
    burn: "wb_burn", diet: "wb_diet", pomo: "wb_pomo", plan: "wb_workout_plan", week: "wb_workout_week", unitsRates: "wb_units_rates", scheduleWeek: "wb_schedule_week", holidays: "wb_holidays", kbFav: "wb_kb_fav",
  };

  const load = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  const save = (k, v) => {
    localStorage.setItem(k, JSON.stringify(v));
    if (Sync.enabled()) Sync.schedulePush();
  };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;

  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => fmt(new Date());
  const WD = ["日", "一", "二", "三", "四", "五", "六"];

  function openModal(id) { $("#" + id).classList.add("open"); }
  function closeModal(id) { $("#" + id).classList.remove("open"); }

  /* 轻提示 */
  function toast(msg) {
    let t = $("#wbToast");
    if (!t) { t = document.createElement("div"); t.id = "wbToast"; t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove("show"), 2200);
  }

  /* 密码哈希（用于区分账号，非加密用途） */
  async function hashPass(str) {
    try {
      if (window.crypto && window.crypto.subtle) {
        const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (e) {}
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return "f" + h.toString(16);
  }

  /* 重新渲染（云端拉取后刷新各板块） */
  function registerRender(name, fn) { renders[name] = fn; }
  function rerenderAll() {
    Object.values(renders).forEach((fn) => { try { fn(); } catch (e) { console.error("render error", e); } });
    renderHeroStats();
  }

  /* ============ 云端同步 ============ */
  const Sync = (function () {
    const AKEY = "wb_sync_account", HKEY = "wb_sync_hash", EKEY = "wb_sync_enabled";
    let account = null, hash = null, lastSyncAt = 0, lastPullAt = 0, pushTimer = null, pullTimer = null;

    function isOn() { return localStorage.getItem(EKEY) === "1" && !!localStorage.getItem(AKEY); }
    function enabled() { return isOn(); }
    function info() {
      let last = "尚未同步";
      if (lastSyncAt) { const d = new Date(lastSyncAt); last = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
      return { account: localStorage.getItem(AKEY) || "", state: "已连接", last };
    }
    async function enable(acc, pass) {
      account = acc.trim();
      hash = await hashPass(account + ":" + (pass || ""));
      localStorage.setItem(AKEY, account);
      localStorage.setItem(HKEY, hash);
      localStorage.setItem(EKEY, "1");
      await pull(true);
      await push(true);
      startTimers();
      updateSyncDot();
    }
    function disable() {
      localStorage.setItem(EKEY, "0");
      if (pullTimer) { clearInterval(pullTimer); pullTimer = null; }
    }
    async function pull(silent) {
      if (!isOn()) return;
      account = localStorage.getItem(AKEY); hash = localStorage.getItem(HKEY);
      try {
        const r = await fetch(`/api/sync?a=${encodeURIComponent(account)}&h=${encodeURIComponent(hash)}`);
        const j = await r.json();
        if (!j.ok) { if (j.error === "auth") { toast("同步密码不符，已退出同步"); disable(); updateSyncDot(); } return; }
        if (j.data) {
          const changed = !lastPullAt || (j.updatedAt || 0) > lastPullAt;
          SYNC_KEYS.forEach((k) => { if (k in j.data) localStorage.setItem(k, JSON.stringify(j.data[k])); });
          lastPullAt = j.updatedAt || 0;
          if (changed) { rerenderAll(); if (!silent) toast("已从云端更新"); }
        }
        lastSyncAt = Date.now();
        updateSyncDot();
      } catch (e) { /* 离线，稍后重试 */ }
    }
    async function push(force) {
      if (!isOn()) return;
      account = localStorage.getItem(AKEY); hash = localStorage.getItem(HKEY);
      const data = {};
      SYNC_KEYS.forEach((k) => { const v = localStorage.getItem(k); if (v) { try { data[k] = JSON.parse(v); } catch (e) {} } });
      try {
        const r = await fetch("/api/sync", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ a: account, h: hash, data }),
        });
        const j = await r.json();
        if (j.ok) { lastSyncAt = j.updatedAt; lastPullAt = Math.max(lastPullAt, j.updatedAt || 0); updateSyncDot(); }
        else if (j.error === "auth") { toast("同步密码不符，已退出同步"); disable(); updateSyncDot(); }
      } catch (e) { /* 离线 */ }
    }
    function schedulePush() {
      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(() => push(false), 600);
    }
    function startTimers() {
      if (pullTimer) return;
      pullTimer = setInterval(() => { if (document.visibilityState === "visible") pull(false); }, 20000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pull(false); });
      window.addEventListener("online", () => { pull(false); push(false); });
    }
    function startup() {
      if (!isOn()) return;
      account = localStorage.getItem(AKEY); hash = localStorage.getItem(HKEY);
      pull(true).then(() => push(false)).then(startTimers);
      updateSyncDot();
    }
    function updateSyncDot() {
      const btn = $("#syncBtn");
      if (btn) btn.classList.toggle("on", isOn());
    }
    return { enabled, info, enable, disable, push, pull, startup, schedulePush, updateSyncDot };
  })();

  /* ============ 全局收藏 / 笔记 / 用户内容 / AI 每日生成 ============ */
  const KBF_KEY = "wb_kb_fav";
  const USER_KEY = "wb_user_content";   // { modKey: [ {uid, ...fields} ] }
  const AI_CONTENT_KEY = "wb_ai_content"; // { dateStr: { modKey: [ {uid, ...fields} ] } }
  let KB_INDEX = {};
  let CONTENT = {};
  const CONTENT_RENDERERS = {};

  const MOD_LABEL = { "en-l": "听力资源", "en-w": "单词", "en-e": "地道表达", "skills": "技能卡", "ex-w": "表达词", "ex-s": "思维结构", "ex-sp": "演讲稿", "ex-iv": "面试题", "design": "设计技巧", "book": "书籍", "movie": "电影", "game": "小游戏", "craft": "手工" };

  const CONTENT_DEFS = {
    "en-l": { getSeed: () => (S.english || {}).listening || [], prefix: "en-l-", cat: "英语听力", titleOf: (r) => r.title, textOf: (r) => r.desc, urlOf: (r) => r.url },
    "en-w": { getSeed: () => (S.english || {}).words || [], prefix: "en-w-", cat: "英语单词", titleOf: (w) => w.en, textOf: (w) => (w.zh || "") + " " + (w.tip || ""), urlOf: () => "" },
    "en-e": { getSeed: () => (S.english || {}).expressions || [], prefix: "en-e-", cat: "英语表达", titleOf: (w) => w.en, textOf: (w) => (w.zh || "") + " " + (w.tip || ""), urlOf: () => "" },
    "skills": { getSeed: () => S.skills || [], prefix: "skills-", seedId: (s) => s.key, cat: (s) => (s.cat === "ai" ? "AI 技能" : "产品技能"), titleOf: (s) => s.title, textOf: (s) => s.desc, urlOf: (s) => s.url },
    "ex-w": { getSeed: () => (S.expression || {}).words || [], prefix: "ex-w-", cat: "表达词", titleOf: (w) => w.phrase, textOf: (w) => (w.mean || "") + " 例：" + (w.ex || ""), urlOf: () => "" },
    "ex-s": { getSeed: () => (S.expression || {}).structures || [], prefix: "ex-s-", cat: "思维结构", titleOf: (s) => s.name, textOf: (s) => s.desc, urlOf: () => "" },
    "ex-sp": { getSeed: () => (S.expression || {}).speeches || [], prefix: "ex-sp-", cat: "演讲稿", titleOf: (s) => s.topic, textOf: (s) => (s.outline || []).join("；") + (s.tip ? " 提示：" + s.tip : ""), urlOf: () => "" },
    "ex-iv": { getSeed: () => (S.expression || {}).interviews || [], prefix: "ex-iv-", cat: "面试题", titleOf: (v) => v.q, textOf: (v) => v.a, urlOf: () => "" },
    "design": { getSeed: () => S.design || [], prefix: "design-", cat: "设计", titleOf: (d) => d.title, textOf: (d) => d.desc, urlOf: (d) => d.url },
    "book": { getSeed: () => S.books || [], prefix: "book-", cat: "书籍", titleOf: (b) => b.name, textOf: (b) => b.note || "", urlOf: (b) => b.url },
    "movie": { getSeed: () => S.movies || [], prefix: "movie-", cat: "电影", titleOf: (m) => m.name, textOf: (m) => m.note || "", urlOf: (m) => m.url },
    "game": { getSeed: () => S.games || [], prefix: "game-", cat: "游戏", titleOf: (g) => g.name, textOf: (g) => g.desc || "", urlOf: (g) => g.url },
    "craft": { getSeed: () => S.crafts || [], prefix: "craft-", cat: "手工", titleOf: (c) => c.name, textOf: (c) => c.desc || "", urlOf: (c) => c.url },
  };

  function rebuildKBIndex() {
    const user = load(USER_KEY, {});
    const ai = load(AI_CONTENT_KEY, {});
    const today = todayStr();
    KB_INDEX = {};
    CONTENT = {};
    Object.keys(CONTENT_DEFS).forEach((mk) => {
      const def = CONTENT_DEFS[mk];
      const arr = [];
      (def.getSeed() || []).forEach((item, i) => arr.push({ id: def.seedId ? def.seedId(item) : def.prefix + i, item }));
      (user[mk] || []).forEach((item) => { if (item && item.uid) arr.push({ id: item.uid, item }); });
      (ai[today] && ai[today][mk] || []).forEach((item) => { if (item && item.uid) arr.push({ id: item.uid, item }); });
      CONTENT[mk] = arr;
      arr.forEach(({ id, item }) => {
        KB_INDEX[id] = { id, title: def.titleOf(item) || "", text: def.textOf(item) || "", url: def.urlOf(item) || "", cat: (typeof def.cat === "function" ? def.cat(item) : def.cat) || "" };
      });
    });
  }
  rebuildKBIndex();

  const KB = (function () {
    let onChange = null;
    const load = () => WB.load(KBF_KEY, {});
    const save = (o) => WB.save(KBF_KEY, o);
    function isFav(id) { const f = load(); return !!(f[id] && f[id].fav); }
    function getNote(id) { const f = load(); return (f[id] && f[id].note) || ""; }
    function favEntries() {
      const f = load();
      return Object.keys(f).map((id) => ({ id, fav: !!(f[id] && f[id].fav), note: (f[id] && f[id].note) || "" }))
        .filter((x) => x.fav || (x.note || "").trim());
    }
    function setEntry(id, patch) {
      const f = load(); const cur = f[id] || {};
      const next = Object.assign({}, cur, patch);
      if (!next.fav && !(next.note || "").trim()) delete f[id];
      else f[id] = next;
      save(f); refreshDom(id); if (onChange) onChange();
    }
    function toggleFav(id) { const now = !isFav(id); setEntry(id, { fav: now }); WB.toast(now ? "已收藏 ★" : "已取消收藏"); }
    function removeEntry(id) { const f = load(); delete f[id]; save(f); WB.toast("已移出收藏"); refreshDom(id); if (onChange) onChange(); }
    function saveNote(id, txt) {
      txt = (txt || "").trim(); const f = load(); const cur = f[id] || {};
      if (!cur.fav && !txt) delete f[id]; else f[id] = { fav: cur.fav !== false, note: txt };
      save(f); refreshDom(id); if (onChange) onChange();
      WB.toast(txt ? "笔记已保存" : "笔记已清空");
    }
    function openNote(id) {
      const it = KB_INDEX[id];
      $("#kbNoteTitle").textContent = "记笔记";
      $("#kbNoteRef").textContent = it ? it.title : "";
      const inp = $("#kbNoteInput");
      inp.value = getNote(id);
      inp.dataset.kb = id;
      WB.openModal("modal-kbnote");
      setTimeout(() => { try { inp.focus(); } catch (e) {} }, 60);
    }
    function refreshDom(id) {
      const fav = isFav(id), note = getNote(id);
      $$(`[data-kb="${id}"]`).forEach((el) => {
        el.classList.toggle("kb-faved", fav);
        const fb = el.querySelector(".kb-fav"); if (fb) fb.classList.toggle("on", fav);
        const show = el.querySelector(".kb-note-show");
        if (show) { if (note) { show.querySelector("span").textContent = note; show.style.display = ""; } else show.style.display = "none"; }
      });
    }
    function controls(id, opts) {
      opts = opts || {};
      const fav = isFav(id);
      const box = opts.row ? "kb-acts-row" : "kb-acts";
      const favBtn = `<button class="kb-fav ${fav ? "on" : ""}" data-kb="${id}" data-act="fav" title="收藏">${WB.icon("star")}</button>`;
      const noteBtn = `<button class="kb-note" data-kb="${id}" data-act="note" title="记笔记">${WB.icon("pencil")}</button>`;
      const unfavBtn = opts.unfav ? `<button class="kb-unfav" data-kb="${id}" data-act="unfav" title="移出收藏">${WB.icon("x")}</button>` : "";
      return `<div class="${box}">${favBtn}${noteBtn}${unfavBtn}</div>`;
    }
    function noteShow(id) {
      const n = getNote(id);
      return `<div class="kb-note-show"${n ? "" : ' style="display:none"'}>${WB.icon("pencil")}<span>${WB.esc(n)}</span></div>`;
    }
    function cls(id) { return isFav(id) ? "kb-faved" : ""; }
    function initNoteModal() {
      const btn = $("#kbNoteSave");
      if (!btn || btn._kbwired) return;
      btn._kbwired = true;
      btn.addEventListener("click", () => {
        const inp = $("#kbNoteInput"); const id = inp.dataset.kb; if (!id) return;
        saveNote(id, inp.value);
        WB.closeModal("modal-kbnote");
      });
    }
    return {
      key: KBF_KEY,
      get index() { return KB_INDEX; },
      merged: (mk) => CONTENT[mk] || [],
      rebuild: rebuildKBIndex,
      load, save, isFav, getNote, favEntries,
      toggleFav, removeEntry, saveNote, openNote, refreshDom, controls, noteShow, cls, initNoteModal,
      set onChange(fn) { onChange = fn; },
    };
  })();

  function setContentRenderer(mk, fn) { CONTENT_RENDERERS[mk] = fn; }
  function rerenderModule(mk) { if (CONTENT_RENDERERS[mk]) try { CONTENT_RENDERERS[mk](); } catch (e) { console.error(e); } }

  /* AI 文本生成客户端（密钥仅存本浏览器，由服务器转发） */
  async function gen(cfg, prompt) {
    const r = await fetch("/api/gen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: cfg.provider || "qwen", apiKey: cfg.apiKey, model: cfg.textModel || "", baseUrl: cfg.baseUrl, prompt }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || "生成失败");
    return j;
  }

  /* ============ 用户添加内容 ============ */
  const ADD_FIELDS = {
    "en-l": [{ k: "title", label: "名称 / 标题" }, { k: "desc", label: "简介" }, { k: "url", label: "链接（可选）", type: "url" }],
    "en-w": [{ k: "en", label: "英文" }, { k: "zh", label: "中文释义" }, { k: "tip", label: "例句（可选）" }],
    "en-e": [{ k: "en", label: "英文表达" }, { k: "zh", label: "中文释义" }, { k: "tip", label: "例句（可选）" }],
    "skills": [{ k: "title", label: "标题" }, { k: "tag", label: "标签" }, { k: "desc", label: "简介" }, { k: "url", label: "链接（可选）", type: "url" }, { k: "cat", label: "分类", type: "select", opts: [["pm", "产品经理"], ["ai", "AI 时代"]] }],
    "ex-w": [{ k: "phrase", label: "词语 / 句子" }, { k: "mean", label: "含义" }, { k: "ex", label: "例句（可选）" }],
    "ex-s": [{ k: "name", label: "结构名" }, { k: "desc", label: "说明" }, { k: "steps", label: "步骤（每行一条）", type: "multiline" }],
    "ex-sp": [{ k: "topic", label: "演讲主题" }, { k: "outline", label: "提纲（每行一条）", type: "multiline" }, { k: "tip", label: "提示（可选）" }],
    "ex-iv": [{ k: "q", label: "问题" }, { k: "a", label: "回答要点", type: "multiline" }],
    "design": [{ k: "tag", label: "标签" }, { k: "title", label: "标题" }, { k: "desc", label: "说明" }, { k: "url", label: "链接（可选）", type: "url" }],
    "book": [{ k: "name", label: "书名" }, { k: "note", label: "推荐语（可选）" }, { k: "url", label: "链接（可选）", type: "url" }],
    "movie": [{ k: "name", label: "片名" }, { k: "note", label: "推荐语（可选）" }, { k: "url", label: "链接（可选）", type: "url" }],
    "game": [{ k: "name", label: "名称" }, { k: "desc", label: "简介" }, { k: "url", label: "链接（可选）", type: "url" }],
    "craft": [{ k: "name", label: "名称" }, { k: "desc", label: "简介" }, { k: "url", label: "链接（可选）", type: "url" }],
  };
  function initAddModal() {
    if ($("#modal-add")) return;
    const m = document.createElement("div");
    m.className = "modal"; m.id = "modal-add";
    m.innerHTML = `<div class="modal-box small">
      <div class="modal-head"><h3 id="addTitle">添加</h3><button class="icon-btn closeModal" data-close="modal-add"><svg class="ico"><use href="#ico-x"/></svg></button></div>
      <div class="modal-body"><div id="addBody"></div></div>
      <div class="form-actions"><button type="button" class="mini-btn" data-close="modal-add">取消</button><button type="button" class="mini-btn solid" id="addSave">保存</button></div>
    </div>`;
    document.body.appendChild(m);
    $("#addSave").addEventListener("click", saveAdd);
  }
  function openAdd(modKey) {
    const def = ADD_FIELDS[modKey]; if (!def) return;
    $("#addTitle").textContent = "添加" + (MOD_LABEL[modKey] || "");
    $("#addBody").innerHTML = def.map((f) => {
      if (f.type === "select") return `<label>${f.label}<select data-f="${f.k}">${f.opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`;
      if (f.type === "multiline") return `<label>${f.label}<textarea data-f="${f.k}" rows="3" placeholder="每行一条"></textarea></label>`;
      return `<label>${f.label}<input type="${f.type || "text"}" data-f="${f.k}" placeholder="${f.label}" /></label>`;
    }).join("");
    $("#addBody").dataset.mod = modKey;
    WB.openModal("modal-add");
    setTimeout(() => { const f = $("#addBody").querySelector("input,textarea,select"); if (f) try { f.focus(); } catch (e) {} }, 60);
  }
  function saveAdd() {
    const mod = $("#addBody").dataset.mod; const def = ADD_FIELDS[mod]; if (!mod || !def) return;
    const item = {};
    let ok = true;
    def.forEach((f) => {
      const v = (($("#addBody [data-f='" + f.k + "']").value) || "").trim();
      if (f.type === "multiline") {
        if (f.k === "steps" || f.k === "outline") item[f.k] = v.split("\n").map((s) => s.trim()).filter(Boolean);
        else item[f.k] = v;
      } else {
        item[f.k] = v;
        if (f.type !== "url" && !v) ok = false;
      }
    });
    if (!ok) { WB.toast("请填写必填项"); return; }
    item.uid = "u-" + mod + "-" + WB.uid();
    const store = WB.load(USER_KEY, {}); if (!store[mod]) store[mod] = []; store[mod].push(item); WB.save(USER_KEY, store);
    KB.rebuild();
    WB.closeModal("modal-add");
    WB.toast("已添加，去「换一批」就能看到");
    rerenderModule(mod);
  }

  /* ============ AI 每日生成 ============ */
  const AI_PROMPTS = {
    "en-w": '请生成 5 个实用、地道的英语单词或短语（适合日常/职场），只输出一个 JSON 数组，每个元素格式：{"en":"英文","zh":"中文释义","tip":"一句英文例句"}。',
    "en-e": '请生成 5 个地道英语习语/表达（idioms），只输出一个 JSON 数组，每个元素：{"en":"英文表达","zh":"中文释义","tip":"一句英文例句"}。',
    "en-l": '请生成 5 个优质的英语听力/学习资源（播客、网站、频道等），只输出一个 JSON 数组，每个元素：{"title":"名称","desc":"一句话简介","url":"官网链接(没有就留空字符串)"}。',
    "skills": '请生成 4 个产品经理或 AI 应用相关的实用知识点，只输出一个 JSON 数组，每个元素：{"title":"标题","tag":"标签(如 PRD/需求/AI)","desc":"一句话简介","cat":"pm 或 ai"}。',
    "ex-w": '请生成 5 个提升表达力的中文词语/句式，只输出一个 JSON 数组，每个元素：{"phrase":"词语或句子","mean":"含义","ex":"例句"}。',
    "ex-s": '请生成 4 个表达/汇报用的结构框架，只输出一个 JSON 数组，每个元素：{"name":"结构名","desc":"说明","steps":["步骤1","步骤2","步骤3"]}。',
    "ex-sp": '请生成 4 个演讲主题提纲，只输出一个 JSON 数组，每个元素：{"topic":"主题","outline":["要点1","要点2","要点3"],"tip":"演讲提示"}。',
    "ex-iv": '请生成 4 个常见面试问答，只输出一个 JSON 数组，每个元素：{"q":"问题","a":"回答要点"}。',
    "design": '请生成 5 个 UI/产品设计技巧，只输出一个 JSON 数组，每个元素：{"tag":"标签","title":"标题","desc":"说明","url":""}。',
    "book": '请生成 5 本值得读的书，只输出一个 JSON 数组，每个元素：{"name":"书名","note":"一句话推荐语","url":""}。',
    "movie": '请生成 5 部经典或高分电影，只输出一个 JSON 数组，每个元素：{"name":"片名","note":"一句话推荐语","url":""}。',
    "game": '请生成 4 个好玩的在线小游戏/网站，只输出一个 JSON 数组，每个元素：{"name":"名称","desc":"简介","url":""}。',
    "craft": '请生成 4 个手工/绘画教程主题，只输出一个 JSON 数组，每个元素：{"name":"名称","desc":"简介","url":""}。',
  };
  function parseGenArray(text, modKey) {
    if (!text) return [];
    let s = String(text).trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    const m = s.match(/\[[\s\S]*\]/);
    if (!m) return [];
    let arr; try { arr = JSON.parse(m[0]); } catch (e) { return []; }
    if (!Array.isArray(arr)) arr = [arr];
    return arr.map((it) => normalizeGenItem(it, modKey)).filter(Boolean);
  }
  function normalizeGenItem(it, modKey) {
    if (!it || typeof it !== "object") return null;
    switch (modKey) {
      case "en-w": case "en-e": { const en = it.en || it.word || it.english || it.表达 || it.英文; if (!en) return null; return { en: String(en), zh: String(it.zh || it.中文 || it.meaning || ""), tip: String(it.tip || it.例句 || it.example || "") }; }
      case "en-l": { const title = it.title || it.name || it.标题; if (!title) return null; return { title: String(title), desc: String(it.desc || it.简介 || ""), url: String(it.url || it.链接 || "") }; }
      case "skills": { const title = it.title || it.标题; if (!title) return null; return { title: String(title), tag: String(it.tag || it.标签 || "通用"), desc: String(it.desc || it.简介 || ""), url: String(it.url || ""), cat: (it.cat === "ai" || it.分类 === "AI" || it.分类 === "ai") ? "ai" : "pm" }; }
      case "ex-w": { const phrase = it.phrase || it.词语 || it.句子; if (!phrase) return null; return { phrase: String(phrase), mean: String(it.mean || it.含义 || ""), ex: String(it.ex || it.例句 || "") }; }
      case "ex-s": { const name = it.name || it.结构 || it.名称; if (!name) return null; let steps = it.steps || it.步骤; if (typeof steps === "string") steps = steps.split(/[\n;；、]/).map((x) => x.trim()).filter(Boolean); if (!Array.isArray(steps)) steps = []; return { name: String(name), desc: String(it.desc || it.说明 || ""), steps }; }
      case "ex-sp": { const topic = it.topic || it.主题; if (!topic) return null; let outline = it.outline || it.提纲; if (typeof outline === "string") outline = outline.split(/[\n;；、]/).map((x) => x.trim()).filter(Boolean); if (!Array.isArray(outline)) outline = []; return { topic: String(topic), outline, tip: String(it.tip || it.提示 || "") }; }
      case "ex-iv": { const q = it.q || it.问题, a = it.a || it.回答; if (!q || !a) return null; return { q: String(q), a: String(a) }; }
      case "design": { const title = it.title || it.标题; if (!title) return null; return { tag: String(it.tag || it.标签 || "通用"), title: String(title), desc: String(it.desc || it.说明 || ""), url: String(it.url || "") }; }
      case "book": case "movie": { const name = it.name || it.书名 || it.片名 || it.名称; if (!name) return null; return { name: String(name), note: String(it.note || it.推荐语 || it.简介 || ""), url: String(it.url || "") }; }
      case "game": case "craft": { const name = it.name || it.名称; if (!name) return null; return { name: String(name), desc: String(it.desc || it.简介 || ""), url: String(it.url || "") }; }
    }
    return null;
  }
  async function genModule(modKey, opts) {
    opts = opts || {};
    const cfg = WB.loadAiCfg();
    if (!cfg || !cfg.apiKey) {
      if (!opts.silent) { WB.toast("请先在右上角 AI 设置里配置 Key"); if (WB.renderAiUI) { WB.renderAiUI(); WB.openModal("modal-ai"); } }
      return false;
    }
    const prompt = AI_PROMPTS[modKey]; if (!prompt) return false;
    if (!opts.silent) WB.toast("AI 正在生成「" + (MOD_LABEL[modKey] || modKey) + "」…");
    let j;
    try { j = await gen(cfg, prompt); } catch (e) { if (!opts.silent) WB.toast("生成请求失败"); return false; }
    if (!j || !j.ok) { if (!opts.silent) WB.toast("生成失败：" + (j && j.error ? j.error : "未知错误")); return false; }
    const items = parseGenArray(j.text, modKey);
    if (!items.length) { if (!opts.silent) WB.toast("AI 返回内容无法解析，请重试"); return false; }
    const ai = WB.load(AI_CONTENT_KEY, {});
    const today = WB.todayStr();
    if (!ai[today]) ai[today] = {};
    if (!ai[today][modKey]) ai[today][modKey] = [];
    items.forEach((it) => { it.uid = "a-" + modKey + "-" + WB.uid(); ai[today][modKey].push(it); });
    WB.save(AI_CONTENT_KEY, ai);
    KB.rebuild();
    if (!opts.silent) WB.toast("已生成 " + items.length + " 条「" + (MOD_LABEL[modKey] || modKey) + "」，去「换一批」查看");
    rerenderModule(modKey);
    return true;
  }

  /* ============ 时钟 + 主题 ============ */
  function tickClock() { const n = new Date(); $("#clock").textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`; }
  function setTheme(t) { document.documentElement.setAttribute("data-theme", t); save(KEYS.theme, t); }

  function renderHero() {
    const now = new Date();
    const h = now.getHours();
    const greet = h < 6 ? "凌晨好" : h < 12 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好";
    $("#helloText").textContent = `${greet}`;
    $("#todayDate").textContent = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · 星期${WD[now.getDay()]}`;
    const quotes = S.quotes || ["今天也要加油呀！"];
    $("#dailyQuote").textContent = `“${quotes[now.getDate() % quotes.length]}”`;
  }

  function renderHeroStats() {
    const events = load(KEYS.events, []).filter((e) => e.date >= todayStr()).length;
    const todos = load(KEYS.todos, []);
    const done = todos.filter((t) => t.done).length;
    const ck = load(KEYS.checkins, {});
    const streak = (() => { let s = 0; const d = new Date(); while (true) { const ds = fmt(d); if (ck[ds]) { s++; d.setDate(d.getDate() - 1); } else break; } return s; })();
    const box = $("#heroStats");
    if (box) box.innerHTML = `
      <div class="stat"><div class="num">${events}</div><div class="lbl">未来事件</div></div>
      <div class="stat"><div class="num">${done}/${todos.length}</div><div class="lbl">今日计划</div></div>
      <div class="stat"><div class="num">${streak}</div><div class="lbl">连续打卡</div></div>`;
  }

  /* ============ 打卡统计（合并：待办 / 运动跟练 / 时间安排） ============ */
  function getTodaySchSlots() {
    const today = todayStr();
    const hol = load(KEYS.holidays, {});
    if (hol && Array.isArray(hol[today])) return hol[today];
    const w = load(KEYS.scheduleWeek, null);
    if (!Array.isArray(w) || w.length !== 7) return [];
    const arr = w[new Date().getDay()] || [];
    return Array.isArray(arr) ? arr : [];
  }
  function getTodayWorkouts() {
    const w = load(KEYS.week, []);
    if (!Array.isArray(w) || w.length !== 7) return [];
    const arr = w[new Date().getDay()] || [];
    return Array.isArray(arr) ? arr : [];
  }
  function dayCompletion() {
    const today = todayStr();
    const todos = load(KEYS.todos, []);
    const sch = getTodaySchSlots();
    const wk = getTodayWorkouts();
    const items = [
      ...todos.map((t) => ({ done: !!t.done })),
      ...sch.map((s) => ({ done: s.lastDone === today })),
      ...wk.map((s) => ({ done: s.lastDone === today })),
    ];
    const total = items.length;
    const done = items.filter((i) => i.done).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const perfect = total > 0 && done === total;
    return { total, done, pct, perfect };
  }
  function updateCheckin() {
    const c = dayCompletion();
    const ck = load(KEYS.checkins, {});
    ck[todayStr()] = c.perfect;
    save(KEYS.checkins, ck);
    updateCheckinUI();
    renderHeroStats();
  }
  function updateCheckinUI() {
    const c = dayCompletion();
    const elFill = $("#checkinFill"); if (elFill) elFill.style.width = c.pct + "%";
    const elMeta = $("#checkinMeta");
    if (elMeta) {
      let streak = 0; const ck = load(KEYS.checkins, {}); const d = new Date();
      while (true) { const ds = fmt(d); if (ck[ds]) { streak++; d.setDate(d.getDate() - 1); } else break; }
      const parts = [];
      if (c.total) parts.push(`今日完成 ${c.done}/${c.total}（${c.pct}%）`);
      else parts.push("添加计划/运动/安排即可打卡");
      parts.push(`连续打卡 ${streak} 天`);
      elMeta.textContent = parts.join(" · ");
    }
  }

  /* 板块导航 */
  function initNav() {
    $$(".nav-btn").forEach((b) => b.addEventListener("click", () => {
      $$(".nav-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      $$(".view").forEach((v) => v.classList.remove("active"));
      const v = $("#view-" + b.dataset.view);
      if (v) v.classList.add("active");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }));
  }

  /* 弹窗关闭（事件委托，兼容点击内层 svg/use 的情况） */
  function initModals() {
    document.addEventListener("click", (e) => {
      const cl = e.target.closest("[data-close]");
      if (cl) { closeModal(cl.dataset.close); return; }
      const cm = e.target.closest(".closeModal");
      if (cm) { const m = cm.closest(".modal"); if (m) m.classList.remove("open"); }
    });
    $$(".modal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m) m.classList.remove("open"); }));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".modal.open").forEach((m) => m.classList.remove("open")); });
  }

  /* 子 tab（卡片内） */
  function initSubTabs() {
    document.addEventListener("click", (e) => {
      const t = e.target.closest(".tab");
      if (!t) return;
      const box = t.closest(".card");
      const name = t.dataset.tab;
      $$(".tab", box).forEach((x) => x.classList.remove("active"));
      $$(".tab-pane", box).forEach((p) => p.classList.remove("active"));
      t.classList.add("active");
      const pane = box.querySelector(`.tab-pane[data-pane="${name}"]`);
      if (pane) pane.classList.add("active");
    });
  }

  /* 云端同步弹窗 */
  function renderSyncUI() {
    const body = $("#syncBody");
    if (!body) return;
    if (!Sync.enabled()) {
      body.innerHTML = `
        <p class="sync-tip">开启后，你的<b>计划 / 待办 / 时间安排 / 打卡 / 消耗 / 饮食</b>会自动同步到云端，<b>电脑和手机共用同一份数据</b>，关闭也不会丢失。</p>
        <label>同步账号（自定义，如 xiaoming）<input type="text" id="syncAcc" placeholder="字母 / 数字" maxlength="40" autocomplete="off" /></label>
        <label>同步密码（两端保持一致即可）<input type="password" id="syncPass" placeholder="用于区分数据，防串号" autocomplete="off" /></label>
        <div class="form-actions"><button type="button" class="mini-btn" data-close="modal-sync">稍后</button><button type="button" class="mini-btn solid" id="syncEnable">启用并同步</button></div>
        <p class="sync-note">链接公开可访问，请勿在数据中填写真实密码等敏感信息；同步密码仅用于区分账号，非加密。</p>`;
      const btn = $("#syncEnable");
      btn.addEventListener("click", async () => {
        const acc = $("#syncAcc").value.trim();
        const pass = $("#syncPass").value;
        if (!acc) { $("#syncAcc").focus(); return; }
        btn.textContent = "同步中…"; btn.disabled = true;
        try { await Sync.enable(acc, pass); toast("已开启云端同步"); closeModal("modal-sync"); }
        catch (e) { toast("启用失败，请重试"); btn.textContent = "启用并同步"; btn.disabled = false; }
      });
    } else {
      const info = Sync.info();
      body.innerHTML = `
        <p class="sync-tip">云端同步已开启，账号 <b>${esc(info.account)}</b>。</p>
        <div class="sync-stat">状态：<b>${info.state}</b></div>
        <div class="sync-stat">上次同步：<b>${info.last}</b></div>
        <div class="form-actions">
          <button type="button" class="mini-btn solid" id="syncNow">立即同步</button>
          <button type="button" class="mini-btn" data-close="modal-sync">关闭</button>
          <button type="button" class="mini-btn danger" id="syncLogout">退出同步</button>
        </div>
        <p class="sync-note">退出仅停止本设备同步，云端数据保留（可在其他设备继续用）。</p>`;
      $("#syncNow").addEventListener("click", async () => { await Sync.push(true); await Sync.pull(false); toast("已同步"); });
      $("#syncLogout").addEventListener("click", () => {
        if (confirm("退出同步？本设备将不再自动同步（云端数据保留）。")) { Sync.disable(); Sync.updateSyncDot(); toast("已退出同步"); renderSyncUI(); }
      });
    }
  }

  /* ============ AI 食物识别（密钥仅存本浏览器，识别时由服务器转发） ============ */
  const AI_KEY = "wb_ai_cfg";
  function loadAiCfg() { return load(AI_KEY, null); }
  function saveAiCfg(c) { save(AI_KEY, c); }

  async function recognize(cfg, image) {
    const r = await fetch("/api/recognize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: cfg.provider || "qwen",
        apiKey: cfg.apiKey,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        image,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || "识别失败");
    return Array.isArray(j.foods) ? j.foods : [];
  }

  function renderAiUI() {
    const body = $("#aiBody");
    if (!body) return;
    const cfg = loadAiCfg() || {};
    body.innerHTML = `
      <p class="sync-tip">AI 食物识别由<b>通义千问视觉大模型</b>完成。密钥只保存在你本浏览器，识别时由服务器转发调用，<b>不会写进网页代码</b>，拿到链接的人也看不到你的密钥。</p>
      <label>服务商
        <select id="aiProvider">
          <option value="qwen">通义千问 Qwen-VL（推荐·国内稳）</option>
          <option value="openai">OpenAI GPT-4o</option>
          <option value="custom">自定义 OpenAI 兼容</option>
        </select>
      </label>
      <label>API Key（sk-… 一类）<input type="password" id="aiKey" placeholder="粘贴你的密钥" autocomplete="off" /></label>
      <label>模型
        <select id="aiModel"></select>
      </label>
      <label id="aiBaseWrap" style="display:none">接口地址<input type="text" id="aiBase" placeholder="https://.../v1/chat/completions" /></label>
      <div id="aiHelp" style="display:none" class="sync-note">
        申请密钥：<br>
        · 通义千问：登录 <b>dashscope.console.aliyun.com</b> → API KEY 管理 → 创建 API KEY（新人有免费额度，可用 qwen-vl-plus）。<br>
        · OpenAI：<b>platform.openai.com</b> → API keys → 创建（按量付费）。<br>
        密钥等同于密码，切勿分享给他人。
      </div>
      <div class="form-actions">
        <button type="button" class="mini-btn" data-close="modal-ai">取消</button>
        <button type="button" class="mini-btn" id="aiHelpBtn">怎么拿密钥</button>
        <button type="button" class="mini-btn solid" id="aiSave">保存</button>
      </div>`;
    const prov = $("#aiProvider");
    const modelSel = $("#aiModel");
    const baseWrap = $("#aiBaseWrap");
    function fillModels(p) {
      const opts = p === "openai"
        ? [["gpt-4o", "GPT-4o"], ["gpt-4o-mini", "GPT-4o-mini"]]
        : p === "custom"
          ? [["", "（按接口默认）"]]
          : [["qwen-vl-max", "qwen-vl-max（最强）"], ["qwen-vl-plus", "qwen-vl-plus（便宜）"]];
      modelSel.innerHTML = opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
      if (cfg.model && opts.some(([v]) => v === cfg.model)) modelSel.value = cfg.model;
      baseWrap.style.display = p === "custom" ? "" : "none";
    }
    prov.value = cfg.provider || "qwen";
    $("#aiKey").value = cfg.apiKey || "";
    $("#aiBase").value = cfg.baseUrl || "";
    fillModels(prov.value);
    prov.addEventListener("change", () => fillModels(prov.value));
    $("#aiHelpBtn").addEventListener("click", () => {
      const h = $("#aiHelp"); h.style.display = h.style.display === "none" ? "" : "none";
    });
    $("#aiSave").addEventListener("click", () => {
      const c = { provider: prov.value, apiKey: $("#aiKey").value.trim(), model: modelSel.value, baseUrl: $("#aiBase").value.trim() };
      if (!c.apiKey) { $("#aiKey").focus(); toast("请先填写 API Key"); return; }
      saveAiCfg(c);
      toast("AI 设置已保存"); closeModal("modal-ai");
    });
  }

  function init() {
    setTheme(load(KEYS.theme, "light"));
    $("#themeToggle").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      setTheme(cur === "dark" ? "light" : "dark");
    });
    const syncBtn = $("#syncBtn");
    if (syncBtn) syncBtn.addEventListener("click", () => { renderSyncUI(); openModal("modal-sync"); });
    const aiBtn = $("#aiBtn");
    if (aiBtn) aiBtn.addEventListener("click", () => { renderAiUI(); openModal("modal-ai"); });
    tickClock(); setInterval(tickClock, 1000);
    renderHero();
    initNav();
    initModals();
    initSubTabs();
    KB.initNoteModal();
    initAddModal();
    inits.forEach((fn) => { try { fn(); } catch (e) { console.error("init error", e); } });
    renderHeroStats();
    Sync.startup();
    if ("serviceWorker" in navigator) {
      const swUrl = "./sw.js?v=v20";
      navigator.serviceWorker.register(swUrl).then((reg) => {
        // 发现新版本且当前由旧 SW 控制时，自动刷新以加载新内容（避免「页面不更新」）
        reg.onupdatefound = () => {
          const nw = reg.installing;
          if (nw) nw.onstatechange = () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) location.reload();
          };
        };
      }).catch(() => {});
    }
  }

  return {
    S, KEYS, load, save, uid, esc, pad, fmt, todayStr, WD, $, $$, icon,
    openModal, closeModal, renderHeroStats, toast,
    getTodaySchSlots, getTodayWorkouts, dayCompletion, updateCheckin, updateCheckinUI,
    register: (fn) => inits.push(fn),
    registerRender, rerenderAll, Sync, KB,
    recognize, loadAiCfg, saveAiCfg,
    setContentRenderer, rerenderModule, gen, openAdd, initAddModal, genModule,
    ready: init,
  };
})();

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", WB.ready);
else WB.ready();
