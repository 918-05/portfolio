/* ============ 减肥板块：运动(跟练+消耗) / 饮食(拍照+估算+建议) ============ */
WB.register(function () {
  const $ = WB.$, S = WB.S;

  /* ---------- 运动：我的跟练计划（按星期循环排 B站视频） ---------- */
  function biliPlay(url) {
    url = (url || "").trim();
    if (!url) return "";
    const m = url.match(/BV[0-9A-Za-z]+/);
    if (m) return "https://www.bilibili.com/video/" + m[0] + "?autoplay=1";
    if (/bilibili\.com/.test(url)) return url + (url.indexOf("?") >= 0 ? "&" : "?") + "autoplay=1";
    return url; // b23.tv 等短链：原样打开（会自动跳转到视频页）
  }

  const WD_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const WD_ORDER = [1, 2, 3, 4, 5, 6, 0]; // getDay 值：周一..周日

  function emptyWeek() { return [[], [], [], [], [], [], []]; }
  function normalizeWeek(w) {
    if (!Array.isArray(w)) return emptyWeek();
    if (w.length !== 7) return emptyWeek();
    return w.map((d) => (d == null ? [] : (Array.isArray(d) ? d : [d])));
  }

  function videoCardHtml(s, dow, label, isToday) {
    const play = biliPlay(s.url);
    const done = s.lastDone === WB.todayStr();
    const dur = Number(s.dur) || 0;
    return `<div class="tf-card ${done ? "done" : ""}">
      <div class="tf-info">
        <div class="tf-title">${WB.esc(s.title)}</div>
        ${s.note ? `<div class="tf-note">${WB.esc(s.note)}</div>` : ""}
        ${dur ? `<div class="tf-dur">${WB.icon("clock")} 约 ${dur} 分钟</div>` : ""}
        <div class="tf-date">每周${label}${isToday ? " · 今日跟练" : ""}</div>
      </div>
      <div class="tf-actions">
        ${play ? `<a class="tf-play" href="${WB.esc(play)}" target="_blank" rel="noopener">${WB.icon("play")} 去B站跟练</a>` : `<span class="tf-no">未填链接</span>`}
        <button class="tf-done ${done ? "done" : ""}" data-done-vid="${dow}:${s.id}" title="标记完成">${done ? WB.icon("check") : WB.icon("circle")}</button>
        <button class="tf-edit" data-edit-vid="${dow}:${s.id}" title="编辑">${WB.icon("pencil")}</button>
        <button class="tf-del" data-del-vid="${dow}:${s.id}" title="删除">${WB.icon("trash")}</button>
      </div>
    </div>`;
  }

  let vidEdit = null;
  function renderWorkouts() {
    const todayIdx = new Date().getDay();
    const todayLabel = WD_LABELS[(todayIdx + 6) % 7];
    const week = normalizeWeek(WB.load(WB.KEYS.week, null));
    const todaySlots = week[todayIdx] || [];
    const todayDur = todaySlots.reduce((s, x) => s + (Number(x.dur) || 0), 0);
    const weekDur = week.reduce((s, d) => s + d.reduce((a, x) => a + (Number(x.dur) || 0), 0), 0);
    const box = $("#workout-videos");
    box.innerHTML = `
      <div class="today-follow">
        <div class="tf-head">${WB.icon("play")} 今日跟练（${todayLabel}）${todaySlots.length ? ` · 约 ${todayDur} 分钟` : ""}</div>
        ${todaySlots.length ? todaySlots.map((s) => videoCardHtml(s, todayIdx, todayLabel, true)).join("") : `<div class="today-empty">${WB.icon("calendar")} 今天（${todayLabel}）还没安排跟练，在下面给${todayLabel}加一条吧～</div>`}
      </div>
      <form class="plan-form" id="planForm">
        <div class="pf-row">
          <label>星期<select id="planDow">${WD_ORDER.map((d) => `<option value="${d}" ${d === todayIdx ? "selected" : ""}>${WD_LABELS[(d + 6) % 7]}</option>`).join("")}</select></label>
          <input type="text" id="planTitle" placeholder="视频名称（如：刘畊宏 本草纲目）" maxlength="60" />
        </div>
        <div class="pf-row">
          <input type="url" id="planUrl" placeholder="B站链接，如 https://www.bilibili.com/video/BV..." />
          <input type="number" id="planDur" placeholder="时长(分钟)" min="0" max="600" />
          <input type="text" id="planNote" placeholder="备注（可选）" maxlength="40" />
        </div>
        <div class="pf-actions">
          <button type="submit" class="mini-btn solid">${WB.icon("plus")} ${vidEdit ? "更新视频" : "添加该天视频"}</button>
          <span class="pf-tip">可一天加多条；按星期排好后每周自动循环，当天自动顶上来；本浏览器已登录 B站即自动续播</span>
        </div>
      </form>
      <div class="plan-list">
        <div class="pl-group">每周日程（${week.filter((d) => d.length).length}/7 已排${weekDur ? ` · 全周约 ${weekDur} 分钟` : ""}）</div>
        ${WD_ORDER.map((d) => {
          const slots = week[d] || [];
          const dayDur = slots.reduce((s, x) => s + (Number(x.dur) || 0), 0);
          return `<div class="plan-day ${d === todayIdx ? "is-today" : ""}">
            <div class="pd-date">${WD_LABELS[(d + 6) % 7]}${d === todayIdx ? " · 今天" : ""}${slots.length ? ` · ${slots.length} 条` : ""}${dayDur ? ` · 共 ${dayDur} 分钟` : ""}
              ${slots.length ? `<button class="pd-clear" data-clear-day="${d}" title="清空该天">${WB.icon("trash")}</button>` : ""}
            </div>
            <div class="pd-videos">${slots.length ? slots.map((s) => videoCardHtml(s, d, WD_LABELS[(d + 6) % 7], false)).join("") : `<div class="pd-empty">休息 / 未安排</div>`}</div>
          </div>`;
        }).join("")}
      </div>`;

    $("#planForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const dow = Number($("#planDow").value);
      const title = $("#planTitle").value.trim();
      const url = $("#planUrl").value.trim();
      const dur = Number($("#planDur").value) || 0;
      const note = $("#planNote").value.trim();
      if (!url) { $("#planUrl").focus(); return; }
      const w = normalizeWeek(WB.load(WB.KEYS.week, null));
      const wasEdit = !!vidEdit;
      if (vidEdit) {
        const [ed, id] = vidEdit.split(":");
        const item = (w[Number(ed)] || []).find((x) => x.id === id);
        if (item) { item.title = title || "跟练视频"; item.url = url; item.note = note; item.dur = dur; }
        vidEdit = null;
      } else {
        w[dow].push({ id: WB.uid(), title: title || "跟练视频", url, note, dur, lastDone: "" });
      }
      WB.save(WB.KEYS.week, w);
      WB.toast(wasEdit ? "视频已更新" : WD_LABELS[(dow + 6) % 7] + " 的视频已保存");
      renderWorkouts();
    });
    WB.$$("#workout-videos [data-del-vid]").forEach((b) => b.addEventListener("click", () => {
      const [d, id] = b.dataset.delVid.split(":");
      const w = normalizeWeek(WB.load(WB.KEYS.week, null));
      w[Number(d)] = (w[Number(d)] || []).filter((x) => x.id !== id);
      WB.save(WB.KEYS.week, w); renderWorkouts();
    }));
    WB.$$("#workout-videos [data-clear-day]").forEach((b) => b.addEventListener("click", () => {
      if (!confirm("确定清空该天的全部跟练视频？")) return;
      const w = normalizeWeek(WB.load(WB.KEYS.week, null));
      w[Number(b.dataset.clearDay)] = [];
      WB.save(WB.KEYS.week, w); renderWorkouts();
    }));
    WB.$$("#workout-videos [data-edit-vid]").forEach((b) => b.addEventListener("click", () => {
      const [d, id] = b.dataset.editVid.split(":");
      const item = (normalizeWeek(WB.load(WB.KEYS.week, null))[Number(d)] || []).find((x) => x.id === id);
      if (!item) return;
      vidEdit = d + ":" + id;
      $("#planDow").value = d; $("#planTitle").value = item.title || ""; $("#planUrl").value = item.url || ""; $("#planDur").value = item.dur || ""; $("#planNote").value = item.note || "";
      $("#planUrl").focus();
      $("#planForm").querySelector("button[type=submit]").textContent = WB.icon("pencil") + " 更新视频";
    }));
    WB.$$("#workout-videos [data-done-vid]").forEach((b) => b.addEventListener("click", () => {
      const [d, id] = b.dataset.doneVid.split(":");
      const w = normalizeWeek(WB.load(WB.KEYS.week, null));
      const item = (w[Number(d)] || []).find((x) => x.id === id);
      if (!item) return;
      const t = WB.todayStr();
      item.lastDone = item.lastDone === t ? "" : t;
      WB.save(WB.KEYS.week, w); WB.updateCheckin(); renderWorkouts();
    }));
  }

  /* ---------- 运动：消耗记录 ---------- */
  function renderBurn() {
    const arr = WB.load(WB.KEYS.burn, []);
    const todayKcal = arr.filter((c) => c.date === WB.todayStr()).reduce((s, c) => s + Number(c.kcal), 0);
    const total = arr.reduce((s, c) => s + Number(c.kcal), 0);
    $("#workout-burn").innerHTML = `
      <div class="burn-summary">
        <div class="burn-card"><div class="c-num">${todayKcal}</div><div class="c-lbl">今日消耗(千卡)</div></div>
        <div class="burn-card"><div class="c-num">${total}</div><div class="c-lbl">累计消耗</div></div>
        <div class="burn-card"><div class="c-num">${arr.length}</div><div class="c-lbl">记录次数</div></div>
      </div>
      <div class="inline-form">
        <input type="text" id="burnName" placeholder="运动项目" maxlength="30" />
        <input type="number" id="burnKcal" placeholder="消耗千卡" min="0" max="5000" />
        <button class="mini-btn solid" id="burnAdd">记录</button>
      </div>
      <div id="burnList">${burnListHtml(arr)}</div>`;
    $("#burnAdd").addEventListener("click", () => {
      const name = $("#burnName").value.trim(); const kcal = Number($("#burnKcal").value);
      if (!name || !kcal) return;
      const a = WB.load(WB.KEYS.burn, []); a.push({ id: WB.uid(), name, kcal, date: WB.todayStr() });
      WB.save(WB.KEYS.burn, a); $("#burnName").value = ""; $("#burnKcal").value = ""; renderBurn();
    });
    WB.$$("#burnList [data-del-burn]").forEach((b) => b.addEventListener("click", () => {
      WB.save(WB.KEYS.burn, WB.load(WB.KEYS.burn, []).filter((x) => x.id !== b.dataset.delBurn)); renderBurn();
    }));
  }
  function burnListHtml(arr) {
    const sorted = [...arr].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    if (!sorted.length) return `<div class="empty">还没有消耗记录</div>`;
    return sorted.map((c) => `<div class="burn-item">
      <div class="b-main"><div class="b-name">${WB.esc(c.name)}</div><div class="b-meta">${WB.esc(c.date || "")}</div></div>
      <div class="b-kcal">${Number(c.kcal)} 千卡</div>
      <button class="b-del" data-del-burn="${c.id}" title="删除">${WB.icon("trash")}</button></div>`).join("");
  }

  /* ---------- 饮食：拍照记录（智能辅助 · 自动营养） ---------- */
  let mealDraft = { img: "", items: [] };
  function compressImage(file, maxW) {
    return new Promise((resolve, reject) => {
      const rd = new FileReader();
      rd.onerror = reject;
      rd.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const w = img.width, h = img.height;
          const scale = Math.min(1, (maxW || 800) / w);
          const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          const cv = document.createElement("canvas");
          cv.width = cw; cv.height = ch;
          cv.getContext("2d").drawImage(img, 0, 0, cw, ch);
          resolve(cv.toDataURL("image/jpeg", 0.82));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }
  function itemKcal(it) { return Math.round((it.kcal * it.grams) / 100); }
  /* 把模型返回的食物名模糊匹配到食材库（拿基准热量/营养） */
  function matchFood(db, name) {
    if (!name) return null;
    const n = String(name).replace(/[\(（].*?[\)）]/g, "").replace(/[，,。.\s]/g, "").trim();
    if (!n) return null;
    for (const x of db) {
      if (x.name === n) return x;
      if (n.indexOf(x.name) >= 0) return x;
      if (x.name.indexOf(n) >= 0) return x;
    }
    return null;
  }
  function mealTotals(items) {
    return items.reduce((s, it) => ({
      kcal: s.kcal + itemKcal(it),
      p: s.p + (it.p * it.grams / 100),
      f: s.f + (it.f * it.grams / 100),
      c: s.c + (it.c * it.grams / 100),
    }), { kcal: 0, p: 0, f: 0, c: 0 });
  }
  function macroBar(t) {
    const sum = t.p + t.f + t.c || 1;
    const pp = Math.round((t.p / sum) * 100), fp = Math.round((t.f / sum) * 100), cp = 100 - pp - fp;
    return `<div class="macro-bar"><span style="width:${pp}%;background:#5b8def"></span><span style="width:${fp}%;background:#f5a623"></span><span style="width:${cp}%;background:#46c98b"></span></div>`;
  }
  function renderDietPhoto() {
    const db = S.foodDb || [];
    const t = mealTotals(mealDraft.items);
    const box = $("#diet-photo");
    box.innerHTML = `
      <div class="photo-add">
        <label class="btn photo-btn">${WB.icon("camera")} 拍照/上传<input type="file" id="photoFile" accept="image/*" capture="environment" /></label>
        ${mealDraft.img ? `<img class="photo-prev" src="${mealDraft.img}" alt="餐食预览" />` : ""}
      </div>
      <div class="meal-builder">
        <div class="mb-row">
          <select id="mbFood">${db.map((f) => `<option value="${WB.esc(f.name)}">${WB.esc(f.name)}（${f.kcal}/100g）</option>`).join("")}</select>
          <input type="number" id="mbGram" placeholder="克" value="100" min="1" max="3000" />
          <button class="mini-btn solid" id="mbAdd">加食物</button>
        </div>
        <div class="mb-hint">从食物库选一项 + 填重量（克），自动算热量与营养；可加多份组成一餐。</div>
        <div id="mbItems" class="mb-items">${mealDraft.items.length ? mealDraft.items.map((it, i) => `<div class="mb-chip"><span>${WB.esc(it.name)} ${it.grams}g · ${itemKcal(it)}千卡</span><button class="mb-x" data-mb="${i}" title="移除">${WB.icon("x")}</button></div>`).join("") : `<div class="empty">还没添加食物</div>`}</div>
        <div class="meal-total">
          <div class="mt-kcal">本餐合计 <b>${t.kcal}</b> 千卡</div>
          ${macroBar(t)}
          <div class="mt-macros">蛋白 ${Math.round(t.p)}g · 脂肪 ${Math.round(t.f)}g · 碳水 ${Math.round(t.c)}g</div>
        </div>
        <div class="meal-actions">
          <button class="mini-btn ghost" id="mbAi" title="调用视觉模型识别食物">AI 智能识别</button>
          <button class="mini-btn solid" id="mbSave">记录本餐</button>
        </div>
      </div>
      <div id="photoList">${photoListHtml(WB.load(WB.KEYS.diet, []))}</div>`;
    $("#photoFile").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { mealDraft.img = await compressImage(f, 800); renderDietPhoto(); } catch (err) { WB.toast("图片读取失败"); }
    });
    $("#mbAdd").addEventListener("click", () => {
      const f = db.find((x) => x.name === $("#mbFood").value);
      const g = Number($("#mbGram").value) || 0;
      if (!f || !g) { WB.toast("请选择食物并填克数"); return; }
      mealDraft.items.push({ name: f.name, cat: f.cat, grams: g, kcal: f.kcal, p: f.p || 0, f: f.f || 0, c: f.c || 0 });
      renderDietPhoto();
    });
    WB.$$("#mbItems [data-mb]").forEach((b) => b.addEventListener("click", () => { mealDraft.items.splice(Number(b.dataset.mb), 1); renderDietPhoto(); }));
    $("#mbAi").addEventListener("click", async () => {
      if (!mealDraft.img) { WB.toast("先拍照 / 上传一张餐食照片"); return; }
      const cfg = WB.loadAiCfg();
      if (!cfg || !cfg.apiKey) { WB.toast("请先在右上角「AI 设置」里填写 API Key"); WB.openModal("modal-ai"); return; }
      const btn = $("#mbAi");
      btn.disabled = true; const old = btn.textContent; btn.textContent = "识别中…";
      try {
        const foods = await WB.recognize(cfg, mealDraft.img);
        if (!foods.length) { WB.toast("没认出来，换个角度再拍一张"); renderDietPhoto(); return; }
        const db = S.foodDb || [];
        let matched = 0;
        foods.forEach((f) => {
          const g = Number(f.grams) || 0;
          if (!g) return;
          const m = matchFood(db, f.name);
          if (m) { matched++; mealDraft.items.push({ name: m.name, cat: m.cat, grams: g, kcal: m.kcal, p: m.p || 0, f: m.f || 0, c: m.c || 0 }); }
          else { mealDraft.items.push({ name: f.name, cat: "其它", grams: g, kcal: Number(f.kcal) || 0, p: Number(f.p) || 0, f: Number(f.f) || 0, c: Number(f.c) || 0 }); }
        });
        renderDietPhoto();
        WB.toast(`已识别 ${foods.length} 种食物（${matched} 项匹配食材库）`);
      } catch (e) {
        WB.toast(e && e.message ? e.message : "识别失败");
      } finally {
        btn.disabled = false; btn.textContent = old;
      }
    });
    $("#mbSave").addEventListener("click", () => {
      if (!mealDraft.items.length) { WB.toast("先加至少一份食物"); return; }
      const tt = mealTotals(mealDraft.items);
      const a = WB.load(WB.KEYS.diet, []);
      a.push({
        id: WB.uid(), date: WB.todayStr(), img: mealDraft.img || "",
        items: mealDraft.items.map((it) => ({ name: it.name, cat: it.cat, grams: it.grams, kcal: it.kcal, p: it.p, f: it.f, c: it.c })),
        kcal: tt.kcal, p: Math.round(tt.p), f: Math.round(tt.f), c: Math.round(tt.c),
      });
      while (a.length > 40) a.shift(); // 控制体积，避免 localStorage 超限
      WB.save(WB.KEYS.diet, a);
      mealDraft = { img: "", items: [] };
      renderDietPhoto(); WB.toast("已记录本餐");
    });
    WB.$$("#photoList [data-del-photo]").forEach((b) => b.addEventListener("click", () => {
      WB.save(WB.KEYS.diet, WB.load(WB.KEYS.diet, []).filter((x) => x.id !== b.dataset.delPhoto)); renderDietPhoto();
    }));
  }
  function photoListHtml(arr) {
    const sorted = [...arr].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    if (!sorted.length) return `<div class="empty">拍张照片，记录你今天吃了什么</div>`;
    return sorted.map((c) => `<div class="photo-item">
      ${c.img ? `<img src="${c.img}" />` : `<div class="photo-thumb">${WB.icon("utensils")}</div>`}
      <div class="p-main">
        <div class="p-name">${c.items && c.items.length ? c.items.map((i) => WB.esc(i.name) + " " + i.grams + "g").join("、") : WB.esc(c.name || "一餐")}</div>
        <div class="p-meta">${WB.esc(c.date || "")} · ${c.kcal || 0} 千卡${c.p != null ? ` · 蛋白${c.p}g 脂肪${c.f}g 碳水${c.c}g` : ""}</div>
      </div>
      <button class="p-del" data-del-photo="${c.id}" title="删除">${WB.icon("trash")}</button></div>`).join("");
  }

  /* ---------- 饮食：热量估算 ---------- */
  function renderEst() {
    const db = S.foodDb || [];
    $("#diet-est").innerHTML = `
      <div class="est-row">
        <select id="estFood">${db.map((f) => `<option value="${WB.esc(f.name)}">${WB.esc(f.name)}（${f.kcal}/100g）</option>`).join("")}</select>
        <input type="number" id="estGram" placeholder="克数" value="100" min="1" max="2000" />
        <button class="mini-btn solid" id="estBtn">估算</button>
      </div>
      <div class="est-result" id="estOut">选择食物并输入克数，立即估算热量与营养</div>`;
    $("#estBtn").addEventListener("click", () => {
      const f = db.find((x) => x.name === $("#estFood").value); const g = Number($("#estGram").value) || 0;
      if (!f) return;
      const kcal = Math.round(f.kcal * g / 100), p = Math.round((f.p || 0) * g / 100), fa = Math.round((f.f || 0) * g / 100), c = Math.round((f.c || 0) * g / 100);
      $("#estOut").innerHTML = `${WB.icon("utensils")} <b>${kcal}</b> 千卡　（${WB.esc(f.name)} ${g}g）<br>
        <span class="est-macros">蛋白 ${p}g · 脂肪 ${fa}g · 碳水 ${c}g</span><br>
        <span style="color:var(--text-dim);font-size:12px">分类：${f.cat}。减脂期建议单餐控制在 400–600 千卡以内。</span>`;
    });
  }

  /* ---------- 饮食：营养建议 ---------- */
  function renderAdvice() {
    const arr = WB.load(WB.KEYS.diet, []);
    const today = arr.filter((c) => c.date === WB.todayStr());
    const totalKcal = today.reduce((s, c) => s + (Number(c.kcal) || 0), 0);
    const totalP = today.reduce((s, c) => s + (Number(c.p) || 0), 0);
    const totalF = today.reduce((s, c) => s + (Number(c.f) || 0), 0);
    const totalC = today.reduce((s, c) => s + (Number(c.c) || 0), 0);
    const count = today.length;
    const db = S.foodDb || [];
    const namesToday = today.flatMap((c) => (c.items && c.items.length) ? c.items.map((i) => i.name) : [c.name]).filter(Boolean);
    const hasProtein = db.filter((f) => f.cat === "蛋白" && namesToday.includes(f.name)).length > 0;
    const hasVeg = db.filter((f) => f.cat === "蔬果" && namesToday.includes(f.name)).length > 0;
    const tips = [];
    if (count === 0) tips.push("今天还没记录饮食，先拍一张午餐照片吧（拍照记录 → 选食物 → 记录本餐）。");
    else {
      if (totalKcal > 1800) tips.push(`今日已记录热量偏高（${totalKcal} 千卡），晚餐建议清淡、少油。`);
      else if (totalKcal < 800) tips.push(`今天热量摄入偏少（${totalKcal} 千卡），注意别饿坏代谢，适当加餐。`);
      else tips.push(`今日热量节奏不错（${totalKcal} 千卡），继续保持均衡。`);
      if (totalP < 50) tips.push(`蛋白质约 ${Math.round(totalP)}g，偏少。加一份鸡蛋/鸡胸肉/豆腐，帮助维持肌肉、更抗饿。`);
      else tips.push(`蛋白质约 ${Math.round(totalP)}g，达标，肌肉有保障了。`);
      if (!hasVeg) tips.push("蔬菜摄入偏少，补一份西兰花/沙拉，补充膳食纤维。");
      tips.push("多喝水（1.5–2L），少喝含糖饮料，对减脂和皮肤都好。");
    }
    $("#diet-advice").innerHTML = `<div class="advice-box">
      <h4>${WB.icon("bar")} 今日饮食概览</h4>
      已记录 <b>${count}</b> 餐，约 <b>${totalKcal}</b> 千卡。<br>
      蛋白 ${Math.round(totalP)}g · 脂肪 ${Math.round(totalF)}g · 碳水 ${Math.round(totalC)}g。
      <h4>${WB.icon("lightbulb")} 营养建议</h4>
      <ul>${tips.map((t) => `<li>${WB.esc(t)}</li>`).join("")}</ul>
    </div>`;
  }

  function init() {
    WB.save(WB.KEYS.week, normalizeWeek(WB.load(WB.KEYS.week, null)));
    renderWorkouts();
    renderBurn();
    renderDietPhoto();
    renderEst();
    renderAdvice();
    // 饮食数据变化时刷新建议
    const refreshAdvice = () => renderAdvice();
    document.addEventListener("click", (e) => {
      if (e.target.id === "mbSave" || (e.target.dataset && e.target.dataset.delPhoto)) setTimeout(refreshAdvice, 50);
    });
    WB.registerRender("fitness", () => { renderWorkouts(); renderBurn(); renderDietPhoto(); renderEst(); renderAdvice(); });
  }
  return init();
});
