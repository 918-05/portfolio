/* ============ 工具板块：计算器 / 翻译 / 单位换算 / 番茄钟 ============ */
WB.register(function () {
  const $ = WB.$;

  /* ---------- 计算器（支持高级函数） ---------- */
  let calcExpr = "";
  let calcDeg = false; // false=弧度, true=角度
  function calcRender() { $("#calcScreen").textContent = calcExpr || "0"; }
  function calcInput(v) {
    if (v === "C") { calcExpr = ""; }
    else if (v === "back") { calcExpr = calcExpr.slice(0, -1); }
    else if (v === "=") {
      try {
        const r = calcEval(calcExpr);
        calcExpr = (r === undefined || !isFinite(r)) ? "错误" : String(Math.round(r * 1e8) / 1e8);
      } catch (e) { calcExpr = "错误"; }
    } else {
      if (calcExpr === "错误") calcExpr = "";
      calcExpr += v;
    }
    calcRender();
  }
  function calcEval(expr) {
    if (!expr) return 0;
    const pre = `var D=Math.PI/180;
      function sin(a){return Math.sin(${calcDeg ? "a*D" : "a"});}
      function cos(a){return Math.cos(${calcDeg ? "a*D" : "a"});}
      function tan(a){return Math.tan(${calcDeg ? "a*D" : "a"});}
      function log(a){return Math.log10(a);}
      function ln(a){return Math.log(a);}
      function sqrt(a){return Math.sqrt(a);}
      function _recip(a){return 1/a;}`;
    let js = expr
      .replace(/x\^y/g, "**")
      .replace(/√\(/g, "sqrt(")
      .replace(/1\/\(/g, "_recip(")
      .replace(/%/g, "/100");
    js = js.replace(/[^0-9.+\-*/() ,a-zA-Z]/g, "");
    return Function(pre + "return (" + js + ")")();
  }

  /* ---------- 翻译（MyMemory，支持多语种） ---------- */
  async function translate() {
    const text = $("#transIn").value.trim();
    const out = $("#transOut");
    if (!text) { out.innerHTML = "先输入要翻译的内容～"; return; }
    out.innerHTML = "翻译中…";
    const from = $("#langFrom").value, to = $("#langTo").value;
    try {
      const data = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`).then((r) => r.json());
      const res = (data.responseData && data.responseData.translatedText) || "翻译失败";
      out.innerHTML = `<b>${WB.esc(res)}</b>`;
    } catch (e) {
      out.innerHTML = "翻译服务暂时不可用（可能网络受限），稍后再试～";
    }
  }

  /* ---------- 单位换算 ---------- */
  const CURRENCIES = [
    { c: "CNY", n: "人民币" }, { c: "USD", n: "美元" }, { c: "EUR", n: "欧元" },
    { c: "JPY", n: "日元" }, { c: "GBP", n: "英镑" }, { c: "HKD", n: "港币" }, { c: "KRW", n: "韩元" },
  ];
  const FALLBACK = { CNY: 1, USD: 0.1393, EUR: 0.1272, JPY: 21.4, GBP: 0.1095, HKD: 1.09, KRW: 189.5 };
  let rates = Object.assign({}, FALLBACK);
  function curName(c) { const x = CURRENCIES.find((q) => q.c === c); return x ? x.n : c; }
  function fillCur() {
    const opts = CURRENCIES.map((q) => `<option value="${q.c}">${q.n}</option>`).join("");
    $("#curFrom").innerHTML = opts; $("#curTo").innerHTML = opts;
    $("#curFrom").value = "CNY"; $("#curTo").value = "USD";
  }
  function convCur() {
    const amt = parseFloat($("#curAmt").value);
    if (!isFinite(amt)) { $("#curOut").textContent = "—"; return; }
    const f = $("#curFrom").value, t = $("#curTo").value;
    const cny = amt / rates[f];
    const res = cny * rates[t];
    $("#curOut").textContent = res.toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + " " + t;
  }
  function loadRates() {
    const cached = WB.load(WB.KEYS.unitsRates, null);
    if (cached && cached.t && Date.now() - cached.t < 6 * 3600 * 1000) {
      rates = cached.r || FALLBACK;
      $("#curNote").textContent = "汇率更新于 " + new Date(cached.t).toLocaleTimeString();
      return;
    }
    fetch("https://open.er-api.com/v6/latest/CNY").then((r) => r.json()).then((d) => {
      if (d && d.rates) {
        rates = d.rates;
        WB.save(WB.KEYS.unitsRates, { t: Date.now(), r: rates });
        $("#curNote").textContent = "实时汇率 · 1 " + curName("CNY") + " ≈ " + (rates["USD"] || "?") + " " + curName("USD");
        convCur();
      }
    }).catch(() => {
      $("#curNote").textContent = "实时汇率获取失败，使用参考值（1 CNY ≈ " + FALLBACK.USD + " USD）";
    });
  }

  /* ---------- 番茄钟（可自定义时长） ---------- */
  let pomoTimer = null, pomoLeft = 25 * 60, pomoTotal = 25 * 60, pomoRunning = false, pomoRound = WB.load(WB.KEYS.pomo, 0);
  function pomoSet(min) {
    min = Math.max(1, Math.min(180, Math.round(min) || 25));
    clearInterval(pomoTimer); pomoRunning = false;
    pomoLeft = min * 60; pomoTotal = pomoLeft;
    $("#pomoMin").value = min;
    $("#pomoStart").textContent = "开始";
    pomoRender();
  }
  function pomoRender() {
    const m = Math.floor(pomoLeft / 60), s = pomoLeft % 60;
    $("#pomoTime").textContent = `${WB.pad(m)}:${WB.pad(s)}`;
    $("#pomoCount").textContent = `${pomoRound} 轮`;
    const ring = $(".pomo-ring");
    if (ring) { const pct = pomoTotal ? Math.round((pomoTotal - pomoLeft) / pomoTotal * 100) : 0; ring.style.setProperty("--pomo", pct); }
  }
  function pomoStart() {
    if (pomoRunning) { clearInterval(pomoTimer); pomoRunning = false; $("#pomoStart").textContent = "继续"; return; }
    pomoRunning = true; $("#pomoStart").textContent = "暂停";
    pomoTimer = setInterval(() => {
      pomoLeft--; pomoRender();
      if (pomoLeft <= 0) {
        clearInterval(pomoTimer); pomoRunning = false; $("#pomoStart").textContent = "开始";
        pomoRound++; WB.save(WB.KEYS.pomo, pomoRound); pomoRender();
        if ("Notification" in window && Notification.permission === "granted") new Notification("番茄钟完成，休息一下吧");
        else alert("时间到！番茄钟完成");
      }
    }, 1000);
  }

  function init() {
    /* 计算器 */
    WB.$$(".ck").forEach((b) => { if (b.dataset.v === undefined) return; b.addEventListener("click", () => calcInput(b.dataset.v)); });
    WB.$$(".cf").forEach((b) => { if (b.dataset.v === undefined) return; b.addEventListener("click", () => calcInput(b.dataset.v)); });
    $("#calcEq").addEventListener("click", () => calcInput("="));
    $("#calcClear").addEventListener("click", () => calcInput("C"));
    $("#calcDegBtn").addEventListener("click", () => {
      calcDeg = !calcDeg;
      $("#calcDegBtn").textContent = calcDeg ? "角度" : "弧度";
      $("#calcDegBtn").classList.toggle("active", calcDeg);
    });
    calcRender();

    /* 翻译 */
    $("#transBtn").addEventListener("click", translate);
    $("#swapLang").addEventListener("click", () => {
      const f = $("#langFrom").value;
      $("#langFrom").value = $("#langTo").value;
      $("#langTo").value = f;
      if ($("#transIn").value.trim()) translate();
    });
    $("#transIn").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) translate(); });

    /* 单位换算 */
    fillCur();
    loadRates();
    $("#kJ").addEventListener("input", () => {
      const v = parseFloat($("#kJ").value);
      $("#kcal").value = isFinite(v) ? Math.round(v / 4.184 * 100) / 100 : "";
    });
    $("#kcal").addEventListener("input", () => {
      const v = parseFloat($("#kcal").value);
      $("#kJ").value = isFinite(v) ? Math.round(v * 4.184 * 100) / 100 : "";
    });
    $("#curAmt").addEventListener("input", convCur);
    $("#curFrom").addEventListener("change", convCur);
    $("#curTo").addEventListener("change", convCur);
    $("#unitCat").addEventListener("change", () => {
      const cur = $("#unitCat").value === "currency";
      $("#unitEnergy").style.display = cur ? "none" : "block";
      $("#unitCurrency").style.display = cur ? "block" : "none";
    });

    /* 番茄钟 */
    if ("Notification" in window && Notification.permission === "default") { try { Notification.requestPermission(); } catch (e) {} }
    pomoSet(25);
    $("#pomoStart").addEventListener("click", pomoStart);
    $("#pomoReset").addEventListener("click", () => pomoSet(Number($("#pomoMin").value) || 25));
    $("#pomoApply").addEventListener("click", () => pomoSet(Number($("#pomoMin").value)));
    WB.$$(".chip").forEach((b) => b.addEventListener("click", () => {
      WB.$$(".chip").forEach((x) => x.classList.remove("active")); b.classList.add("active");
      pomoSet(Number(b.dataset.min));
    }));
    WB.$(".chip").classList.add("active");
  }
  return init();
});
