import { postTitle } from "./store";
import {
  db,
  Row,
  make,
  schema,
  attachments,
  stamp,
  download,
  source,
  thought,
  safe,
  hash,
  changed,
  uid,
  setSetting,
  getSetting,
  plain,
  valid,
} from "./store";
import { strToU8 as enc, strFromU8 as dec } from "fflate";
type Files = Record<string, Uint8Array>;
function job<T>(data: Files | Uint8Array) {
  return new Promise<T>((ok, no) => {
    const w = new Worker(new URL("./zip.worker.ts", import.meta.url), {
      type: "module",
    });
    w.onmessage = (e) => {
      w.terminate();
      e.data.error ? no(Error(e.data.error)) : ok(e.data.out);
    };
    w.onerror = () => {
      w.terminate();
      no(Error("无法处理压缩包，请检查文件或内存"));
    };
    w.postMessage(data);
  });
}
export async function zip(files: Files, name: string) {
  const bytes = await job<Uint8Array>(files);
  download(
    new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
    name + ".zip",
  );
}
async function bytes(id: string) {
  const f = await db.assets.get(id);
  if (!f) throw Error("本地附件缺失，导出已停止。请重新添加图片或从备份恢复");
  return new Uint8Array(await f.data.arrayBuffer());
}
export async function bundle(rows: Row[], picsOnly = false) {
  const files: Files = {};
  for (const [i, r] of rows.entries()) {
    const dir = rows.length === 1 ? "" : i + 1 + "-" + safe(r.title) + "/";
    if (!picsOnly) {
      if (r.kind === "post")
        files[dir + "文稿.txt"] = enc(
          [r.title, plain(r.body), r.tags].join("\n\n"),
        );
      else if (r.kind === "legacy")
        files[dir + (r.category === "skill" ? "SKILL.md" : "记录.json")] = enc(
          r.body,
        );
      else {
        files[dir + "原文.txt"] = enc(r.title + "\n\n" + r.body);
        files[dir + "来源信息.txt"] = enc(source(r));
        files[dir + "我的思考.txt"] = enc(thought(r));
      }
    }
    for (const [j, id] of r.images.entries())
      files[
        dir +
          "图片/" +
          String(j + 1).padStart(2, "0") +
          "." +
          id.split(".").pop()
      ] = await bytes(id);
    for (const [k, id] of Object.entries(r.files))
      files[dir + k] = await bytes(id);
  }
  if (!Object.keys(files).length) throw Error("尚未保存图片");
  await zip(
    files,
    rows.length > 1
      ? "灵感合集"
      : safe(rows[0].kind === "post" ? postTitle(rows[0]) : rows[0].title),
  );
}
export async function backup(brand = "") {
  const { rows, version, assets } = await db.transaction(
    "r",
    db.docs,
    db.assets,
    db.settings,
    async () => {
      const rows = brand
        ? await db.docs.where("brand").equals(brand).toArray()
        : await db.docs.toArray();
      const assets = await db.assets.bulkGet([
        ...new Set(rows.flatMap(attachments)),
      ]);
      return { rows, assets, version: await getSetting("modified") };
    },
  );
  if (!rows.some((r) => r.kind === "brand" && !r.deleted))
    throw Error("品牌已不存在，请刷新后重试");
  const f: Files = {};
  f["data.json"] = enc(
    JSON.stringify(
      rows.filter((r) => !["revision", "legacy"].includes(r.kind)),
    ),
  );
  f["history/records.json"] = enc(
    JSON.stringify(rows.filter((r) => r.kind === "revision")),
  );
  f["styles/archive.json"] = enc(
    JSON.stringify(rows.filter((r) => r.kind === "legacy")),
  );
  const base =
    "小红书灵感实验室-" +
    (brand ? safe(rows.find((r) => r.kind === "brand")!.title) : "Backup") +
    "-" +
    stamp().slice(0, 10);
  const group = uid(),
    limit = 96 * 1024 ** 2;
  const groups: { id: string; data: Blob }[][] = [[]];
  let size = Object.values(f).reduce((n, v) => n + v.length, 0);
  if (size > 480 * 1024 ** 2) throw Error("记录过大，请按品牌导出");
  for (const a of assets) {
    if (!a) throw Error("附件缺失");
    if (size + a.data.size > limit || groups.at(-1)!.length >= 10000) {
      groups.push([]);
      size = 0;
    }
    groups.at(-1)!.push(a);
    size += a.data.size;
  }
  for (const [index, parts] of groups.entries()) {
    if (
      groups.length > 1 &&
      !confirm(
        "共 " +
          groups.length +
          " 卷，请保存全部文件。下载第 " +
          (index + 1) +
          " 卷？",
      )
    )
      return;
    const part: Files = index ? {} : f;
    for (const a of parts)
      part["assets/" + a.id] = new Uint8Array(await a.data.arrayBuffer());
    const checks: Record<string, string> = {};
    for (const p of Object.keys(part)) checks[p] = await hash(part[p]);
    part["manifest.json"] = enc(
      JSON.stringify({
        format: "media-desk-online",
        version: groups.length > 1 ? 2 : 1,
        created: stamp(),
        group,
        index,
        total: groups.length,
        checks,
      }),
    );
    await zip(
      part,
      base +
        (groups.length > 1
          ? "-" + group.slice(0, 6) + "-" + (index + 1) + "of" + groups.length
          : ""),
    );
    for (const k of Object.keys(part)) delete part[k];
  }
  if (
    !brand &&
    confirm(
      "请检查下载目录。已完整保存 " +
        groups.length +
        " 个备份文件？取消将保留备份提醒。",
    )
  )
    await db.transaction("rw", db.settings, async () => {
      await setSetting("backup", stamp());
      if (version === (await getSetting("modified")))
        await setSetting("dirty", "");
    });
}
const invalid = () => {
  throw Error("备份格式不兼容，或数据与附件不完整");
};
async function desktop(f: Files) {
  const data = JSON.parse(dec(f["desk.json"]));
  if (data.format !== 1 || !Array.isArray(data.rows)) invalid();
  const brands = data.rows.filter((x: any) => x.kind === "brand");
  const out: Row[] = [];
  const asset = async (text: string, name: string) => {
    const b = enc(text),
      id = (await hash(b)) + "." + name;
    f["assets/" + id] = b;
    return id;
  };
  const convert = (r: any) =>
    make(
      r.kind === "skill" ? "legacy" : r.kind,
      r.kind === "brand"
        ? r.id
        : r.brand ||
            brands.find((b: any) => b.id === "initial")?.id ||
            brands[0].id,
      {
        id: r.id,
        title: r.name || r.title,
        body: r.body,
        tags: r.tags,
        refs: r.refs,
        created: r.created ? new Date(r.created).toISOString() : stamp(),
        updated: r.updated ? new Date(r.updated).toISOString() : stamp(),
        url: valid(r.url) ? r.url : "",
        category: r.kind === "skill" ? "skill" : r.category,
        files: r.files,
        author: r.author,
        images: r.images,
        star: r.star,
        why: r.note,
        point: r.direction,
        outline: r.outline,
        persona: r.persona,
        field: r.field,
        tone: r.tone,
        time: r.times?.小红书,
        audience: r.audience,
        planned: r.planned,
        published: r.published,
        status:
          r.status === "待发布"
            ? "ready"
            : r.status === "已发布"
              ? "published"
              : "draft",
      },
    );
  for (const r of data.rows) {
    const v = convert(r);
    if (
      (r.platform &&
        r.platform !== "小红书" &&
        ["idea", "post", "rule"].includes(r.kind)) ||
      (r.kind === "rule" && r.active === false)
    ) {
      out.push(
        make("legacy", v.brand, {
          id: r.id,
          title: v.title || "旧版记录",
          category: "legacy",
          body: JSON.stringify(r),
          images: r.images,
          files: { ...r.resources, ...r.customFonts },
        }),
      );
      continue;
    }
    if (r.kind === "idea" && !r.brand) {
      const owners = new Set(
        data.rows
          .filter((p: any) => p.kind === "post" && p.refs?.includes(r.id))
          .map((p: any) => p.brand),
      );
      if (owners.size === 1) v.brand = String([...owners][0]);
    }
    out.push(v);
    if (r.kind === "post" && Object.keys(r.stats || {}).length)
      out.push(
        make("snapshot", v.brand, { parent: r.id, at: "", stats: r.stats }),
      );
    if (r.kind === "post" || r.kind === "skill") {
      const files: Record<string, string> = { ...r.resources };
      for (const [k, val] of Object.entries(r.customFonts || {}))
        files["fonts/" + k + "." + String(val).split(".").pop()] = String(val);
      for (const [i, html] of (r.pages || []).entries())
        files[i + 1 + ".html"] = await asset(html, "html");
      if (r.kind === "skill") {
        Object.assign(v.files, files);
        for (const k of ["cover", "inner"])
          if (r[k]) v.files[k + "." + r[k].split(".").pop()] = r[k];
      } else if (Object.keys(files).length || r.notes?.length)
        out.push(
          make("legacy", v.brand, {
            title: v.title,
            files,
            body: JSON.stringify(r),
          }),
        );
    }
  }
  for (const h of data.history || []) {
    const p = out.find((v) => v.id === h.id);
    if (!p) continue;
    if (h.kind === "post" && p.kind === "post")
      out.push(
        make("revision", p.brand, {
          parent: p.id,
          created: new Date(h.updated || Date.now()).toISOString(),
          history: JSON.stringify(convert(h)),
          images: h.images,
        }),
      );
    if (h.pages?.length || h.kind === "skill")
      out.push(
        make("legacy", p.brand, {
          title: "历史版本 " + (h.title || h.name) + " " + h.rev,
          body: JSON.stringify(h),
          files: { ...h.files, ...h.resources, ...h.customFonts },
        }),
      );
  }
  for (const r of out)
    r.refs = r.refs.filter((id) =>
      out.some((x) => x.id === id && x.brand === r.brand),
    );
  return out;
}
export async function parseBackup(input: File | File[]) {
  const files = Array.isArray(input) ? input : [input];
  const f: Files = {},
    chunks = new Map<string, Blob>(),
    seen = new Set<number>();
  let group = "";
  for (const file of files) {
    if (file.size > 536870912) throw Error("单卷超过 512 MB");
    const part = await job<Files>(new Uint8Array(await file.arrayBuffer()));
    if (!part["manifest.json"] && part["desk.json"] && files.length === 1) {
      Object.assign(f, part);
      break;
    }
    if (!part["manifest.json"]) invalid();
    const m = JSON.parse(dec(part["manifest.json"]));
    if (m.format !== "media-desk-online" || ![1, 2].includes(m.version))
      invalid();
    if (m.version === 2) {
      if (
        !m.group ||
        (group && group !== m.group) ||
        m.total !== files.length ||
        !Number.isInteger(m.index) ||
        m.index < 0 ||
        m.index >= files.length ||
        seen.has(m.index)
      )
        throw Error("请选择同一次备份的全部分卷，不可重复或混用");
      group = m.group;
      seen.add(m.index);
    } else if (files.length !== 1) invalid();
    for (const name of Object.keys(part)) {
      if (name === "manifest.json") continue;
      if (
        name in f ||
        chunks.has(name) ||
        m.checks[name] !== (await hash(part[name]))
      )
        invalid();
      if (name.startsWith("assets/")) {
        if (
          !name.startsWith("assets/sample/") &&
          name.slice(7).split(".")[0] !== m.checks[name]
        )
          invalid();
        chunks.set(name, new Blob([new Uint8Array(part[name])]));
      } else f[name] = part[name];
    }
    if (Object.keys(m.checks).some((n) => !part[n])) invalid();
  }
  const rows: Row[] = f["desk.json"]
    ? await desktop(f)
    : ["data.json", "history/records.json", "styles/archive.json"]
        .flatMap((k) => JSON.parse(dec(f[k])))
        .map((x) => schema.parse(x));
  const ids = new Map(rows.map((x) => [x.id, x]));
  if (
    !rows.some((x) => x.kind === "brand" && !x.deleted) ||
    ids.size !== rows.length
  )
    invalid();
  const assets: { id: string; data: Blob }[] = [];
  for (const r of rows) {
    if (
      (!!r.deleted &&
        (!r.batch ||
          ids.get(r.batch)?.brand !== r.brand ||
          !ids.get(r.batch)?.deleted)) ||
      (!r.deleted && !!r.batch) ||
      [r.deleted, r.created, r.updated, r.planned, r.published, r.at].some(
        (t) => !!t && !Number.isFinite(Date.parse(t)),
      ) ||
      (r.kind === "post" && r.planned && r.status !== "ready") ||
      ids.get(r.brand)?.kind !== "brand" ||
      (r.kind === "brand" && r.brand !== r.id) ||
      (r.url && !valid(r.url)) ||
      r.refs.some((k) => ids.get(k)?.brand !== r.brand)
    )
      invalid();
    if (
      ["snapshot", "revision"].includes(r.kind) &&
      (ids.get(r.parent)?.kind !== "post" ||
        ids.get(r.parent)?.brand !== r.brand)
    )
      invalid();
    if (r.kind === "revision") {
      const h = schema.parse(JSON.parse(r.history));
      if (h.kind !== "post" || h.images.some((id) => !r.images.includes(id)))
        invalid();
    }
    if (Object.keys(r.files).some((n) => /\.\.|^\/|:|\\|\0|__proto__/.test(n)))
      invalid();
  }
  for (const id of new Set(rows.flatMap(attachments))) {
    const chunk = chunks.get("assets/" + id);
    let b = chunk
      ? new Uint8Array(await chunk.arrayBuffer())
      : f["assets/" + id];
    if (/^sample\/[\w-]+\.jpg$/.test(id)) {
      if (!b) {
        const res = await fetch("./" + id);
        if (!res.ok) invalid();
        b = new Uint8Array(await res.arrayBuffer());
      }
    } else if (
      !b ||
      !/^([a-f0-9]{64})\.[a-z0-9]+$/.test(id) ||
      (await hash(b)) !== id.split(".")[0]
    )
      invalid();
    const ext = id.split(".").pop()!;
    assets.push({
      id,
      data: new Blob([chunk || new Uint8Array(b)], {
        type: /^(png|jpe?g|gif|webp|avif)$/.test(ext)
          ? "image/" + ext.replace(/^jpg$/, "jpeg")
          : "application/octet-stream",
      }),
    });
  }
  const space = await navigator.storage?.estimate();
  if (
    space?.quota &&
    assets.reduce((n, a) => n + a.data.size, JSON.stringify(rows).length * 2) >
      space.quota - (space.usage || 0)
  )
    throw Error("本机可用空间不足，请先释放空间");
  return { rows, assets };
}
export async function restore(
  data: Awaited<ReturnType<typeof parseBackup>>,
  replace: boolean,
) {
  const map = new Map(data.rows.map((r) => [r.id, replace ? r.id : uid()]));
  const rows = data.rows.map((r) => ({
    ...r,
    id: map.get(r.id)!,
    brand: map.get(r.brand)!,
    title: !replace && r.kind === "brand" ? r.title + "（导入）" : r.title,
    batch: map.get(r.batch) || "",
    parent: map.get(r.parent) || "",
    history:
      r.kind === "revision"
        ? JSON.stringify({
            ...JSON.parse(r.history),
            id: map.get(r.parent),
            brand: map.get(r.brand),
            refs: schema
              .parse(JSON.parse(r.history))
              .refs.filter((k) => map.has(k))
              .map((k) => map.get(k)),
          })
        : r.history,
    refs: r.refs.map((id) => map.get(id)!),
  }));
  await db.transaction("rw", db.docs, db.settings, db.assets, async () => {
    await setSetting("welcome", "");
    if (replace) {
      await db.docs.clear();
      await db.assets.clear();
      await db.settings.clear();
    }
    await db.assets.bulkPut(data.assets);
    await db.docs.bulkAdd(rows);
    await changed();
  });
  return rows.find((r) => r.kind === "brand" && !r.deleted)!.id;
}
