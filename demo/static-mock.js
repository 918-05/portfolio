/* ============================================================
 * 静态演示版 · 后端接口模拟层
 * 作品集中的工作台演示为纯静态站点（GitHub Pages），没有 Node 后端。
 * 本文件在 data.js 之前加载，拦截所有 /api/ 请求并用浏览器本地能力模拟，
 * 使工作台前端 6 个模块无需修改一行代码即可完整交互。
 * 注意：AI 生成/识图需要真实密钥与服务端转发，静态版给出友好提示。
 * ============================================================ */
(function () {
  var nativeFetch = window.fetch.bind(window);
  var SYNC_STORE = "wb_demo_cloud"; // 模拟"云端"存储桶

  function json(obj, code) {
    return new Response(JSON.stringify(obj), {
      status: code || 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  function isSync(msg) {
    return typeof msg === "string" && (msg.indexOf("/api/sync") === 0 || msg === "/api/sync");
  }

  // 演示热点（当实时热搜不可用时的兜底内容）
  var DEMO_NEWS = [
    { title: "2026 年产品岗位能力模型有哪些新变化", url: "", summary: "AI 协作能力正成为产品经理的核心竞争力之一。" },
    { title: "从 0 到 1 做个人产品：一份完整复盘", url: "", summary: "独立闭环一个项目，比参与十个大项目更锻炼产品判断力。" },
    { title: "PWA 还是原生 App？一次务实的权衡", url: "", summary: "零上架成本与即点即用，是小团队验证想法的优选。" },
    { title: "如何把用户吐槽拆解成产品解法", url: "", summary: "听到'不好用'只是起点，分层拆解才是产品功力。" },
    { title: "设计师必看的微交互细节清单", url: "", summary: "44px 触控目标、3D 投影按钮、柔和过渡。" },
  ];

  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();

    // ---- 云同步：用 localStorage 模拟远端存储桶 ----
    if (url.indexOf("/api/sync") === 0) {
      if (method === "PUT") {
        try {
          var body = JSON.parse((init && init.body) || "{}");
          var store = JSON.parse(localStorage.getItem(SYNC_STORE) || "{}");
          store[body.a || "demo"] = { data: body.data || {}, updatedAt: Date.now() };
          localStorage.setItem(SYNC_STORE, JSON.stringify(store));
          return Promise.resolve(json({ ok: true, updatedAt: Date.now() }));
        } catch (e) {
          return Promise.resolve(json({ ok: false, error: "demo" }));
        }
      } else {
        try {
          var u = new URL(url, location.href);
          var acc = u.searchParams.get("a") || "demo";
          var store2 = JSON.parse(localStorage.getItem(SYNC_STORE) || "{}");
          var rec = store2[acc];
          return Promise.resolve(json({ ok: true, data: rec ? rec.data : {}, updatedAt: rec ? rec.updatedAt : 0 }));
        } catch (e) {
          return Promise.resolve(json({ ok: true, data: {}, updatedAt: 0 }));
        }
      }
    }

    // ---- 微博热搜：静态版返回演示热点 ----
    if (url.indexOf("/api/weibo") === 0) {
      return Promise.resolve(json({ ok: true, list: DEMO_NEWS }));
    }

    // ---- AI 生成：静态版无服务端密钥，给出引导 ----
    if (url.indexOf("/api/gen") === 0) {
      return Promise.resolve(json({
        ok: false,
        error: "演示版暂不支持 AI 生成（需服务端密钥转发，正式版可用）",
      }));
    }

    // ---- 拍图识别：同上 ----
    if (url.indexOf("/api/recognize") === 0) {
      return Promise.resolve(json({
        ok: false,
        error: "演示版暂不支持 AI 识图（需服务端密钥转发，正式版可用）",
      }));
    }

    // ---- TTS：优先交给浏览器原生语音，此处兜底拒绝即可 ----
    if (url.indexOf("/api/tts") === 0) {
      return Promise.reject(new Error("tts via native speechSynthesis"));
    }

    // ---- 其他请求（外部公开 API：翻译、汇率等）走原生 ----
    return nativeFetch(input, init);
  };

  // 演示版角标：让用户知道这是静态演示，功能以正式工作台为准
  window.__WB_DEMO__ = true;
})();
