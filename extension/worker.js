import { creatorRows } from "./creator.js";
import { publicFields, counts } from "./counts.js";
const metrics = [
  "曝光量",
  "阅读量",
  "点赞",
  "收藏",
  "评论",
  "分享",
  "涨粉",
  "咨询",
  "转化",
];
import { readNote } from "./note.js";
const lab = "http://127.0.0.1:3290/";
async function workspace() {
  const tabs = await chrome.tabs.query({ url: lab + "*" });
  const tab =
    tabs.find((t) => t.url === lab) ||
    (await chrome.tabs.create({ url: lab, active: false }));
  for (let i = 0; i < 60; i++) {
    const res = await send(tab.id, "brands").catch(() => null);
    if (res?.brands?.length) return { ...res, desk: tab.id };
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error("无法连接实验室。请打开并刷新灵感墙后重试。");
}
async function send(tabId, op, id, payload) {
  const [response] = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    args: [op, id || "", payload ?? null, lab],
    func: (op, id, payload, target) => {
      const expected = new URL(target);
      if (
        location.origin === expected.origin &&
        location.pathname === expected.pathname
      )
        return window.xhsLabV1?.(op, id, payload);
    },
  });
  if (!response?.result) throw Error("请刷新实验室页面后重试");
  if (response.result.error) throw Error(response.result.error);
  return response.result;
}
async function current(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.url?.startsWith("https://creator.xiaohongshu.com/")) {
    const [entry] = await chrome.scripting.executeScript({
      target: { tabId },
      func: creatorRows,
    });
    const rows = (entry?.result?.rows || []).flatMap((row) => {
      const { stats, approx } = counts(
        Object.fromEntries(metrics.map((k) => [k, row[k]])),
      );
      if (!Object.keys(stats).length) return [];
      for (const k of metrics) delete row[k];
      return [{ ...row, ...stats, 约数: approx.join(",") }];
    });
    if (
      !rows.length &&
      new URL(tab.url).pathname.startsWith("/new/note-manager")
    )
      throw Error(
        "未读到笔记卡片的互动数。请切换至已发布，等卡片显示后重试，或打开单篇笔记数据详情。",
      );
    if (!rows.length)
      throw Error(
        "未找到单篇笔记指标，请打开笔记数据列表或单篇分析页。也可在实验室粘贴后台表格。",
      );
    return { ...entry.result, rows };
  }

  const [res] = await chrome.scripting.executeScript({
    target: { tabId },
    func: readNote,
  });
  if (!res?.result) throw Error("请先打开一篇小红书笔记，等待图文加载完成。");
  const [data] = await chrome.scripting.executeScript({
    target: { tabId, documentIds: [res.documentId] },
    func: publicFields,
  });
  return { ...res.result, ...counts(data?.result || {}) };
}
function allowedImageHost(hostname) {
  return /(?:^|\.)(?:xhscdn\.com|xiaohongshu\.com)$/i.test(hostname);
}
function detectImageMime(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return "image/webp";
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  )
    return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === "avif" || brand === "avis") return "image/avif";
  }
  return "";
}
function bytesToBase64(bytes) {
  let str = "";
  for (let i = 0; i < bytes.length; i += 32768)
    str += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(str);
}
let refererReady;
function ensureRefererRule() {
  if (refererReady) return refererReady;
  refererReady = (async () => {
    if (!chrome.declarativeNetRequest?.updateSessionRules) return;
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [1],
      addRules: [
        {
          id: 1,
          priority: 1,
          action: {
            type: "modifyHeaders",
            requestHeaders: [
              {
                header: "Referer",
                operation: "set",
                value: "https://www.xiaohongshu.com/",
              },
            ],
          },
          condition: {
            initiatorDomains: [chrome.runtime.id],
            requestDomains: ["xhscdn.com", "xiaohongshu.com"],
            resourceTypes: ["xmlhttprequest", "other", "image"],
          },
        },
      ],
    });
  })().catch(() => {});
  return refererReady;
}
async function imageDetail(raw, allowAnyHost = false) {
  if (/^data:image\/(jpeg|png|gif|webp|avif);base64,/i.test(raw)) {
    const [header, data] = raw.split(",");
    return {
      ok: true,
      data,
      type: header.slice(5, -7).toLowerCase(),
    };
  }
  let u;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, reason: "封面地址无效" };
  }
  if (
    (!allowAnyHost && !allowedImageHost(u.hostname)) ||
    !/^https?:$/.test(u.protocol) ||
    u.port ||
    u.username ||
    u.password
  )
    return { ok: false, reason: "域名不支持(" + u.hostname + ")" };
  await ensureRefererRule();
  const candidates = [];
  if (u.protocol === "http:") {
    const httpsU = new URL(u.href);
    httpsU.protocol = "https:";
    candidates.push(httpsU.href, u.href);
  } else {
    candidates.push(u.href);
  }
  let lastReason = "下载失败";
  for (const href of candidates) {
    try {
      const res = await fetch(href, {
        credentials: "omit",
        redirect: "follow",
        headers: { Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        lastReason = "HTTP " + res.status;
        continue;
      }
      if (Number(res.headers.get("content-length")) > 16 * 1024 ** 2) {
        lastReason = "图片过大";
        continue;
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (!bytes.length || bytes.length > 16 * 1024 ** 2) {
        lastReason = "图片为空或过大";
        continue;
      }
      const headerType = res.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase()
        .replace("image/jpg", "image/jpeg");
      const type = /^image\/(jpeg|png|gif|webp|avif)$/.test(headerType || "")
        ? headerType
        : detectImageMime(bytes);
      if (!type) {
        lastReason = "格式不支持(" + (headerType || "unknown") + ")";
        continue;
      }
      return { ok: true, data: bytesToBase64(bytes), type };
    } catch (e) {
      lastReason = e?.name === "TimeoutError" ? "请求超时" : "网络失败";
    }
  }
  return { ok: false, reason: lastReason };
}
async function image(raw) {
  const res = await imageDetail(raw, false);
  return res.ok ? { data: res.data, type: res.type } : undefined;
}
async function imageInTab(tabId, raw) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      args: [raw],
      func: async (url) => {
        function sniff(bytes) {
          if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
            return "image/jpeg";
          if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
            return "image/png";
          if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
            return "image/webp";
          if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38)
            return "image/gif";
          if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
            const b = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
            if (b === "avif" || b === "avis") return "image/avif";
          }
          return "";
        }
        function toB64(bytes) {
          let str = "";
          for (let i = 0; i < bytes.length; i += 32768)
            str += String.fromCharCode(...bytes.subarray(i, i + 32768));
          return btoa(str);
        }
        for (const cred of ["omit", "include"]) {
          try {
            const r = await fetch(url, {
              credentials: cred,
              signal: AbortSignal.timeout(6000),
            });
            if (!r.ok) continue;
            const bytes = new Uint8Array(await r.arrayBuffer());
            if (!bytes.length || bytes.length > 16 * 1024 ** 2) continue;
            const ct = r.headers.get("content-type")?.split(";")[0].trim().toLowerCase().replace("image/jpg", "image/jpeg");
            const type = /^image\/(jpeg|png|gif|webp|avif)$/.test(ct || "") ? ct : sniff(bytes);
            if (type) return { ok: true, data: toB64(bytes), type };
          } catch {}
        }
        try {
          const imgs = [...document.querySelectorAll("img")];
          const hit = imgs.find(
            (im) =>
              im.complete &&
              im.naturalWidth > 0 &&
              (im.currentSrc === url || im.src === url || im.currentSrc?.replace(/^http:/, "https:") === url),
          );
          if (hit) {
            const c = document.createElement("canvas");
            c.width = hit.naturalWidth;
            c.height = hit.naturalHeight;
            c.getContext("2d").drawImage(hit, 0, 0);
            const dataUrl = c.toDataURL("image/jpeg", 0.9);
            const [header, data] = dataUrl.split(",");
            if (data) return { ok: true, data, type: header.slice(5, -7) };
          }
        } catch {}
        return { ok: false, reason: "页面内读取受限" };
      },
    });
    return res?.result || { ok: false, reason: "页面内脚本无返回" };
  } catch {
    return { ok: false, reason: "页面内读取失败" };
  }
}
async function fetchCover(tabId, raw) {
  if (!raw) return { cover: "", status: "页面未找到封面节点" };
  const direct = await imageDetail(raw, true);
  if (direct.ok)
    return { cover: "data:" + direct.type + ";base64," + direct.data, status: "" };
  const inTab = await imageInTab(tabId, raw);
  if (inTab.ok)
    return { cover: "data:" + inTab.type + ";base64," + inTab.data, status: "" };
  return { cover: "", status: direct.reason || inTab.reason || "封面下载失败" };
}
async function run(msg) {
  if (msg.op === "open") {
    const v = await workspace();
    await chrome.tabs.update(v.desk, { active: true });
    return { ok: true };
  }
  const note = await current(msg.tab);
  const rows = note.creator
    ? note.rows
    : [
        {
          标题: note.title,
          作品链接: note.url,
          封面地址: note.photos?.[0]?.[0] || "",
          ...note.stats,
          约数: note.approx.join(","),
        },
      ];
  if (msg.op === "review") {
    const stripCover = (list) =>
      list.map(({ 封面地址: _ignore, ...rest }) => rest);
    if (
      note.url !== msg.url ||
      JSON.stringify(stripCover(rows)) !== JSON.stringify(stripCover(msg.rows))
    )
      throw Error("页面或数据已变化，请重新打开插件核对");
    const enriched = new Array(rows.length);
    let cursor = 0;
    async function workerLoop() {
      while (cursor < rows.length) {
        const i = cursor++;
        const { 封面地址, ...fields } = rows[i];
        const { cover, status } = await fetchCover(msg.tab, 封面地址);
        enriched[i] = { ...fields, 封面数据: cover, 封面状态: status };
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(4, rows.length) }, workerLoop),
    );
    return preview(msg, enriched);
  }
  if (msg.op === "init" && note.creator)
    return { ...(await workspace()), creator: true, rows, url: note.url };
  if (note.creator) throw Error("请在笔记页收藏图文");
  if (msg.op === "init")
    return {
      ...(await workspace()),
      rows,
      stats: note.stats,
      approx: note.approx,
      title: note.title || note.body.slice(0, 40) || "图片笔记",
      author: note.author,
      total: note.total,
      url: note.url,
    };
  if (msg.op !== "save" || note.url !== msg.url)
    throw Error("笔记已切换，请重新打开插件");
  const { photos, ...fields } = note;
  const id = crypto.randomUUID();
  await send(msg.desk, "begin", id);
  const start = Date.now();
  let n = 0;
  for (const sources of photos) {
    if (Date.now() - start > 130000) break;
    let done = false;
    for (const src of sources) {
      const file = await image(src).catch(() => null);
      if (file && (await send(msg.desk, "image", id, file)).ok) {
        done = true;
        break;
      }
    }
    if (!done && sources.length && Date.now() - start < 130000)
      await send(msg.desk, "retry", id, sources[0]);
    chrome.runtime
      .sendMessage({ tab: msg.tab, progress: ++n + "/" + photos.length })
      .catch(() => {});
  }
  return send(msg.desk, "save", id, {
    ...fields,
    brand: msg.brand,
    category: msg.category,
    tags: [fields.tags, msg.tags].filter(Boolean).join(","),
    why: msg.why,
  });
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  run(msg).then(reply, (e) => reply({ error: e.message }));
  return true;
});

async function preview(msg, rows) {
  const tab = await chrome.tabs.create({ url: lab + "#review", active: false });
  for (let i = 0; i < 80; i++) {
    const r = await send(tab.id, "review", msg.brand, rows).catch(() => null);
    if (r?.ok) {
      await chrome.tabs.update(tab.id, { active: true });
      return { ok: true };
    }
    if (r?.error) throw Error(r.error);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw Error("无法打开复盘预览，请刷新实验室并重试");
}
