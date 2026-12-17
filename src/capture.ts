import { counts } from "../extension/counts.js";
import { asset, db, key, put, valid, xhsId, Row } from "./store";
import { readCopiedNote, type NoteClip } from "./note-clip";
export const localReader = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const help = "打开原文，等图片加载后全选复制，再回到灵感详情粘贴。";
export function share(t: string) {
  const m = t.match(/【(.+?)\s+-\s+(.+?)\s*\|\s*小红书/);
  return m ? { title: m[1], author: m[2], body: "" } : null;
}
async function fetchContent(
  raw: string,
  mode: "page" | "image" | "browser",
  signal?: AbortSignal,
) {
  const url = new URL(raw, "https://www.xiaohongshu.com/");
  if (
    !/^https?:$/.test(url.protocol) ||
    url.port ||
    url.username ||
    url.password ||
    (mode === "image"
      ? !/^[\w-]+\.xhscdn\.com$/i.test(url.hostname)
      : !valid(url.href))
  )
    throw Error("请填写小红书笔记链接");
  url.protocol = "https:";
  const opt = {
    credentials: "omit" as const,
    referrerPolicy: "no-referrer" as const,
    signal: signal
      ? AbortSignal.any([
          signal,
          AbortSignal.timeout(mode === "browser" ? 200000 : 15000),
        ])
      : AbortSignal.timeout(15000),
  };
  if (localReader) {
    const r = await fetch("./__desk_read", {
      ...opt,
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Desk-Read": "1" },
      body: JSON.stringify({ url: url.href, mode }),
    });
    if (!r.ok)
      throw Error(
        (await r.json().catch(() => null))?.error || "本机读取服务不可用",
      );
    return r;
  }
  return fetch(url.href, opt);
}
function parse(html: string, id: string) {
  if (!html || html.length > 8000000) throw Error("没有可读笔记");
  const t = document.createElement("template");
  t.innerHTML = html;
  const doc = t.content;
  const meta = (name: string) =>
    [
      ...doc.querySelectorAll<HTMLMetaElement>(
        'meta[property="' + name + '"],meta[name="' + name + '"]',
      ),
    ]
      .map((x) => x.content.trim())
      .filter(Boolean);
  const titleTag = doc.querySelector("title")?.textContent || "";
  if (/登录|验证|安全检查|页面不存在|访问受限|无法浏览/.test(titleTag))
    throw Error("小红书要求登录验证或笔记不可见");
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  let n;
  for (const script of doc.querySelectorAll("script")) {
    const raw = script.textContent?.match(
      /^\s*(?:window\.)?__INITIAL_STATE__\s*=\s*(\{[\s\S]*\})\s*;?\s*$/,
    )?.[1];
    if (!raw || !id) continue;
    try {
      const state = JSON.parse(
        raw.replace(/"(?:\\.|[^"\\])*"|\bundefined\b/g, (x) =>
          x === "undefined" ? "null" : x,
        ),
      );
      const note = state?.note?.noteDetailMap?.[id]?.note;
      if (note && (!note.noteId || note.noteId === id)) {
        n = note;
        break;
      }
    } catch {}
  }
  const clip = readCopiedNote({ getData: () => html });
  const title = (
    text(n?.title) ||
    clip?.title ||
    meta("og:title")[0] ||
    titleTag
  )
    .replace(/\s*[-|]\s*小红书.*$/, "")
    .trim();
  if (!n && !clip && (!title || /^小红书|你的生活兴趣社区/.test(title)))
    throw Error("未读到笔记，可能需要登录");
  const images = Array.isArray(n?.imageList)
    ? n.imageList
        .map((v: any) =>
          text(
            v?.urlDefault ||
              v?.infoList?.find?.((k: any) => k.imageScene === "WB_DFT")?.url ||
              v?.url ||
              v?.urlPre,
          ),
        )
        .filter(Boolean)
    : [];
  return {
    title,
    body: text(n?.desc) || clip?.body || meta("og:description")[0] || "",
    author: text(n?.user?.nickname) || clip?.author || meta("author")[0] || "",
    tags: Array.isArray(n?.tagList)
      ? n.tagList.map((v: any) => text(v?.name)).filter(Boolean)
      : clip?.tags || [],
    images: images.length
      ? images
      : clip?.images.length
        ? clip.images
        : meta("og:image"),
    ...(() => {
      const data = counts({
        点赞: n?.interactInfo?.likedCount,
        收藏: n?.interactInfo?.collectedCount,
      });
      return {
        stats: { ...clip?.stats, ...data.stats },
        approx: [
          ...(clip?.approx || []).filter((k) => !(k in data.stats)),
          ...data.approx,
        ],
      };
    })(),
    url: "",
  } as NoteClip;
}
export async function collect(
  r: Row,
  mode: "page" | "browser" | "paste",
  clip?: NoteClip,
  signal?: AbortSignal,
): Promise<Row> {
  try {
    let inline: Record<string, { type: string; data: string }> = {};
    if (!clip) {
      const res = await fetchContent(
        r.url,
        mode === "browser" ? "browser" : "page",
        signal,
      );
      if (!res.ok) throw Error("小红书未返回可读内容");
      const {
        html,
        id,
        inline: loaded,
      } = localReader
        ? await res.json()
        : { html: await res.text(), id: xhsId(res.url) };
      if (xhsId(r.url) && id && id !== xhsId(r.url))
        throw Error("链接跳转到另一篇笔记");
      if (mode === "browser" && loaded) inline = loaded;
      clip = parse(html, id || xhsId(r.url));
    }
    if (clip.url && xhsId(r.url) && xhsId(clip.url) !== xhsId(r.url))
      throw Error("粘贴的笔记与原链接不一致");
    const links = [...new Set(clip.images)].slice(0, 30),
      saved: string[] = [];
    let index = 0;
    async function next() {
      while (index < links.length && !signal?.aborted) {
        const i = index++;
        try {
          const file = inline[links[i]];
          const response = file
            ? new Response(
                Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0)),
                { headers: { "Content-Type": file.type } },
              )
            : await fetchContent(links[i], "image", signal);
          if (!response.ok) continue;
          const blob = await response.blob();
          if (blob.size > 16 * 1024 ** 2) continue;
          const bitmap = await createImageBitmap(blob);
          bitmap.close();
          saved[i] = await asset(blob);
        } catch (e: any) {
          if (/quota/i.test(e.name + e.message)) throw e;
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, links.length) }, next));
    const failed = new Set(clip.images).size - saved.filter(Boolean).length,
      old = share(r.body);
    const images = [...new Set([...r.images, ...saved.filter(Boolean)])];
    const body = (old ? "" : r.body) || clip.body;
    const missing = [
      !body ? "缺正文" : "",
      failed ? failed + " 张图片未保存" : !images.length ? "未读到图片" : "",
    ].filter(Boolean);
    return {
      ...r,
      url: r.url || clip.url,
      title:
        !r.title ||
        r.title === "待补充标题" ||
        r.title === r.url ||
        share(r.title) ||
        (old && r.title === old.title)
          ? clip.title || r.title
          : r.title,
      body,
      stats: { ...r.stats, ...clip.stats },
      approx: [
        ...(r.approx || []).filter((k) => !(k in (clip?.stats || {}))),
        ...(clip.approx || []),
      ],
      author: r.author || clip.author,
      tags: r.tags || clip.tags.join(" "),
      images,
      capture: missing.length
        ? missing.join("，") + "。可打开原文复制图片，回到这里粘贴。"
        : "已读取正文和 " + images.length + " 张图片",
    };
  } catch (e: any) {
    return {
      ...r,
      capture:
        (e.message === "Failed to fetch"
          ? "浏览器无法直接读取该链接"
          : e.message) +
        "。" +
        help,
    };
  }
}
export const pending = "正在读取公开图文…";
export async function enrich(base: Row) {
  const result = await collect(base, "page");
  const current = await db.docs.get(base.id);
  if (
    !current ||
    current.brand !== base.brand ||
    current.url !== base.url ||
    current.capture !== pending
  )
    return;
  if (current.rev === base.rev) await put(result);
  else
    await put({ ...current, capture: "编辑期间已停止自动填充，可重新读取。" });
}
