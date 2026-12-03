/* ============ 学习板块：英语(含口语老师) / 技能 / 信息 / 设计 ============ */
WB.register(function () {
  const $ = WB.$, S = WB.S;

  /* ---------- 语音朗读（Web Speech API + 服务端 TTS 兜底） ---------- */
  let voices = [];
  function loadVoices() { try { voices = (window.speechSynthesis && speechSynthesis.getVoices()) || []; } catch (e) { voices = []; } }
  if ("speechSynthesis" in window) { loadVoices(); try { speechSynthesis.onvoiceschanged = loadVoices; } catch (e) {} }
  function pickVoice(lang) {
    if (!voices.length) return null;
    const p = (lang || "en").slice(0, 2).toLowerCase();
    return voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(p)) || null;
  }
  function playTTS(text, lang) {
    const url = "/api/tts?text=" + encodeURIComponent((text || "").slice(0, 200)) + "&lang=" + encodeURIComponent(lang || "en-US");
    try {
      const a = new Audio(url);
      a.play().catch(() => { if (WB.toast) WB.toast("朗读播放被拦截，请再点一下"); });
    } catch (e) { if (WB.toast) WB.toast("当前环境无法播放语音"); }
  }
  function speak(text, lang) {
    if (!text) return;
    lang = lang || "en-US";
    if ("speechSynthesis" in window) {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang; u.rate = 0.95;
        const v = pickVoice(lang);
        if (v) { try { u.voice = v; } catch (e) {} }
        speechSynthesis.speak(u);
        return;
      } catch (e) { /* 原生异常则降级到服务端 TTS */ }
    }
    playTTS(text, lang);
  }

  /* ---------- 每日确定性洗牌（同日期稳定，刷新/跨天变化） ---------- */
  function seedFrom(str) {
    let s = 2166136261;
    for (let i = 0; i < str.length; i++) { s ^= str.charCodeAt(i); s = Math.imul(s, 16777619) >>> 0; }
    return s;
  }
  function shuffleSeed(arr, seed) {
    const a = arr.slice(); let st = (seed >>> 0) || 1;
    const rnd = () => { st = (Math.imul(st, 1103515245) + 12345) & 0x7fffffff; return st / 0x7fffffff; };
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const ROT = {};
  /* 从 KB 合并数据（种子 + 用户添加 + AI 生成）做每日确定性洗牌，返回 [{id, item}] */
  function dailyPick(modKey, seedStr, rotKey) {
    const list = WB.KB.merged(modKey) || [];
    const seed = seedFrom(WB.todayStr() + "|" + seedStr) + (ROT[rotKey] || 0) * 9973;
    return shuffleSeed(list.map((x) => ({ id: x.id, item: x.item })), seed);
  }

  /* 卡片右上角工具条：换一批 / 添加 / AI 生成（AI 生成作用于当前激活的子 tab） */
  function activeMod(cardSel, map) {
    const t = $(cardSel + " .tab.active");
    return t ? (map[t.dataset.tab] || null) : null;
  }
  function addCardTools(cardSel, rotKey, renderFn, getMod) {
    const head = $(cardSel + " .card-head");
    if (!head || head.querySelector(".kb-tools")) return;
    const wrap = document.createElement("div");
    wrap.className = "kb-tools";
    wrap.innerHTML =
      '<button class="mini-btn kb-refresh" type="button" title="换一批 / 每日更新"><svg class="ico"><use href="#ico-refresh"/></svg> 换一批</button>' +
      '<button class="mini-btn kb-add" type="button" title="添加自己的内容"><svg class="ico"><use href="#ico-plus"/></svg> 添加</button>' +
      '<button class="mini-btn kb-ai" type="button" title="用 AI 生成一批"><svg class="ico"><use href="#ico-ai"/></svg> AI 生成</button>';
    wrap.querySelector(".kb-refresh").addEventListener("click", () => { ROT[rotKey] = (ROT[rotKey] || 0) + 1; renderFn(); });
    wrap.querySelector(".kb-add").addEventListener("click", () => { const m = getMod && getMod(); if (m) WB.openAdd(m); });
    wrap.querySelector(".kb-ai").addEventListener("click", () => { const m = getMod && getMod(); if (m) WB.genModule(m); });
    head.appendChild(wrap);
  }

  /* ---------- 英语：口语听力 / 单词 / 表达 ---------- */
  function renderListening() {
    $("#eng-listen").innerHTML = dailyPick("en-l", "eng-l", "eng").map(({ id, item: r }) =>
      `<div class="res-link" data-kb="${id}">
        <span class="r-ico">${WB.icon("headphones")}</span>
        <div class="r-main"><div>${WB.esc(r.title)}</div><div class="r-sub">${WB.esc(r.desc)}</div>${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}</div>
        ${r.url ? `<a class="rl-go" href="${WB.esc(r.url)}" target="_blank" rel="noopener" title="打开">${WB.icon("external")}</a>` : ""}
        <button class="rl-spk" data-spk="${WB.esc(r.title)}" data-lang="en-US" title="听读音">${WB.icon("sound")}</button>
      </div>`).join("");
  }
  function renderWords() {
    $("#eng-words").innerHTML = dailyPick("en-w", "eng-w", "eng").map(({ id, item: w }) =>
      `<div class="word-card" data-kb="${id}">
        <button class="spk" data-spk="${WB.esc(w.en)}" data-lang="en-US" title="听读音">${WB.icon("sound")}</button>
        <div class="w-en">${WB.esc(w.en)}</div><div class="w-zh">${WB.esc(w.zh)}</div><div class="w-tip">${WB.esc(w.tip)}</div>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
      </div>`).join("");
  }
  function renderExpr() {
    $("#eng-expr").innerHTML = dailyPick("en-e", "eng-e", "eng").map(({ id, item: w }) =>
      `<div class="expr-card" data-kb="${id}">
        <button class="spk" data-spk="${WB.esc(w.en)}" data-lang="en-US" title="听读音">${WB.icon("sound")}</button>
        <div class="x-en">${WB.esc(w.en)}</div><div class="x-zh">${WB.esc(w.zh)}</div><div class="x-tip">${WB.esc(w.tip)}</div>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
      </div>`).join("");
  }
  function renderEnglish() { renderListening(); renderWords(); renderExpr(); }

  /* ---------- 口语老师（本地规则引擎 + 语音） ---------- */
  let oralTopic = null, oralMsgs = [];
  function pushMsg(role, text, zh) {
    oralMsgs.push({ role, text, zh });
    const box = $("#oral-chat");
    if (!box) return;
    box.insertAdjacentHTML("beforeend", `<div class="msg ${role}">${WB.esc(text)}${zh ? `<div class="m-zh">${WB.esc(zh)}</div>` : ""}${role === "ai" ? `<button class="msg-spk" data-spk="${WB.esc(text)}" data-lang="en-US" title="朗读">${WB.icon("sound")}</button>` : ""}</div>`);
    box.scrollTop = box.scrollHeight;
  }
  function replyTo(input) {
    const t = (input || "").toLowerCase();
    if (/hi|hello|你好|哈喽/.test(t)) return ["Hi there! Nice to meet you. How are you today?", "你好！很高兴认识你。你今天过得怎么样？"];
    if (/name|名字|叫|i am|i'm/.test(t)) return ["That's a great name! So, what do you do for a living?", "好名字！那么，你是做什么工作的呢？"];
    if (/why|为什么|怎么/.test(t)) return ["Good question! Let me explain — it helps you practice thinking in English.", "好问题！这样练习能帮你用英语思考。"];
    if (/work|工作|job/.test(t)) return ["Working hard is good. Do you enjoy your job? Tell me one thing you like about it.", "工作努力是好事。你喜欢你的工作吗？说说你最喜欢的一点吧。"];
    if (/food|吃|饿|饭|美食/.test(t)) return ["Yum! Food is always a fun topic. What's your favorite dish?", "美食话题最有意思了。你最爱的一道菜是什么？"];
    if (/travel|旅行|旅游|去哪/.test(t)) return ["Traveling broadens the mind. Where would you go if you had a free ticket?", "旅行开阔眼界。如果有一张免费机票，你会去哪？"];
    if (/hobby|爱好|兴趣|喜欢/.test(t)) return ["That sounds fun! How often do you do it?", "听起来很有趣！你多久做一次？"];
    if (/thank|谢谢|感谢/.test(t)) return ["You're welcome! Keep practicing, you're improving.", "不客气！继续练习，你在进步。"];
    if (/bye|再见|拜拜/.test(t)) return ["Bye! Talk to you next time.", "再见！下次再聊。"];
    const tips = [
      ["Nice! Can you say a bit more about that?", "不错！能再多说一点吗？"],
      ["Good job. Try to use a full sentence next time.", "很好。下次试着用完整句子。"],
      ["I see. What made you think that way?", "我懂了。是什么让你这么想的呢？"],
      ["Cool. Let's practice: how would you say that in past tense?", "酷。我们练一下：这句话的过去式怎么说？"],
    ];
    return tips[Math.floor(Math.random() * tips.length)];
  }
  function renderOral() {
    const topics = S.oralTopics || [];
    $("#eng-oral").innerHTML = `
      <div class="oral-box">
        <div class="oral-topics">${topics.map((t) => `<button class="chip" data-topic="${t.key}">${WB.esc(t.title)}</button>`).join("")}</div>
        <div class="oral-chat" id="oral-chat"></div>
        <div class="oral-input">
          <input type="text" id="oralInput" placeholder="用英语跟老师对话…" autocomplete="off" />
          <button class="oral-mic" id="oralMic" title="语音输入">${WB.icon("mic")}</button>
          <button class="mini-btn solid" id="oralSend">发送</button>
        </div>
      </div>`;
    oralMsgs = [];
    const send = () => {
      const inp = $("#oralInput"); const v = inp.value.trim(); if (!v) return;
      pushMsg("me", v); inp.value = "";
      const [en, zh] = replyTo(v);
      speak(en, "en-US");
      setTimeout(() => pushMsg("ai", en, zh), 350);
    };
    $("#oralSend").addEventListener("click", send);
    $("#oralInput").addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    WB.$$("#eng-oral .chip").forEach((b) => b.addEventListener("click", () => {
      WB.$$("#eng-oral .chip").forEach((x) => x.classList.remove("active")); b.classList.add("active");
      oralTopic = S.oralTopics.find((t) => t.key === b.dataset.topic);
      $("#oral-chat").innerHTML = "";
      pushMsg("ai", oralTopic.prompt, oralTopic.zh);
      speak(oralTopic.prompt, "en-US");
    }));
    $("#oralMic").addEventListener("click", () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { pushMsg("ai", "你的浏览器暂不支持语音输入，直接打字也可以哦～"); return; }
      const rec = new SR(); rec.lang = "en-US"; rec.interimResults = false;
      rec.onresult = (ev) => { const txt = ev.results[0][0].transcript; $("#oralInput").value = txt; send(); };
      rec.start();
    });
  }

  /* ---------- 技能学习（产品经理 / AI 时代 两栏 + 详情） ---------- */
  function renderSkills() {
    const all = dailyPick("skills", "skills", "skills").map(({ id, item: s }) => ({ id, s }));
    const groups = [{ cat: "pm", title: "产品经理" }, { cat: "ai", title: "AI 时代" }];
    $("#skillsList").innerHTML = groups.map((g) => {
      const items = all.filter((x) => (x.s.cat || "pm") === g.cat);
      return `<div class="skill-group">
        <div class="sg-title">${g.title}</div>
        ${items.map(({ id, s }) => `<div class="link-item skill-item" data-kb="${id}">
          <span class="l-ico">${WB.icon("tool")}</span>
          <div class="l-main"><div class="l-title">${s.url ? `<a href="${WB.esc(s.url)}" target="_blank" rel="noopener">${WB.esc(s.title)}</a>` : WB.esc(s.title)}</div>
          <div class="l-sub"><b style="color:var(--accent)">[${WB.esc(s.tag)}]</b> ${WB.esc(s.desc)}</div>
          ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}</div>
          ${s.key ? `<button class="skill-detail" data-skill="${s.key}" title="详细了解">${WB.icon("book")}</button>` : ""}
        </div>`).join("")}
      </div>`;
    }).join("");
  }
  function showDetail(title, html) {
    $("#promptTitle").textContent = title;
    $("#promptBody").innerHTML = `<div class="detail-body">${html}</div><div class="form-actions"><button type="button" class="mini-btn solid" data-close="modal-prompt">关闭</button></div>`;
    WB.openModal("modal-prompt");
  }

  /* ---------- 表达能力训练 ---------- */
  function renderExWords() {
    $("#ex-words").innerHTML = dailyPick("ex-w", "ex-w", "ex").map(({ id, item: w }) =>
      `<div class="expr-item" data-kb="${id}">
        <button class="spk" data-spk="${WB.esc(w.phrase)}" data-lang="zh-CN" title="朗读">${WB.icon("sound")}</button>
        <div class="ex-phrase">${WB.esc(w.phrase)}</div><div class="ex-mean">${WB.esc(w.mean)}</div><div class="ex-ex">例：${WB.esc(w.ex)}</div>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
      </div>`).join("");
  }
  function renderExStruct() {
    $("#ex-struct").innerHTML = dailyPick("ex-s", "ex-s", "ex").map(({ id, item: s }) =>
      `<div class="expr-item" data-kb="${id}">
        <div class="ex-phrase">${WB.esc(s.name)}</div><div class="ex-mean">${WB.esc(s.desc)}</div>
        <ol class="ex-steps">${(s.steps || []).map((x) => `<li>${WB.esc(x)}</li>`).join("")}</ol>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
      </div>`).join("");
  }
  function renderExSpeech() {
    $("#ex-speech").innerHTML = dailyPick("ex-sp", "ex-sp", "ex").map(({ id, item: s }) =>
      `<div class="expr-item" data-kb="${id}">
        <button class="spk" data-spk="${WB.esc((s.outline || []).join("。"))}" data-lang="zh-CN" title="朗读">${WB.icon("sound")}</button>
        <div class="ex-phrase">${WB.esc(s.topic)}</div>
        <ol class="ex-steps">${(s.outline || []).map((x) => `<li>${WB.esc(x)}</li>`).join("")}</ol>
        ${s.tip ? `<div class="ex-tip"><span class="tip-label">提示</span> ${WB.esc(s.tip)}</div>` : ""}
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
      </div>`).join("");
  }
  function renderExInterview() {
    $("#ex-interview").innerHTML = dailyPick("ex-iv", "ex-iv", "ex").map(({ id, item: v }) =>
      `<div class="expr-item iv" data-kb="${id}">
        <button class="spk" data-spk="${WB.esc(v.a)}" data-lang="zh-CN" title="朗读答案">${WB.icon("sound")}</button>
        <div class="iv-q">Q：${WB.esc(v.q)}</div><div class="iv-a">A：${WB.esc(v.a)}</div>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
      </div>`).join("");
  }
  function renderExpression() { renderExWords(); renderExStruct(); renderExSpeech(); renderExInterview(); }

  /* ---------- 信息获取：微博热搜 + 实用知识（每日更新 / 收藏 / 笔记） ---------- */
  function dailyKnowledge(dateStr) {
    const pool = S.knowledge || [];
    if (pool.length <= 4) return pool.slice();
    let seed = 0;
    for (const ch of String(dateStr)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const N = 4, start = seed % pool.length, out = [];
    for (let i = 0; i < N; i++) out.push(pool[(start + i) % pool.length]);
    return out;
  }
  function shuffleKnowledge(exclude) {
    const pool = S.knowledge || [];
    const ex = exclude || [];
    const cand = pool.filter((k) => !ex.includes(k.id));
    const arr = cand.slice();
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr.slice(0, Math.min(4, arr.length));
  }

  function renderNews(items, note) {
    const list = $("#newsList");
    if (!items.length) { list.innerHTML = `<div class="empty">暂无内容</div>`; return; }
    list.innerHTML = items.map((n, i) => `<div class="news-item">
      <div class="n-rank">${i + 1}</div>
      <div class="n-body">
        <div class="n-title">${n.url ? `<a href="${WB.esc(n.url)}" target="_blank" rel="noopener">${WB.esc(n.title)}</a>` : WB.esc(n.title)}</div>
        ${n.summary ? `<div class="n-summary">${WB.esc(n.summary)}</div>` : ""}
        <div class="n-meta">${WB.esc(n.source || "热点")}${n.date ? `<span class="n-dot">·</span>${n.date}` : ""}</div>
      </div></div>`).join("");
    $("#newsHint").textContent = note || `更新于 ${WB.todayStr()}`;
  }
  function refreshHot() {
    $("#newsHint").textContent = "正在拉取微博热搜…";
    fetch("/api/weibo").then((r) => r.json()).then((j) => {
      if (!j.ok || !Array.isArray(j.list) || !j.list.length) throw new Error("empty");
      const live = j.list.map((n) => ({ title: n.title, url: n.url, source: "微博热搜", summary: n.summary || "" }));
      renderNews(live, `微博热搜 · 刚刚更新（实时）`);
    }).catch(() => {
      renderNews(S.news || [], `实时热点暂不可用，已保留今日中文盘点 · ${WB.todayStr()}`);
    });
  }

  function kbItemHtml(k) {
    return `<div class="news-item kb-item ${WB.KB.isFav(k.id) ? "kb-faved" : ""}" data-kb="${k.id}">
      <div class="n-body">
        <div class="n-title">${k.url ? `<a href="${WB.esc(k.url)}" target="_blank" rel="noopener">${WB.esc(k.title)}</a>` : WB.esc(k.title)}</div>
        <div class="n-summary">${WB.esc(k.desc)}</div>
        ${WB.KB.noteShow(k.id)}
        <div class="n-meta">实用知识</div>
      </div>
      ${WB.KB.controls(k.id)}
    </div>`;
  }
  function favItemHtml(k) {
    const note = WB.KB.getNote(k.id);
    return `<div class="news-item kb-item kb-faved" data-kb="${k.id}">
      <div class="n-body">
        <div class="n-title">${k.url ? `<a href="${WB.esc(k.url)}" target="_blank" rel="noopener">${WB.esc(k.title)}</a>` : WB.esc(k.title)}</div>
        <div class="n-summary">${WB.esc(k.text)}</div>
        ${WB.KB.noteShow(k.id)}
        <div class="n-meta">${WB.esc(k.cat || "收藏")}</div>
      </div>
      ${WB.KB.controls(k.id, { unfav: true })}
    </div>`;
  }

  let kbTab = "know", kbShownList = [];
  function renderKnowledge(shuffle) {
    const d = new Date();
    const md = `${WB.pad(d.getMonth() + 1)}-${WB.pad(d.getDate())}`;
    let list, note;
    if (shuffle) { list = shuffleKnowledge(kbShownList.map((k) => k.id)); note = "换了一批新知识 · 再点刷新继续翻"; }
    else { list = dailyKnowledge(WB.todayStr()); note = `今日推荐 · ${md} · 每天自动更新`; }
    kbShownList = list;
    const box = $("#newsList");
    box.innerHTML = list.length ? list.map((k) => kbItemHtml(k)).join("") : `<div class="empty">暂无内容</div>`;
    $("#newsHint").textContent = note;
  }
  function renderFavTab() {
    const entries = WB.KB.favEntries();
    const list = entries.map((e) => WB.KB.index[e.id]).filter(Boolean);
    const box = $("#newsList");
    if (!list.length) {
      box.innerHTML = `<div class="empty">还没有收藏。去任意学习 / 娱乐板块点 ★ 收藏，或 📝 记笔记，都会汇聚到这里～</div>`;
      $("#newsHint").textContent = "我的收藏 / 笔记";
      return;
    }
    box.innerHTML = list.map((k) => favItemHtml(k)).join("");
    $("#newsHint").textContent = `我的收藏 · 共 ${list.length} 条`;
  }
  function updateFavTabCount() {
    const n = WB.KB.favEntries().length;
    const t = WB.$$(".n-tab").find((x) => x.dataset.ntab === "fav");
    if (t) t.textContent = n ? `我的收藏 (${n})` : "我的收藏";
  }
  function setNewsTab(name) {
    kbTab = name;
    WB.$$(".n-tab").forEach((x) => x.classList.toggle("active", x.dataset.ntab === name));
    if (name === "hot") refreshHot();
    else if (name === "know") renderKnowledge(false);
    else renderFavTab();
    updateFavTabCount();
  }
  function handleKbAct(a) {
    const id = a.dataset.kb, act = a.dataset.act;
    if (act === "fav") WB.KB.toggleFav(id);
    else if (act === "note") WB.KB.openNote(id);
    else if (act === "unfav") WB.KB.removeEntry(id);
  }

  function initNews() {
    setNewsTab("know");
    WB.$$(".n-tab").forEach((b) => b.addEventListener("click", () => setNewsTab(b.dataset.ntab)));
    $("#newsRefresh").addEventListener("click", () => {
      if (kbTab === "hot") refreshHot();
      else if (kbTab === "know") renderKnowledge(true);
      else renderFavTab();
      updateFavTabCount();
    });
    WB.KB.onChange = () => { updateFavTabCount(); if (kbTab === "fav") renderFavTab(); };
  }

  /* ---------- 设计思路 ---------- */
  function renderDesign() {
    $("#designGrid").innerHTML = dailyPick("design", "design", "design").map(({ id, item: d }) =>
      `<div class="design-card" data-kb="${id}">
        <div class="d-tag">${WB.esc(d.tag)}</div>
        <div class="d-title">${WB.esc(d.title)}</div>
        <div class="d-desc">${WB.esc(d.desc)}</div>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}
        ${d.url ? `<a class="d-link" href="${WB.esc(d.url)}" target="_blank" rel="noopener">查看教程 →</a>` : ""}
      </div>`).join("");
  }

  /* ---------- 注册各模块渲染器（供「添加 / AI 生成」局部刷新） ---------- */
  WB.setContentRenderer("en-l", renderListening);
  WB.setContentRenderer("en-w", renderWords);
  WB.setContentRenderer("en-e", renderExpr);
  WB.setContentRenderer("skills", renderSkills);
  WB.setContentRenderer("ex-w", renderExWords);
  WB.setContentRenderer("ex-s", renderExStruct);
  WB.setContentRenderer("ex-sp", renderExSpeech);
  WB.setContentRenderer("ex-iv", renderExInterview);
  WB.setContentRenderer("design", renderDesign);

  function init() {
    renderEnglish();
    renderSkills();
    initNews();
    renderDesign();
    renderExpression();
    renderOral();
    addCardTools("#card-english", "eng", renderEnglish, () => activeMod("#card-english", { listen: "en-l", words: "en-w", expr: "en-e", oral: null }));
    addCardTools("#card-skills", "skills", renderSkills, () => "skills");
    addCardTools("#card-expression", "ex", renderExpression, () => activeMod("#card-expression", { "ex-words": "ex-w", "ex-struct": "ex-s", "ex-speech": "ex-sp", "ex-interview": "ex-iv" }));
    addCardTools("#card-design", "design", renderDesign, () => "design");
    if ("speechSynthesis" in window) { try { speechSynthesis.getVoices(); } catch (e) {} }
    /* 技能详情（事件委托，避免重复绑定） */
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-skill]");
      if (!b) return;
      if (e.target.closest("a")) return;
      const s = (S.skills || []).find((x) => x.key === b.dataset.skill);
      if (s) showDetail(s.title, `<div class="skill-detail-body"><span class="b-tag">${WB.esc(s.tag)}</span><p>${WB.esc(s.desc)}</p><div class="sd-long">${s.detail || ""}</div></div>`);
    });
    /* 朗读 + 收藏/笔记（全局委托，娱乐板块的按钮也能命中） */
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-spk]");
      if (b) { e.stopPropagation(); speak(b.dataset.spk, b.dataset.lang || "en-US"); return; }
      const a = e.target.closest("[data-act]");
      if (a) { e.stopPropagation(); handleKbAct(a); return; }
    });
  }
  return init();
});
