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
    if (!raw || raw === "none") return "";
    const trimmed = raw.trim();
    if (/^data:image\/(jpeg|png|gif|webp|avif);base64,/i.test(trimmed)) {
      return trimmed.length < 3000000 ? trimmed : "";
    }
    if (trimmed.startsWith("blob:")) return trimmed;
    if (trimmed.startsWith("data:")) return "";
    try {
      const u = new URL(trimmed, location.href);
      if (
        !/^https?:$/.test(u.protocol) ||
        u.port ||
        u.username ||
        u.password ||
        /avatar|fe-platform/i.test(u.hostname) ||
        /(?:^|\/)(?:avatar|favicon|logo|sprite)\b/i.test(u.pathname) ||
        /\.svg(?:$|\?)/i.test(u.pathname)
      )
        return "";
      if (/(?:^|\.)(?:xhscdn\.com|xiaohongshu\.com)$/i.test(u.hostname))
        u.protocol = "https:";
      return u.href;
    } catch {
      return "";
    }
  }
  function isTinyOrAvatar(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.closest?.('header,nav,[class*="avatar"],[class*="user-info"]'))
      return true;
    if (node.tagName === "IMG") {
      if (
        node.naturalWidth > 0 &&
        node.naturalHeight > 0 &&
        node.naturalWidth < 40 &&
        node.naturalHeight < 40
      )
        return true;
    }
    const rect = node.getBoundingClientRect?.();
    if (rect && rect.width > 0 && rect.height > 0 && rect.width < 32 && rect.height < 32)
      return true;
    return false;
  }
  function extractUrls(node) {
    const out = [];
    if (!node || node.nodeType !== 1 || isTinyOrAvatar(node)) return out;
    if (node.tagName === "IMG") {
      if (node.currentSrc) out.push(node.currentSrc);
      const srcset = node.getAttribute("srcset");
      if (srcset) {
        const first = srcset.split(",")[0]?.trim().split(/\s+/)[0];
        if (first) out.push(first);
      }
      for (const attr of [
        "data-src",
        "data-original",
        "data-lazy-src",
        "data-url",
        "src",
      ]) {
        const v = node.getAttribute(attr);
        if (v) out.push(v);
      }
    } else if (node.tagName === "SOURCE") {
      const srcset = node.getAttribute("srcset");
      if (srcset) {
        const first = srcset.split(",")[0]?.trim().split(/\s+/)[0];
        if (first) out.push(first);
      }
      const src = node.getAttribute("src");
      if (src) out.push(src);
    } else if (node.tagName === "VIDEO") {
      const poster = node.getAttribute("poster");
      if (poster) out.push(poster);
    }
    for (const pseudo of [null, "::before", "::after"]) {
      const bg = getComputedStyle(node, pseudo).backgroundImage || "";
      if (bg && bg !== "none") {
        for (const m of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
          if (m[1]) out.push(m[1]);
        }
      }
    }
    const style = node.getAttribute("style") || "";
    if (style.includes("url(")) {
      for (const m of style.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
        if (m[1]) out.push(m[1]);
      }
    }
    return out;
  }
  function collectElements(root, out = []) {
    if (!root) return out;
    if (root.nodeType === 1) out.push(root);
    const children = root.children || [];
    for (const child of children) {
      collectElements(child, out);
      if (child.shadowRoot) collectElements(child.shadowRoot, out);
    }
    if (root.shadowRoot) collectElements(root.shadowRoot, out);
    return out;
  }
  function cover(el) {
    if (!el) return "";
    const preferredSel =
      '.thumbnail,.note-card__cover,.note-cover,.cover,[class*="thumb"],[class*="cover"],[class*="media"],[class*="poster"],[class*="image"],[class*="img"]';
    const preferred = el.matches?.(preferredSel)
      ? [el]
      : [...(el.querySelectorAll?.(preferredSel) || [])];
    const scopes = preferred.length ? [...preferred, el] : [el];
    const seen = new Set();
    for (const scope of scopes) {
      for (const node of collectElements(scope)) {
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
  function coverNear(el) {
    let cur = el;
    for (let depth = 0; depth < 4 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
      const found = cover(cur);
      if (found) return found;
      cur = cur.parentElement;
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
        封面地址: coverNear(info),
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
      const noteRoot = document.querySelector(
        ".note-copy,.note-title,.note-info,.note-detail,.note-header",
      );
      const r = {
        标题: title,
        笔记ID: id,
        封面地址: coverNear(noteRoot) || cover(document.body),
      };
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
