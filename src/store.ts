import Dexie, { type Table } from "dexie";
import { z } from "zod";
import DOMPurify from "dompurify";
z.config({ jitless: true });
const s = z.string().default(""),
  list = z.array(z.string()).default([]);
export const schema = z.object({
  id: z.string().min(1),
  brand: z.string().min(1),
  kind: z.enum([
    "brand",
    "idea",
    "post",
    "snapshot",
    "revision",
    "rule",
    "legacy",
  ]),
  created: s,
  updated: s,
  deleted: s,
  batch: s,
  rev: z.number().default(0),
  title: s,
  body: s,
  tags: s,
  url: s,
  author: s,
  capture: s,
  category: s,
  images: list,
  refs: list,
  star: z.boolean().default(false),
  demo: z.boolean().default(false),
  why: s,
  point: s,
  experience: s,
  outline: s,
  excerpts: s,
  headlineType: s,
  audience: s,
  checks: list,
  status: z.enum(["draft", "ready", "published"]).default("draft"),
  planned: s,
  published: s,
  account: s,
  persona: s,
  field: s,
  tone: s,
  time: z.string().default("19:30"),
  favorites: list,
  style: s,
  parent: s,
  at: s,
  approx: list,
  stats: z.record(z.string(), z.number().nonnegative()).default({}),
  review: list,
  history: s,
  files: z.record(z.string(), z.string()).default({}),
});
export type Row = z.infer<typeof schema>;
export const uid = () => crypto.randomUUID() as string;
export function local(d = new Date()) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export const stamp = () => new Date().toISOString();
export function make(
  kind: Row["kind"],
  brand = "",
  props: Partial<Row> = {},
): Row {
  const id = uid();
  return schema.parse({
    id,
    kind,
    brand: brand || id,
    created: stamp(),
    updated: stamp(),
    ...props,
  });
}
export const states = { draft: "创作中", ready: "待发布", published: "已发布" };
export const metrics = [
  "曝光量",
  "阅读量",
  "播放量",
  "点赞",
  "收藏",
  "评论",
  "分享",
  "涨粉",
  "咨询",
  "转化",
];
export const day = (iso: string) =>
  iso ? local(new Date(iso)).replace("T", " ") : "";
export function clean(t: string) {
  return DOMPurify.sanitize(t, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "em",
      "b",
      "i",
      "u",
      "h1",
      "h2",
      "h3",
      "ul",
      "ol",
      "li",
      "blockquote",
      "s",
      "hr",
      "pre",
      "code",
    ],
    ALLOWED_ATTR: [],
  });
}
export function plain(t: string) {
  const el = document.createElement("div");
  el.innerHTML = clean(t).replace(/<br>|<\/(?:p|li|h[1-3])>/gi, "$&\n");
  return el.textContent?.trim() || "";
}
// Derive a display title without changing the stored headline or the body.
export function postTitle(row: Pick<Row, "title" | "body">) {
  const title = row.title.trim();
  if (title && title !== "未命名稿件") return title;
  if (!/<h[1-3]\b/i.test(row.body)) return title;
  const template = document.createElement("template");
  template.innerHTML = clean(row.body);
  const first = Array.from(template.content.children).find((el) =>
    el.textContent?.trim(),
  );
  return first?.matches("h1,h2,h3")
    ? first.textContent?.trim() || title
    : title;
}
export function urlFrom(t: string) {
  return (
    t
      .match(/https?:\/\/[^\s<>「」【】"'。，；！、）]+/i)?.[0]
      ?.replace(/[.);]+$/, "") || ""
  );
}
export function valid(t: string) {
  try {
    const u = new URL(t);
    return (
      /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      !u.port &&
      /(^|\.)(xiaohongshu\.com|xhslink\.com)$/i.test(u.hostname)
    );
  } catch {
    return false;
  }
}
export function xhsId(t: string) {
  if (!valid(t)) return "";
  const u = new URL(t);
  if (u.hostname === "creator.xiaohongshu.com") {
    const id =
      u.searchParams.get("noteId") ||
      u.searchParams.get("note_id") ||
      u.pathname.split("/").filter(Boolean).pop() ||
      "";
    if (/^[a-f0-9]{24}$/i.test(id)) return id;
  }
  return (
    u.pathname.match(
      /\/(?:explore|discovery\/item|search_result)\/([a-z0-9_-]+)/i,
    )?.[1] || ""
  );
}
export function key(t: string) {
  return (
    xhsId(t) ||
    (valid(t)
      ? new URL(t).hostname + new URL(t).pathname.replace(/\/$/, "")
      : "")
  );
}
export const db = new Dexie("media-desk-online") as Dexie & {
  docs: Table<Row, string>;
  assets: Table<{ id: string; data: Blob }, string>;
  settings: Table<{ id: string; value: string }, string>;
};
db.version(1).stores({
  docs: "id,kind,brand,parent",
  assets: "id",
  settings: "id",
});
export async function hash(data: Uint8Array) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data))),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function asset(data: Blob) {
  if (
    data.size > 24 * 1024 ** 2 ||
    !/^image\/(jpeg|png|gif|webp|avif)$/i.test(data.type)
  )
    throw Error("请选择 24 MB 以内的 JPG、PNG、GIF、WebP 或 AVIF 图片");
  const id =
    (await hash(new Uint8Array(await data.arrayBuffer()))) +
    "." +
    data.type.split("/")[1].replace("jpeg", "jpg");
  if (!(await db.assets.where("id").equals(id).count())) {
    const quota = await navigator.storage?.estimate?.().catch(() => undefined);
    if (quota?.quota && quota.quota - (quota.usage || 0) < data.size)
      throw Error("可用空间不足，请先备份并清理图片");
    await db.assets.put({ id, data });
  }
  return id;
}
export const getSetting = async (id: string) =>
  (await db.settings.get(id))?.value || "";
export const setSetting = (id: string, value: string) =>
  db.settings.put({ id, value });
export async function changed() {
  const now = stamp();
  await setSetting("modified", now);
  if (!(await getSetting("dirty"))) await setSetting("dirty", now);
}
export async function persist() {
  if (!(await getSetting("asked")) && navigator.storage?.persist) {
    await navigator.storage.persist();
    await setSetting("asked", "1");
  }
}
export function saveError(e: any) {
  return /quota/i.test(e?.name + e?.message)
    ? "空间不足，未能保存。请立即导出备份并释放空间。"
    : e?.message || "保存失败，请检查浏览器存储权限";
}
export async function put(row: Row, revision = false) {
  const v = await db.transaction(
    "rw",
    db.docs,
    db.settings,
    db.assets,
    async () => {
      const prev = await db.docs.get(row.id);
      if (prev?.deleted || row.deleted) throw Error("该记录已在回收站");
      for (const id of row.images)
        if (!(await db.assets.where("id").equals(id).count()))
          throw Error("图片尚未保存，请重新添加");
      if (
        row.refs.length &&
        (await db.docs.bulkGet(row.refs)).some(
          (v) => !v || v.brand !== row.brand,
        )
      )
        throw Error("关联资料已变化，请刷新后重试");
      if ((prev?.rev || 0) !== row.rev || (prev && prev.brand !== row.brand))
        throw Error("记录已在其他页面更改，请先导出当前内容再刷新");
      if (
        row.kind !== "brand" &&
        !(await db.docs
          .where("id")
          .equals(row.brand)
          .filter((b) => b.kind === "brand" && !b.deleted)
          .count())
      )
        throw Error("品牌不存在");
      if (row.url && !valid(row.url)) throw Error("请填写小红书网址");
      if (
        row.kind === "post" &&
        row.status === "published" &&
        row.url &&
        (await db.docs
          .where("brand")
          .equals(row.brand)
          .filter(
            (p) =>
              !p.deleted &&
              p.kind === "post" &&
              p.id !== row.id &&
              p.status === "published" &&
              key(row.url) === key(p.url),
          )
          .count())
      )
        throw Error("该作品已经发布");
      if (row.kind === "idea" && row.url) {
        if (!valid(row.url)) throw Error("请使用小红书分享链接");
        if (
          await db.docs
            .where("brand")
            .equals(row.brand)
            .filter(
              (r) =>
                !r.deleted &&
                r.kind === "idea" &&
                r.id !== row.id &&
                key(r.url) === key(row.url),
            )
            .count()
        )
          throw Error("这个品牌已经收藏过此链接");
      }
      if (row.kind === "post" && prev && revision) {
        await db.docs.add(
          make("revision", row.brand, {
            parent: row.id,
            title: prev.title,
            history: JSON.stringify(prev),
            images: prev.images,
          }),
        );
        const old = (
          await db.docs
            .where("parent")
            .equals(row.id)
            .filter((x) => x.kind === "revision")
            .sortBy("created")
        )
          .reverse()
          .slice(40);
        await db.docs.bulkDelete(old.map((x) => x.id));
      }
      const v = schema.parse({ ...row, rev: row.rev + 1, updated: stamp() });
      await db.docs.put(v);
      await changed();
      return v;
    },
  );
  void persist().catch(() => {});
  return v;
}
export const attachments = (r: Row) => [...r.images, ...Object.values(r.files)];
export async function gc() {
  const used = new Set((await db.docs.toArray()).flatMap(attachments));
  await db.assets.bulkDelete(
    (await db.assets.toCollection().primaryKeys()).filter(
      (id) => !used.has(id),
    ),
  );
}
async function purgeRows(rows: Row[]) {
  await db.transaction("rw", db.docs, db.assets, db.settings, async () => {
    const ids = new Set(rows.map((r) => r.id)),
      all = await db.docs.toArray();
    if (!all.some((r) => !r.deleted && r.kind === "brand" && !ids.has(r.id)))
      throw Error("至少保留一个品牌");
    for (const r of all) {
      if (ids.has(r.brand) || ids.has(r.id) || ids.has(r.parent))
        await db.docs.delete(r.id);
      else if (r.refs.some((k) => ids.has(k)))
        await db.docs.update(r.id, {
          refs: r.refs.filter((k) => !ids.has(k)),
          rev: r.rev + 1,
        });
    }

    await changed();
  });
}
export function download(data: Blob | string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    typeof data === "string"
      ? new Blob(["\ufeff", data], { type: "text/plain;charset=utf-8" })
      : data,
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function safe(t: string) {
  return t.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 55) || "未命名";
}
export const thought = (r: Row) =>
  [
    "收藏理由：" + r.why,
    "我的观点：" + r.point,
    "个人经历：" + r.experience,
  ].join("\n");
export const source = (r: Row) =>
  [
    r.title,
    r.author,
    r.url,
    day(r.created),
    r.category,
    r.tags,
    ...["点赞", "收藏"]
      .filter((k) => r.stats?.[k] != null)
      .map((k) => k + " " + (r.approx?.includes(k) ? "约" : "") + r.stats[k]),
  ].join("\n");

export async function remove(rows: Row[]) {
  await db.transaction("rw", db.docs, db.settings, async () => {
    const all = await db.docs.toArray(),
      when = stamp(),
      ids = new Set(rows.map((r) => r.id));
    if (!all.some((r) => r.kind === "brand" && !r.deleted && !ids.has(r.id)))
      throw Error("至少保留一个品牌");
    for (const r of all) {
      const batch = [r.brand, r.id, r.parent].find((id) => ids.has(id));
      if (batch && !r.deleted)
        await db.docs.update(r.id, { batch, deleted: when, rev: r.rev + 1 });
    }
    await changed();
  });
}
export async function recycle(id: string, erase = false, expired = false) {
  await db.transaction("rw", db.docs, db.assets, db.settings, async () => {
    const root = await db.docs.get(id);
    if (!root?.deleted || root.batch !== id) return;
    if (expired && Date.now() - Date.parse(root.deleted) < 30 * 86400000)
      return;
    if (erase) return purgeRows([root]);
    const rows = await db.docs.where("brand").equals(root.brand).toArray();
    if (root.kind !== "brand" && rows.find((r) => r.id === root.brand)?.deleted)
      throw Error("请先恢复品牌");
    if (root.parent && rows.find((r) => r.id === root.parent)?.deleted)
      throw Error("请先恢复关联稿件");
    for (const r of rows.filter((r) => r.batch === id)) {
      if (
        r.url &&
        (r.kind === "idea" ||
          (r.kind === "post" && r.status === "published")) &&
        rows.some(
          (a) =>
            !a.deleted &&
            a.kind === r.kind &&
            key(a.url) === key(r.url) &&
            (a.kind === "idea" || a.status === "published"),
        )
      )
        throw Error("已存在相同链接，请先处理重复记录");
      await db.docs.update(r.id, { batch: "", deleted: "", rev: r.rev + 1 });
    }
    await changed();
  });
}
export async function expireTrash() {
  for (const row of await db.docs
    .where("kind")
    .noneOf(["revision", "legacy"])
    .filter(
      (r) =>
        !!r.deleted &&
        r.batch === r.id &&
        Date.now() - Date.parse(r.deleted) >= 30 * 86400000,
    )
    .toArray())
    await recycle(row.id, true, true);
}
export async function organize(
  items: Row[],
  category?: string,
  destination?: string,
) {
  await db.transaction("rw", db.docs, db.settings, async () => {
    const ids = new Set(items.map((r) => r.id)),
      brand = items[0].brand;
    if (destination) {
      const b = await db.docs.get(destination);
      if (!b || b.deleted || b.kind !== "brand" || destination === brand)
        throw Error("请选择其他品牌");
      const existing = new Set(
        (
          await db.docs
            .where("brand")
            .equals(destination)
            .filter((r) => !r.deleted && r.kind === "idea" && !!r.url)
            .toArray()
        ).map((r) => key(r.url)),
      );
      if (items.some((r) => r.url && existing.has(key(r.url))))
        throw Error("目标品牌已有相同链接，本次未移动");
      for (const r of await db.docs
        .where("brand")
        .equals(brand)
        .filter((r) => r.refs.some((id) => ids.has(id)))
        .toArray())
        await db.docs.update(r.id, {
          refs: r.refs.filter((id) => !ids.has(id)),
          rev: r.rev + 1,
        });
    }
    for (const item of items) {
      const r = await db.docs.get(item.id);
      if (
        !r ||
        r.deleted ||
        r.rev !== item.rev ||
        r.kind !== "idea" ||
        r.brand !== brand
      )
        throw Error("灵感有变动，请重新选择");
      await db.docs.update(r.id, {
        brand: destination || brand,
        category: category ?? r.category,
        rev: r.rev + 1,
        updated: stamp(),
      });
    }
    await changed();
  });
}
