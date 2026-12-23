// Isolated page script. Only read rendered tables or individual note metrics.
export function creatorRows() {
  if (location.origin !== "https://creator.xiaohongshu.com") return null;
  const alias = {
    标题: [
      "笔记标题",
      "笔记",
      "作品名称",
      "标题",
      "笔记名称",
      "笔记信息",
      "作品信息",
      "笔记内容",
    ],
    发布时间: ["发布时间", "发布日期"],
    曝光量: ["曝光数", "曝光", "曝光量", "曝光次数", "展现量"],
    阅读量: [
      "阅读",
      "阅读量",
      "观看量",
      "观看数",
      "观看",
      "浏览量",
      "阅读次数",
      "观看次数",
    ],
    点赞: ["点赞", "点赞数", "点赞量", "获赞数", "获赞", "赞"],
    收藏: ["收藏", "收藏数", "收藏量"],
    评论: ["评论", "评论数", "评论量"],
    分享: ["分享", "分享数", "分享量", "转发", "转发量"],
    涨粉: ["涨粉", "涨粉数", "新增关注", "新增粉丝", "新增粉丝数"],
    咨询: ["咨询", "咨询量", "咨询数"],
    转化: ["转化", "转化数", "转化量"],
    账号标识: ["小红书号", "账号标识"],
    笔记ID: ["笔记ID", "笔记id"],
  };
  const clean = (t) =>
    t.replace(/[\s：:↑↓↕]/g, "").replace(/[(（](次|人|个)[)）]$/, "");
  const key = (t) =>
    Object.keys(alias).find((k) => alias[k].includes(clean(t)));
  const visible = (el) =>
    el.getClientRects().length && getComputedStyle(el).visibility !== "hidden";
  const text = (el) => el?.innerText?.trim() || "";
  const idOf = (v) => v?.match(/^[0-9a-f]{24}$/i)?.[0] || "";
  const account =
    (document.body.innerText.match(/(?:^|\n)\s*小红书号\s*[:：]\s*([\w.-]+)/) ||
      [])[1] || "";
  const rows = [];
  function readId(row) {
    for (const link of row.querySelectorAll("a[href]")) {
      const u = new URL(link.href, location.href);
      if (
        !["www.xiaohongshu.com", "creator.xiaohongshu.com"].includes(u.hostname)
      )
        continue;
      const id =
        idOf(
          u.pathname.match(
            /\/(?:explore|discovery\/item|search_result|note-detail)\/([\w-]+)/,
          )?.[1],
        ) ||
        idOf(u.searchParams.get("noteId") || u.searchParams.get("note_id"));
      if (id) return id;
    }
    return idOf(row.dataset.noteId);
  }
  function normalizeCoverUrl(raw) {
    if (!raw || raw === "none" || raw.startsWith("data:")) return "";
    try {
      const u = new URL(raw, location.href);
      if (
        !/^https?:$/.test(u.protocol) ||
        u.port ||
        u.username ||
        u.password ||
        !/(?:^|\.)(?:xhscdn\.com|xiaohongshu\.com)$/i.test(u.hostname) ||
        /avatar|fe-platform/i.test(u.hostname) ||
        /avatar/i.test(u.pathname)
      )
        return "";
      u.protocol = "https:";
      return u.href;
    } catch {
      return "";
    }
  }
  function extractUrls(node) {
    const out = [];
    if (!node || node.nodeType !== 1) return out;
    if (node.tagName === "IMG") {
      if (node.naturalWidth > 0 && node.naturalWidth < 40) return out;
      if (node.currentSrc) out.push(node.currentSrc);
      const srcset = node.getAttribute("srcset");
      if (srcset) {
        const first = srcset.split(",")[0]?.trim().split(/\s+/)[0];
        if (first) out.push(first);
      }
      for (const attr of ["data-src", "data-original", "data-lazy-src", "src"]) {
        const v = node.getAttribute(attr);
        if (v) out.push(v);
      }
    }
    const bg = getComputedStyle(node).backgroundImage || "";
    for (const m of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (m[1]) out.push(m[1]);
    }
    const style = node.getAttribute("style") || "";
    for (const m of style.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (m[1]) out.push(m[1]);
    }
    return out;
  }
  function cover(el) {
    if (!el) return "";
    const preferred = el.matches(
      '.thumbnail,.note-card__cover,.note-cover,.cover,[class*="thumb"],[class*="cover"]',
    )
      ? [el]
      : [
          ...el.querySelectorAll(
            '.thumbnail,.note-card__cover,.note-cover,.cover,[class*="thumb"],[class*="cover"]',
          ),
        ];
    const scopes = preferred.length ? [...preferred, el] : [el];
    const seen = new Set();
    for (const scope of scopes) {
      const nodes = [
        scope,
        ...scope.querySelectorAll('img,[style*="background"],[class*="img"],[class*="pic"],[class*="cover"],[class*="thumb"]'),
        ...(scope === el ? [] : [...scope.querySelectorAll("*")]),
      ];
      for (const node of nodes) {
        if (!node || seen.has(node)) continue;
        seen.add(node);
        for (const raw of extractUrls(node)) {
          const href = normalizeCoverUrl(raw);
          if (href) return href;
        }
      }
    }
    return "";
  }
  function add(r) {
    if (!r.标题 && !r.笔记ID) return;
    if (r.笔记ID)
      r.作品链接 = "https://www.xiaohongshu.com/explore/" + r.笔记ID;
    if (account && !r.账号标识) r.账号标识 = account;
    rows.push(r);
  }
  const page = location.pathname.replace(/\/$/, "");
  const timestamp = (el) =>
    text(el).match(/\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/)?.[0] || "";
  // The note manager presents five icon counters, with comments before likes.
  if (page === "/new/note-manager") {
    const cards = [...document.querySelectorAll(".note-card")].filter(visible);
    for (const card of cards) {
      const cells = [
        ...card.querySelectorAll(".note-card__row--stats .note-card__stat"),
      ];
      if (cells.length !== 5) continue;
      const r = {
        标题: text(card.querySelector(".note-card__title")),
        发布时间: timestamp(card.querySelector(".note-card__row--time")),
        笔记ID: readId(card),
        来源: "笔记管理",
        封面地址: cover(card),
      };
      if (!r.发布时间) continue;
      ["阅读量", "评论", "点赞", "收藏", "分享"].forEach((k, i) => {
        if (visible(cells[i]))
          r[k] = text(cells[i].querySelector("span") || cells[i]);
      });
      add(r);
    }
    if (cards.length)
      return { creator: true, url: location.href, rows: rows.slice(0, 200) };
  }
  if (page === "/statistics/note-detail") {
    const info = [...document.querySelectorAll(".note-copy")].find(visible);
    const blocks = [
      ...document.querySelectorAll(".data-row .block-container"),
    ].filter(visible);
    if (info && blocks.length) {
      const r = {
        标题: text(info.querySelector(".note-title")),
        发布时间: timestamp(info.querySelector(".publish-time")),
        笔记ID: idOf(new URL(location.href).searchParams.get("noteId")),
        来源: "笔记数据详情",
        封面地址: cover(info) || cover(info.parentElement),
      };
      for (const block of blocks) {
        const k = key(text(block.querySelector(".des")));
        if (
          k &&
          [
            "曝光量",
            "阅读量",
            "评论",
            "点赞",
            "收藏",
            "分享",
            "涨粉",
            "咨询",
            "转化",
          ].includes(k)
        )
          r[k] = text(block.querySelector(":scope > .content"));
      }
      add(r);
      return { creator: true, url: location.href, rows };
    }
  }
  const tables = document.querySelectorAll(
    "table,[role=table],[role=grid],.el-table,.ant-table,.d-table,.table-container",
  );
  for (const table of tables) {
    if (!visible(table)) continue;
    const headers = [
      ...table.querySelectorAll(
        "thead th,[role=columnheader],.table-header .cell,.d-table-header-cell",
      ),
    ].map((el) => key(text(el)));
    if (!headers.some((k) => k === "标题" || k === "笔记ID")) continue;
    for (const row of table.querySelectorAll(
      "tbody tr,[role=row],.table-row,.d-table-row",
    )) {
      if (!visible(row) || row.closest("thead")) continue;
      const cells = [
        ...row.querySelectorAll(
          "td,[role=cell],[role=gridcell],.cell,.d-table-cell",
        ),
      ].filter(
        (el) =>
          !el.parentElement.closest(
            "td,[role=cell],[role=gridcell],.cell,.d-table-cell",
          ),
      );
      if (!cells.length) continue;
      const r = { 笔记ID: readId(row) };
      cells.forEach((cell, i) => {
        if (!r.封面地址) r.封面地址 = cover(cell);
        const k = headers[i],
          v = text(cell);
        if (!k || !v) return;
        if (k === "标题")
          r.标题 =
            text(cell.querySelector(".title,.note-title,[title]")) ||
            v.split("\n")[0];
        else if (k === "笔记ID") r.笔记ID = idOf(v) || r.笔记ID;
        else if (k === "发布时间") {
          const date = v.match(/\d{4}-\d\d-\d\d[ T]\d\d:\d\d/)?.[0];
          if (date) r[k] = date;
        } else r[k] = v.split("\n")[0];
      });
      add(r);
    }
    if (rows.length) break;
  }
  if (!rows.length) {
    const u = new URL(location.href);
    const id = idOf(
      u.searchParams.get("noteId") ||
        u.searchParams.get("note_id") ||
        location.pathname.split("/").pop(),
    );
    const title = text(
      document.querySelector(
        ".note-title,.note-info .title,.note-detail-title",
      ),
    );
    if (id || title) {
      const noteRoot =
        document.querySelector(".note-info,.note-detail,.note-header,.note-copy")
          ?.parentElement || document.body;
      const r = { 标题: title, 笔记ID: id, 封面地址: cover(noteRoot) };
      for (const el of document.querySelectorAll("div,span,p,dt,label")) {
        if (!visible(el) || el.children.length) continue;
        const k = key(text(el));
        if (!k || ["标题", "发布时间", "账号标识", "笔记ID"].includes(k))
          continue;
        const parent = el.parentElement;
        const value =
          text(
            parent.querySelector(".value,.count,.number,.num,.data-value"),
          ) ||
          text(el.nextElementSibling) ||
          text(el.previousElementSibling);
        if (value) r[k] = value.split("\n")[0];
      }
      add(r);
    }
  }
  return { creator: true, url: location.href, rows: rows.slice(0, 200) };
}
