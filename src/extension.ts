import { localReader } from "./capture";
import {
  db,
  asset,
  getSetting,
  hash,
  key,
  make,
  put,
  saveError,
  xhsId,
} from "./store";
import { z } from "zod";
const note = z.object({
  url: z
    .string()
    .max(8192)
    .refine(
      (v) => !!xhsId(v) && new URL(v).origin === "https://www.xiaohongshu.com",
    ),
  title: z.string().max(500),
  body: z.string().max(50000),
  author: z.string().max(250),
  tags: z.string().max(5000),
  category: z.string().max(80).default(""),
  why: z.string().max(2000).default(""),
  brand: z.string().min(1),
  stats: z.record(z.string(), z.number().int().nonnegative()).default({}),
  approx: z.array(z.string()).default([]),
  total: z.number().int().min(0).max(1000),
});
type FileRow = { id: string; data: Blob };
const batches = new Map<
  string,
  { files: FileRow[]; size: number; expires: number }
>();
// Only the lab tab handles records. No external messages, cross-origin listeners or cookies.
async function request(op: string, id: string, payload: unknown) {
  try {
    if (op === "review" && location.hash === "#review") {
      const rows = z
        .array(z.record(z.string(), z.union([z.string(), z.number()])))
        .min(1)
        .max(200)
        .parse(payload);
      for (const row of rows) {
        const data = row.封面数据;
        delete row.封面数据;
        delete row.封面地址;
        if (
          typeof data === "string" &&
          data.length < 23000000 &&
          /^data:image\/(jpeg|png|gif|webp|avif);base64,/.test(data)
        ) {
          try {
            const [header, body] = data.split(",");
            const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
            row.封面资源 = await asset(
              new Blob([bytes], { type: header.slice(5, -7) }),
            );
          } catch {
            /* Continue importing metrics without a cover. */
          }
        }
      }
      const event = new CustomEvent("lab-review", {
        detail: { brand: id, rows },
        cancelable: true,
      });
      return { ok: !window.dispatchEvent(event) };
    }
    if (op === "brands") {
      const rows = await db.docs
        .where("kind")
        .equals("brand")
        .filter((r) => !r.deleted)
        .toArray();
      return {
        brands: rows.map(({ id, title, account }) => ({ id, title, account })),
        current: await getSetting("current"),
      };
    }
    if (op === "begin") {
      const expires = Date.now() + 180000;
      batches.set(id, { files: [], size: 0, expires });
      window.setTimeout(() => batches.delete(id), 180000);
      return { ok: true };
    }
    const batch = batches.get(id);
    if (!batch || batch.expires < Date.now()) throw Error("收藏超时，请重试");
    if (op === "image" || op === "retry") {
      let type: string, bytes: Uint8Array<ArrayBuffer>;
      if (op === "retry") {
        if (!localReader) return { ok: false };
        const url = new URL(z.string().max(8192).parse(payload));
        if (
          !/^[\w-]+\.xhscdn\.com$/.test(url.hostname) ||
          url.protocol !== "https:"
        )
          return { ok: false };
        const res = await fetch("./__desk_read", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Desk-Read": "1" },
          credentials: "omit",
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({ mode: "image", url: url.href }),
        }).catch(() => null);
        if (!res?.ok) return { ok: false };
        type = res.headers.get("content-type") || "";
        if (!/^image\/(jpeg|png|gif|webp|avif)$/.test(type))
          return { ok: false };
        bytes = new Uint8Array(await res.arrayBuffer());
      } else {
        const file = z
          .object({
            type: z.enum([
              "image/webp",
              "image/png",
              "image/jpeg",
              "image/avif",
              "image/gif",
            ]),
            data: z.string().max(23000000),
          })
          .parse(payload);
        type = file.type;
        bytes = Uint8Array.from(atob(file.data), (x) => x.charCodeAt(0));
      }
      if (
        bytes.length > 16 * 1024 ** 2 ||
        batch.size + bytes.length > 80 * 1024 ** 2 ||
        batch.files.length >= 30
      )
        return { ok: false };
      const blob = new Blob([bytes], { type });
      const pic = await createImageBitmap(blob).catch(() => null);
      if (!pic) return { ok: false };
      const valid = pic.width > 8 && pic.height > 8;
      pic.close();
      if (!valid) return { ok: false };
      batch.files.push({
        id:
          (await hash(bytes)) + "." + type.split("/")[1].replace("jpeg", "jpg"),
        data: blob,
      });
      batch.size += bytes.length;
      return { ok: true };
    }
    batches.delete(id);
    if (op !== "save") return { ok: false };
    const v = note.parse(payload);
    if (!v.title && !v.body && !batch.files.length)
      throw Error("没有可保存的图文，请等待笔记加载");
    return await db.transaction(
      "rw",
      db.docs,
      db.settings,
      db.assets,
      async () => {
        const old = await db.docs
          .where("brand")
          .equals(v.brand)
          .filter(
            (r) => !r.deleted && r.kind === "idea" && key(r.url) === key(v.url),
          )
          .first();
        const r = old || make("idea", v.brand);
        const files = batch.files;
        const images = [...new Set([...r.images, ...files.map((f) => f.id)])];
        const missed = Math.max(0, v.total - files.length);
        const added = images.length - r.images.length;
        const body = r.body || v.body;
        const title =
          (!r.title || r.title === "待补充标题" ? v.title : r.title) ||
          body.slice(0, 40) ||
          "图片灵感";
        const capture =
          [
            !body ? "缺正文" : "",
            missed
              ? missed + " 张图片未保存，请在原文翻阅后重新收藏"
              : !images.length
                ? "未读到图片"
                : "",
          ]
            .filter(Boolean)
            .join("，") || "已收藏 " + images.length + " 张图片";
        await db.assets.bulkPut(files);
        await put({
          ...r,
          stats: { ...r.stats, ...v.stats },
          approx: [
            ...(r.approx || []).filter((k) => !(k in v.stats)),
            ...v.approx,
          ],
          title,
          body,
          url: v.url,
          author: r.author || v.author,
          tags: [
            ...new Set(
              [r.tags, v.tags]
                .join(",")
                .split(/[,，]/)
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ].join(","),
          category: v.category || r.category,
          why: [...new Set([r.why, v.why].filter(Boolean))].join("\n"),
          images,
          capture,
        });
        return {
          ok: true,
          duplicate: !!old,
          added,
          count: images.length,
          missed,
        };
      },
    );
  } catch (e) {
    return { error: saveError(e) };
  }
}
Object.assign(window, { xhsLabV1: request });
