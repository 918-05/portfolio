/* ============ 娱乐板块：小游戏 / 手工绘画 / 电影 / 书籍 ============ */
WB.register(function () {
  const $ = WB.$, S = WB.S;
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
  const CFG = [
    { key: "games", mod: "game", sel: "#gamesList", icon: "gamepad", card: "#card-games", rot: "games" },
    { key: "crafts", mod: "craft", sel: "#craftsList", icon: "scissors", card: "#card-crafts", rot: "crafts" },
    { key: "movies", mod: "movie", sel: "#moviesList", icon: "film", card: "#card-movies", rot: "movies" },
    { key: "books", mod: "book", sel: "#booksList", icon: "book", card: "#card-books", rot: "books" },
  ];
  function linkList(c) {
    const seed = seedFrom(WB.todayStr() + "|" + c.key) + (ROT[c.rot] || 0) * 9973;
    const list = WB.KB.merged(c.mod) || [];
    const ordered = shuffleSeed(list.map((x) => ({ id: x.id, item: x.item })), seed);
    $(c.sel).innerHTML = ordered.map(({ id, item }) =>
      `<div class="link-item" data-kb="${id}">
        <span class="l-ico">${WB.icon(c.icon)}</span>
        <div class="l-main"><div class="l-title">${item.url ? `<a href="${WB.esc(item.url)}" target="_blank" rel="noopener">${WB.esc(item.name)}</a>` : WB.esc(item.name)}</div>
        <div class="l-sub">${WB.esc(item.desc || item.note || "")}</div>
        ${WB.KB.noteShow(id)}${WB.KB.controls(id, { row: true })}</div>
        ${item.url ? `<a class="l-open" href="${WB.esc(item.url)}" target="_blank" rel="noopener">${item.note ? "看看 →" : "去玩 →"}</a>` : ""}
      </div>`).join("");
  }
  function addCardTools(c) {
    const head = $(c.card + " .card-head");
    if (!head || head.querySelector(".kb-tools")) return;
    const wrap = document.createElement("div");
    wrap.className = "kb-tools";
    wrap.innerHTML =
      '<button class="mini-btn kb-refresh" type="button" title="换一批 / 每日更新"><svg class="ico"><use href="#ico-refresh"/></svg> 换一批</button>' +
      '<button class="mini-btn kb-add" type="button" title="添加自己的内容"><svg class="ico"><use href="#ico-plus"/></svg> 添加</button>' +
      '<button class="mini-btn kb-ai" type="button" title="用 AI 生成一批"><svg class="ico"><use href="#ico-ai"/></svg> AI 生成</button>';
    wrap.querySelector(".kb-refresh").addEventListener("click", () => { ROT[c.rot] = (ROT[c.rot] || 0) + 1; linkList(c); });
    wrap.querySelector(".kb-add").addEventListener("click", () => WB.openAdd(c.mod));
    wrap.querySelector(".kb-ai").addEventListener("click", () => WB.genModule(c.mod));
    head.appendChild(wrap);
    WB.setContentRenderer(c.mod, () => linkList(c));
  }
  function init() {
    CFG.forEach(linkList);
    CFG.forEach(addCardTools);
  }
  return init();
});
