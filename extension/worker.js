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
async function image(raw) {
  const u = new URL(raw);
  if (
    !allowedImageHost(u.hostname) ||
    !/^https?:$/.test(u.protocol) ||
    u.port ||
    u.username ||
    u.password
  )
    return;
  u.protocol = "https:";
  const res = await fetch(u, {
    credentials: "omit",
    redirect: "follow",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(9000),
  });
  if (res.url) {
    const finalUrl = new URL(res.url);
    if (finalUrl.protocol !== "https:" || !allowedImageHost(finalUrl.hostname))
      return;
  }
  const type = res.headers
    .get("content-type")
    ?.split(";")[0]
    .toLowerCase()
    .replace("image/jpg", "image/jpeg");
  if (
    !res.ok ||
    !/^image\/(jpeg|png|gif|webp|avif)$/.test(type) ||
    Number(res.headers.get("content-length")) > 16 * 1024 ** 2
  )
    return;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 16 * 1024 ** 2) return;
  let str = "";
  for (let i = 0; i < bytes.length; i += 32768)
    str += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { data: btoa(str), type };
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
    if (
      note.url !== msg.url ||
      JSON.stringify(rows) !== JSON.stringify(msg.rows)
    )
      throw Error("页面或数据已变化，请重新打开插件核对");
    const enriched = [];
    for (const row of rows) {
      const { 封面地址, ...fields } = row;
      let cover = "";
      if (封面地址) {
        try {
          const file = await image(封面地址);
          if (file) cover = "data:" + file.type + ";base64," + file.data;
        } catch {}
      }
      enriched.push({ ...fields, 封面数据: cover });
    }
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
