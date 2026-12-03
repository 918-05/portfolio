/* ============ 计划板块：日历 + ToDo + 时间安排 ============ */
WB.register(function () {
  const $ = WB.$;
  let calYear, calMonth, selectedDate = WB.todayStr();

  /* ---------- 日历 ---------- */
  function renderCalendar() {
    const grid = $("#calGrid");
    const events = WB.load(WB.KEYS.events, []);
    const eventDates = new Set(events.map((e) => e.date));
    const first = new Date(calYear, calMonth, 1);
    const startW = first.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const prevDays = new Date(calYear, calMonth, 0).getDate();
    $("#calTitle").textContent = `${calYear} 年 ${calMonth + 1} 月`;
    grid.innerHTML = "";
    for (let i = startW - 1; i >= 0; i--) {
      const c = document.createElement("div"); c.className = "cal-cell dim"; c.textContent = prevDays - i; grid.appendChild(c);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const c = document.createElement("div"); c.className = "cal-cell";
      const ds = `${calYear}-${WB.pad(calMonth + 1)}-${WB.pad(d)}`;
      c.textContent = d;
      if (ds === WB.todayStr()) c.classList.add("today");
      if (eventDates.has(ds)) c.classList.add("has-event");
      if (ds === selectedDate) c.classList.add("selected");
      c.addEventListener("click", () => { selectedDate = ds; renderCalendar(); renderEventList(); });
      grid.appendChild(c);
    }
    const total = startW + daysInMonth;
    const tail = (7 - (total % 7)) % 7;
    for (let i = 1; i <= tail; i++) {
      const c = document.createElement("div"); c.className = "cal-cell dim"; c.textContent = i; grid.appendChild(c);
    }
  }
  function renderEventList() {
    const list = $("#eventList");
    const events = WB.load(WB.KEYS.events, []).filter((e) => e.date === selectedDate).sort((a, b) => a.id.localeCompare(b.id));
    if (!events.length) { list.innerHTML = `<div class="empty">${selectedDate} 暂无安排，点上方「+ 添加事件」</div>`; return; }
    list.innerHTML = events.map((e) => `<div class="event-item">
      <div class="e-body"><div class="e-title">${WB.esc(e.title)}</div>${e.note ? `<div class="e-note">${WB.esc(e.note)}</div>` : ""}</div>
      <button class="e-del" data-del-event="${e.id}" title="删除">${WB.icon("trash")}</button></div>`).join("");
    WB.$$("[data-del-event]", list).forEach((b) => b.addEventListener("click", () => {
      WB.save(WB.KEYS.events, WB.load(WB.KEYS.events, []).filter((x) => x.id !== b.dataset.delEvent));
      renderCalendar(); renderEventList(); WB.renderHeroStats();
    }));
  }
  function openEventPrompt() {
    $("#promptTitle").textContent = "添加事件";
    $("#promptBody").innerHTML = `
      <label>日期<input type="date" id="evDate" value="${selectedDate}" /></label>
      <label>标题<input type="text" id="evTitle" placeholder="事件标题" maxlength="60" /></label>
      <label>备注<textarea id="evNote" placeholder="可选备注…" maxlength="200" rows="2"></textarea></label>
      <div class="form-actions"><button type="button" class="mini-btn" data-close="modal-prompt">取消</button><button type="button" class="mini-btn solid" id="evSave">保存</button></div>`;
    WB.openModal("modal-prompt");
    $("#evTitle").focus();
    $("#evSave").addEventListener("click", () => {
      const date = $("#evDate").value || WB.todayStr();
      const title = $("#evTitle").value.trim();
      if (!title) return;
      const arr = WB.load(WB.KEYS.events, []);
      arr.push({ id: WB.uid(), date, title, note: $("#evNote").value.trim() });
      WB.save(WB.KEYS.events, arr);
      selectedDate = date; WB.closeModal("modal-prompt"); renderCalendar(); renderEventList(); WB.renderHeroStats();
    });
  }

  /* ---------- ToDo ---------- */
  function renderTodos() {
    const list = $("#todoList");
    const todos = WB.load(WB.KEYS.todos, []);
    const total = todos.length;
    const done = todos.filter((t) => t.done).length;
    $("#todoProgress").textContent = `${done}/${total}`;
    if (!total) { list.innerHTML = `<div class="empty">还没有计划，添加一个开始今天的打卡吧</div>`; }
    else {
      list.innerHTML = todos.map((t) => `<div class="todo-item ${t.done ? "done" : ""}">
        <div class="box" data-toggle="${t.id}">${t.done ? WB.icon("check") : ""}</div>
        <div class="t-text">${WB.esc(t.text)}</div>
        <button class="t-del" data-del-todo="${t.id}" title="删除">${WB.icon("trash")}</button></div>`).join("");
      WB.$$("[data-toggle]", list).forEach((b) => b.addEventListener("click", () => {
        const arr = WB.load(WB.KEYS.todos, []); const item = arr.find((x) => x.id === b.dataset.toggle);
        if (item) item.done = !item.done; WB.save(WB.KEYS.todos, arr); WB.updateCheckin(); renderTodos();
      }));
      WB.$$("[data-del-todo]", list).forEach((b) => b.addEventListener("click", () => {
        WB.save(WB.KEYS.todos, WB.load(WB.KEYS.todos, []).filter((x) => x.id !== b.dataset.delTodo));
        WB.updateCheckin(); renderTodos();
      }));
    }
    WB.updateCheckinUI();
  }

  /* ---------- 时间安排（按星期循环） ---------- */
  const WD_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const WD_ORDER = [1, 2, 3, 4, 5, 6, 0]; // getDay 值：周一..周日
  function loadSchWeek() {
    let w = WB.load(WB.KEYS.scheduleWeek, null);
    if (w === null) {
      const old = WB.load(WB.KEYS.schedule, null); // 迁移旧「每天」数据
      if (Array.isArray(old) && old.length) {
        const mk = () => old.map((s) => ({ id: WB.uid(), time: s.time || "09:00", text: s.text || "" }));
        w = [mk(), mk(), mk(), mk(), mk(), mk(), mk()];
      } else {
        w = [[], [], [], [], [], [], []];
      }
      WB.save(WB.KEYS.scheduleWeek, w);
      if (old) WB.save(WB.KEYS.schedule, []);
    }
    if (!Array.isArray(w) || w.length !== 7) w = [[], [], [], [], [], [], []];
    return w.map((d) => (Array.isArray(d) ? d : (d ? [d] : [])));
  }
  let slotEdit = null;
  let holOpen = false;
  let holDate = WB.todayStr();

  function repeatLabel(dows) {
    if (!dows || !dows.length) return "";
    if (dows.length === 7) return "每天";
    const wd = [1, 2, 3, 4, 5];
    if (wd.every((d) => dows.includes(d)) && dows.length === 5) return "工作日";
    const sorted = dows.slice().sort((a, b) => WD_ORDER.indexOf(a) - WD_ORDER.indexOf(b));
    return "每周" + sorted.map((d) => WD_LABELS[(d + 6) % 7].replace("周", "")).join("/");
  }
  function schSlotHtml(s, dow, isToday, holDateStr) {
    const done = s.lastDone === WB.todayStr();
    const rl = repeatLabel(s.dows);
    const rlBadge = rl ? `<span class="ss-rep">${WB.esc(rl)}</span>` : "";
    if (holDateStr != null) {
      return `<div class="sch-slot ${isToday ? "is-today" : ""} ${done ? "done" : ""}">
        <span class="ss-time">${WB.esc(s.time)}</span>
        <span class="ss-text">${WB.esc(s.text)}</span>${rlBadge}
        <button class="ss-done ${done ? "done" : ""}" data-done-hol="${holDateStr}:${s.id}" title="今日完成">${done ? WB.icon("check") : WB.icon("circle")}</button>
        <button class="ss-del" data-del-hol="${holDateStr}:${s.id}" title="删除">${WB.icon("trash")}</button>
      </div>`;
    }
    return `<div class="sch-slot ${isToday ? "is-today" : ""} ${done ? "done" : ""}">
      <span class="ss-time">${WB.esc(s.time)}</span>
      <span class="ss-text">${WB.esc(s.text)}</span>${rlBadge}
      <button class="ss-edit" data-edit-slot="${dow}:${s.id}" title="编辑">${WB.icon("pencil")}</button>
      <button class="ss-done ${done ? "done" : ""}" data-done-slot="${dow}:${s.id}" title="今日完成">${done ? WB.icon("check") : WB.icon("circle")}</button>
      <button class="ss-del" data-del-slot="${dow}:${s.id}" title="删除">${WB.icon("trash")}</button>
    </div>`;
  }
  function computeDows() {
    const mode = $("#slotRepeat").value;
    const primary = Number($("#slotDow").value);
    if (mode === "daily") return [0, 1, 2, 3, 4, 5, 6];
    if (mode === "weekday") return [1, 2, 3, 4, 5];
    if (mode === "custom") {
      const chk = WB.$$("#slotDows input:checked").map((c) => Number(c.value));
      return chk.length ? chk : [primary];
    }
    return [primary];
  }
  function holidayHtml() {
    const hol = WB.load(WB.KEYS.holidays, {});
    const slots = (hol[holDate] && Array.isArray(hol[holDate])) ? hol[holDate] : [];
    const sorted = slots.slice().sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    const keys = Object.keys(hol).filter((k) => Array.isArray(hol[k]) && hol[k].length).sort();
    return `
      <div class="hol-box">
        <div class="hol-head">${WB.icon("star")} 节假日 / 特殊日模板
          <button type="button" class="mini-btn" id="holToggle">${holOpen ? "收起" : "展开"}</button>
        </div>
        <div class="hol-body" id="holBody" style="${holOpen ? "" : "display:none"}">
          <div class="hol-pick">
            <input type="date" id="holDate" value="${holDate}" />
            <button type="button" class="mini-btn" id="holLoad">载入该日</button>
          </div>
          <form class="slot-form" id="holForm" style="margin-top:8px">
            <div class="sf-row">
              <input type="time" id="holTime" value="10:00" />
              <input type="text" id="holText" placeholder="该日特殊安排（如：陪家人出游 / 春节休息）" maxlength="60" />
              <button type="submit" class="mini-btn solid">${WB.icon("plus")} 添加该日时段</button>
            </div>
          </form>
          <div id="holSlots">${sorted.length ? sorted.map((s) => schSlotHtml(s, null, false, holDate)).join("") : `<div class="empty">该日暂无特殊安排；设置后，「今日安排」会优先显示这里的内容。</div>`}</div>
          ${keys.length ? `<div class="hol-tip">已设置特殊日：${keys.map((d) => `<span class="hol-chip">${d}</span>`).join(" ")}</div>` : ""}
        </div>
      </div>`;
  }
  function bindHolidayHandlers() {
    const tgl = $("#holToggle"); if (tgl) tgl.addEventListener("click", () => { holOpen = !holOpen; renderSchedule(); });
    const load = $("#holLoad"); if (load) load.addEventListener("click", () => { const v = $("#holDate").value; if (v) { holDate = v; renderSchedule(); } });
    const hf = $("#holForm"); if (hf) hf.addEventListener("submit", (e) => {
      e.preventDefault();
      const time = $("#holTime").value || "10:00";
      const text = $("#holText").value.trim();
      if (!text) { $("#holText").focus(); return; }
      const hol = WB.load(WB.KEYS.holidays, {});
      if (!Array.isArray(hol[holDate])) hol[holDate] = [];
      hol[holDate].push({ id: WB.uid(), time, text, lastDone: "" });
      WB.save(WB.KEYS.holidays, hol);
      $("#holText").value = ""; WB.updateCheckin(); renderSchedule();
    });
    WB.$$("#schedule [data-del-hol]").forEach((b) => b.addEventListener("click", () => {
      const [date, id] = b.dataset.delHol.split(":");
      const hol = WB.load(WB.KEYS.holidays, {});
      if (hol[date]) hol[date] = hol[date].filter((x) => x.id !== id);
      if (!hol[date] || !hol[date].length) delete hol[date];
      WB.save(WB.KEYS.holidays, hol); WB.updateCheckin(); renderSchedule();
    }));
    WB.$$("#schedule [data-done-hol]").forEach((b) => b.addEventListener("click", () => {
      const [date, id] = b.dataset.doneHol.split(":");
      const hol = WB.load(WB.KEYS.holidays, {});
      const item = (hol[date] || []).find((x) => x.id === id);
      if (!item) return;
      const t = WB.todayStr();
      item.lastDone = item.lastDone === t ? "" : t;
      WB.save(WB.KEYS.holidays, hol); WB.updateCheckin(); renderSchedule();
    }));
  }
  function renderSchedule() {
    const todayIdx = new Date().getDay();
    const todayLabel = WD_LABELS[(todayIdx + 6) % 7];
    const todayDate = WB.todayStr();
    const hol = WB.load(WB.KEYS.holidays, {});
    const isHol = hol[todayDate] && Array.isArray(hol[todayDate]);
    const week = loadSchWeek();
    const todaySlots = isHol
      ? hol[todayDate].slice().sort((a, b) => (a.time || "").localeCompare(b.time || ""))
      : (week[todayIdx] || []).slice().sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    const box = $("#schedule");
    box.innerHTML = `
      <div class="sch-today">
        <div class="sch-today-head">${WB.icon("clock")} 今日安排（${todayLabel}）
          ${isHol ? `<span class="hol-flag">${WB.icon("star")} 特殊日模板</span>` : ""}
        </div>
        ${isHol ? `<div class="hol-note">今日已启用「特殊日模板」，覆盖每周循环安排。</div>` : ""}
        ${todaySlots.length ? todaySlots.map((s) => schSlotHtml(s, todayIdx, true, isHol ? todayDate : null)).join("") : `<div class="empty">今天还没排时间，下面给${todayLabel}加一个吧～</div>`}
      </div>
      <form class="slot-form" id="slotForm">
        <div class="sf-row">
          <label>星期<select id="slotDow">${WD_ORDER.map((d) => `<option value="${d}" ${d === todayIdx ? "selected" : ""}>${WD_LABELS[(d + 6) % 7]}</option>`).join("")}</select></label>
          <input type="time" id="slotTime" value="09:00" />
          <input type="text" id="slotText" placeholder="安排（如：深度工作 / 健身 / 阅读）" maxlength="60" />
        </div>
        <div class="sf-row">
          <label>重复<select id="slotRepeat">
            <option value="once">仅当天</option>
            <option value="daily">每天</option>
            <option value="weekday">工作日(周一~五)</option>
            <option value="custom">自定义星期…</option>
          </select></label>
          <div class="sf-dows" id="slotDows" style="display:none">${WD_ORDER.map((d) => `<label class="dw"><input type="checkbox" value="${d}" />${WD_LABELS[(d + 6) % 7].replace("周", "")}</label>`).join("")}</div>
        </div>
        <div class="sf-actions">
          <button type="submit" class="mini-btn solid">${WB.icon("plus")} ${slotEdit ? "更新时段" : "保存时段"}</button>
          <span class="sf-tip">支持「每天 / 工作日 / 自定义星期」跨天重复；按星期排好后每周自动循环</span>
        </div>
      </form>
      <div class="sch-week">
        <div class="sw-group">每周日程（${week.filter((d) => d.length).length}/7 已排）</div>
        ${WD_ORDER.map((d) => {
          const slots = (week[d] || []).slice().sort((a, b) => (a.time || "").localeCompare(b.time || ""));
          return `<div class="sch-day ${d === todayIdx ? "is-today" : ""}">
            <div class="sd-date">${WD_LABELS[(d + 6) % 7]}${d === todayIdx ? " · 今天" : ""}${slots.length ? ` · ${slots.length} 项` : ""}</div>
            <div class="sd-slots">${slots.length ? slots.map((s) => schSlotHtml(s, d, false, null)).join("") : `<span class="sd-empty">休息 / 未安排</span>`}</div>
          </div>`;
        }).join("")}
      </div>
      ${holidayHtml()}`;
    $("#slotRepeat").addEventListener("change", (e) => { $("#slotDows").style.display = e.target.value === "custom" ? "" : "none"; });
    $("#slotDow").addEventListener("change", (e) => {
      if ($("#slotRepeat").value === "custom") WB.$$("#slotDows input").forEach((c) => { c.checked = Number(c.value) === Number(e.target.value); });
    });
    $("#slotForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const time = $("#slotTime").value || "09:00";
      const text = $("#slotText").value.trim();
      if (!text) { $("#slotText").focus(); return; }
      const dows = computeDows();
      const id = WB.uid();
      const w = loadSchWeek();
      if (slotEdit) {
        const [ed, eid] = slotEdit.split(":");
        const old = {};
        for (let d = 0; d < 7; d++) { const it = (w[d] || []).find((x) => x.id === eid); if (it) old[d] = it.lastDone; w[d] = (w[d] || []).filter((x) => x.id !== eid); }
        dows.forEach((d) => w[d].push({ id: eid, time, text, lastDone: old[d] || "", dows }));
        slotEdit = null;
        WB.toast("时段已更新");
      } else {
        dows.forEach((d) => w[d].push({ id, time, text, lastDone: "", dows }));
        WB.toast(dows.length > 1 ? "已跨 " + dows.length + " 天重复保存" : WD_LABELS[(dows[0] + 6) % 7] + " 的时段已保存");
      }
      WB.save(WB.KEYS.scheduleWeek, w);
      renderSchedule();
    });
    WB.$$("#schedule [data-del-slot]").forEach((b) => b.addEventListener("click", () => {
      const [d, id] = b.dataset.delSlot.split(":");
      const w = loadSchWeek();
      w[Number(d)] = (w[Number(d)] || []).filter((x) => x.id !== id);
      WB.save(WB.KEYS.scheduleWeek, w); WB.updateCheckin(); renderSchedule();
    }));
    WB.$$("#schedule [data-done-slot]").forEach((b) => b.addEventListener("click", () => {
      const [d, id] = b.dataset.doneSlot.split(":");
      const w = loadSchWeek();
      const item = (w[Number(d)] || []).find((x) => x.id === id);
      if (!item) return;
      const t = WB.todayStr();
      item.lastDone = item.lastDone === t ? "" : t;
      WB.save(WB.KEYS.scheduleWeek, w); WB.updateCheckin(); renderSchedule();
    }));
    WB.$$("#schedule [data-edit-slot]").forEach((b) => b.addEventListener("click", () => {
      const [d, id] = b.dataset.editSlot.split(":");
      const item = (loadSchWeek()[Number(d)] || []).find((x) => x.id === id);
      if (!item) return;
      slotEdit = d + ":" + id;
      $("#slotDow").value = d; $("#slotTime").value = item.time || "09:00"; $("#slotText").value = item.text || "";
      const dows = item.dows || [Number(d)];
      let mode = "once";
      if (dows.length === 7) mode = "daily";
      else if ([1, 2, 3, 4, 5].every((x) => dows.includes(x)) && dows.length === 5) mode = "weekday";
      else if (dows.length > 1) mode = "custom";
      $("#slotRepeat").value = mode;
      $("#slotDows").style.display = mode === "custom" ? "" : "none";
      if (mode === "custom") WB.$$("#slotDows input").forEach((c) => { c.checked = dows.includes(Number(c.value)); });
      $("#slotText").focus();
      $("#slotForm").querySelector("button[type=submit]").textContent = WB.icon("pencil") + " 更新时段";
    }));
    bindHolidayHandlers();
  }

  function init() {
    const n = new Date(); calYear = n.getFullYear(); calMonth = n.getMonth();
    renderCalendar(); renderEventList();
    $("#calPrev").addEventListener("click", () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
    $("#calNext").addEventListener("click", () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });
    $("#addEventBtn").addEventListener("click", openEventPrompt);
    $("#todoForm").addEventListener("submit", (e) => {
      e.preventDefault(); const text = $("#todoInput").value.trim(); if (!text) return;
      const arr = WB.load(WB.KEYS.todos, []); arr.push({ id: WB.uid(), text, done: false });
      WB.save(WB.KEYS.todos, arr); $("#todoInput").value = ""; WB.updateCheckin(); renderTodos();
    });
    renderTodos();
    renderSchedule();
    WB.registerRender("plan", () => { renderCalendar(); renderEventList(); renderTodos(); renderSchedule(); });
  }
  return init();
});
