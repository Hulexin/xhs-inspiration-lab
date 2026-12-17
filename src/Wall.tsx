import { ParticleField } from "./ParticleField";
import { postTitle } from "./store";
import { collect, enrich, localReader, pending, share, help } from "./capture";
import { useState, useEffect, useRef } from "react";
import {
  LayoutGrid,
  List,
  Bookmark,
  ImagePlus,
  Link2,
  ArrowUp,
  Check,
  SquareCheck,
  Download,
  PenLine,
  Trash2,
  Layers,
  SlidersHorizontal,
  Plus,
  ChevronDown,
} from "lucide-react";
import {
  Row,
  make,
  asset,
  put,
  day,
  key,
  urlFrom,
  valid,
  thought,
  source,
  download,
  safe,
  remove,
  saveError,
  organize,
} from "./store";
import { Dialog, Input, Images, Pic, useDesk } from "./ui";
import { bundle } from "./archive";
import { readCopiedNote } from "./note-clip";
const parts = (s: string) => s.split(/[，,\s#]+/).filter(Boolean);
function unpack(text: string) {
  const url = urlFrom(text),
    rest = text.replace(url, "").trim(),
    body =
      url &&
      !share(rest) &&
      /打开小红书|复制这条|复制本条|复制后打开/.test(rest)
        ? ""
        : rest;
  return {
    url,
    body,
    title:
      body.match(/【(.*?)\s+-\s+.*?\|/)?.[1] ||
      body.split("\n")[0].slice(0, 60) ||
      (url ? "待补充标题" : "图片灵感"),
    ...(url ? share(body) : null),
  };
}
function age(s: string) {
  const hours = Math.floor((Date.now() - Date.parse(s)) / 36e5);
  return hours < 1
    ? "刚刚"
    : hours < 24
      ? hours + " 小时前"
      : hours < 168
        ? Math.floor(hours / 24) + " 天前"
        : day(s).slice(5, 10);
}
export function Wall() {
  const d = useDesk(),
    [cat, filter] = useState("全部"),
    [tag, mark] = useState(""),
    [text, type] = useState(""),
    [list, view] = useState(false),
    [multi, mode] = useState(false),
    [ids, select] = useState<string[]>([]),
    [show, toggle] = useState(false),
    [fav, star] = useState(false),
    [missing, need] = useState(false),
    [limit, more] = useState(36),
    [editMode, showBatch] = useState(""),
    [batchValue, changeBatch] = useState(""),
    [sort, order] = useState("");
  useEffect(() => more(36), [cat, tag, fav, missing, sort, d.search]);
  function rank(x: Row) {
    if (sort === "藏赞比")
      return x.stats?.点赞 > 0 && x.stats.收藏 != null
        ? x.stats.收藏 / x.stats.点赞
        : -1;
    return x.stats?.[sort] ?? -1;
  }
  const columns = () =>
    innerWidth <= 760 ? 2 : innerWidth <= 1240 ? 3 : innerWidth < 1700 ? 4 : 5;
  const [cols, resize] = useState(columns);
  useEffect(() => {
    const update = () => resize(columns());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const cats = [
      "全部",
      ...new Set(d.ideas.map((x) => x.category).filter(Boolean)),
    ],
    tags = [...new Set(d.ideas.flatMap((x) => parts(x.tags)))];
  const items = d.ideas.filter(
    (x) =>
      (!missing ||
        (!!x.url &&
          (!x.body || !x.images.length || x.capture?.includes("未保存")))) &&
      (!fav || x.star) &&
      (cat === "全部" || x.category === cat) &&
      (!tag || parts(x.tags).includes(tag)),
  );
  if (sort === "最早收藏") items.reverse();
  else if (sort) items.sort((a, b) => rank(b) - rank(a));
  const chosen = d.ideas.filter((x) => ids.includes(x.id));
  const open = (x: Row) =>
    multi
      ? select(
          ids.includes(x.id) ? ids.filter((i) => i !== x.id) : [...ids, x.id],
        )
      : d.edit(x);
  function reset() {
    filter("全部");
    star(false);
    mark("");
    order("");
    need(false);
    type("");
  }
  async function add(
    files: File[] = [],
    clip?: ReturnType<typeof readCopiedNote>,
  ) {
    if (!files.length && !text.trim() && !clip)
      return d.edit(make("idea", d.brand.id));
    const raw = unpack(text),
      url = clip?.url || raw.url;
    const found = url && d.ideas.find((x) => key(x.url) === key(url));
    if (found && !clip && !files.length) {
      type("");
      d.edit(found);
      return;
    }
    const r =
      found ||
      make("idea", d.brand.id, {
        ...raw,
        url,
        category: cat === "全部" ? "" : cat,
      });
    const images = await Promise.all(files.map(asset));
    if (clip || images.length) {
      const base = { ...r, images: [...r.images, ...images] };
      if (clip) {
        d.notice("正在保存粘贴的图文…");
        const result = await collect(base, "paste", clip);
        d.edit(result);
      } else d.edit(base);
      type("");
      return;
    }
    const saved = await put({ ...r, capture: r.url ? pending : "" });
    reset();
    if (saved.url) void enrich(saved);
    d.notice(saved.url ? "链接已保存，正在读取公开图文" : "已保存到当前品牌");
  }
  return (
    <>
      <section className="wall-intro">
        <ParticleField />
        <div className="chapter" aria-hidden="true">
          01 / INSPIRATION
        </div>
        <h1>
          灵感墙
          <span aria-hidden="true" className="period">
            .
          </span>
          <sup>{d.ideas.length}</sup>
        </h1>
        <div
          className="capture"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void add([...e.dataTransfer.files]);
          }}
        >
          <Link2 />
          <input
            placeholder="粘贴小红书链接、记录灵感，或拖入图片…"
            aria-label="快速收集"
            value={text}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void add();
              }
            }}
            onPaste={(e) => {
              const clip = readCopiedNote(e.clipboardData),
                files = [...e.clipboardData.files];
              if (clip || files.length) {
                e.preventDefault();
                void add(files, clip);
              }
            }}
          />
          <label title="添加图片">
            <ImagePlus />
            <input
              type="file"
              multiple
              hidden
              accept="image/*"
              onChange={(e) => {
                void add([...e.target.files!]);
                e.target.value = "";
              }}
            />
          </label>
          <button
            className="primary send"
            aria-label="保存灵感"
            onClick={() => add()}
          >
            <ArrowUp />
          </button>
        </div>
      </section>
      <div className="filters">
        <div className="cats">
          {cats.map((s) => (
            <button
              key={s}
              onClick={() => filter(s)}
              className={s === cat ? "selected" : ""}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="grow" />
        <button
          aria-label="仅看星标"
          className={fav ? "active" : ""}
          onClick={() => star(!fav)}
        >
          <Bookmark fill={fav ? "currentColor" : "none"} />
          星标
        </button>
        <button
          className={tag || sort || missing ? "active" : ""}
          onClick={() => toggle(!show)}
        >
          <SlidersHorizontal />
          筛选
        </button>
        <button
          className={"soft " + (multi ? "active" : "")}
          onClick={() => {
            mode(!multi);
            select([]);
          }}
        >
          <SquareCheck />
          {multi ? "退出多选" : "多选"}
        </button>
        <div className="switch">
          <button
            title="瀑布流"
            className={!list ? "on" : ""}
            onClick={() => view(false)}
          >
            <LayoutGrid />
          </button>
          <button
            title="时间线"
            className={list ? "on" : ""}
            onClick={() => view(true)}
          >
            <List />
          </button>
        </div>
      </div>
      {show && (
        <div className="bar">
          <select
            aria-label="标签"
            value={tag}
            onChange={(e) => mark(e.target.value)}
          >
            <option value="">全部标签</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="灵感排序"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option value="">最新收藏</option>
            {["最早收藏", "点赞", "收藏", "藏赞比"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            className={missing ? "soft" : "outline"}
            aria-pressed={missing}
            onClick={() => need(!missing)}
          >
            待补充 {missing ? "✓" : ""}
          </button>
          <button onClick={reset}>重置</button>
        </div>
      )}
      {!items.length && (
        <div className="empty">
          还没有匹配的灵感
          <br />
          <button onClick={() => add()}>
            <Plus />
            收藏灵感
          </button>
          <button onClick={reset}>重置筛选</button>
        </div>
      )}
      <div className={list ? "timeline" : "wall"}>
        {Array.from({ length: list ? 1 : cols }, (_, j) => (
          <div key={j}>
            {items.slice(0, limit).map((r, i) => {
              if (!list && i % cols !== j) return null;
              const count = d.posts.filter((p) => p.refs.includes(r.id)).length,
                chosen = ids.includes(r.id);
              return (
                <article
                  key={r.id}
                  className={"idea " + (chosen ? "chosen" : "")}
                  onClick={() => open(r)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && e.key === "Enter")
                      open(r);
                  }}
                >
                  {list && <time>{day(r.created)}</time>}
                  <div
                    className={
                      r.images.length
                        ? "cover photo-cover"
                        : "cover note c" + (i % 8)
                    }
                  >
                    {r.images.length ? (
                      <Pic thumb id={r.images[0]} alt={r.title} />
                    ) : (
                      <p>
                        {r.body || r.point || (r.url ? "小红书笔记" : r.title)}
                      </p>
                    )}
                    {r.images.length > 1 && (
                      <span className="pages">
                        <Layers />
                        {r.images.length}
                      </span>
                    )}
                    <button
                      aria-label={
                        multi ? "选择灵感" : r.star ? "取消星标" : "添加星标"
                      }
                      className={"pin " + (r.star ? "marked" : "")}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (multi) open(r);
                        else await put({ ...r, star: !r.star });
                      }}
                    >
                      {multi ? (
                        chosen ? (
                          <Check />
                        ) : (
                          <SquareCheck />
                        )
                      ) : (
                        <Bookmark fill={r.star ? "currentColor" : "none"} />
                      )}
                    </button>
                  </div>
                  <div className="caption">
                    <div className="meta">
                      {r.category && <span>{r.category}</span>}
                      <small>{age(r.created)}</small>
                    </div>
                    <h3>{r.title}</h3>
                    {r.url &&
                      (!r.body ||
                        !r.images.length ||
                        r.capture?.includes("未保存")) && (
                        <small className="capture-state">
                          {r.capture === pending &&
                          Date.now() - Date.parse(r.updated) < 120000
                            ? pending
                            : r.capture?.includes("登录")
                              ? "需登录 · 点击补采图文"
                              : !r.body
                                ? "待补正文 · 点击读取"
                                : "待补图片 · 点击读取"}
                        </small>
                      )}
                    {["点赞", "收藏"].some((k) => r.stats?.[k] != null) && (
                      <div className="idea-stats">
                        {["点赞", "收藏"].map((k) => (
                          <span key={k}>
                            {k} {r.approx?.includes(k) ? "约" : ""}
                            {r.stats?.[k]?.toLocaleString() ?? "—"}
                          </span>
                        ))}
                      </div>
                    )}
                    {sort === "藏赞比" && (
                      <small>
                        藏赞比 ·{" "}
                        {rank(r) < 0 ? "—" : (rank(r) * 100).toFixed(1) + "%"}
                      </small>
                    )}
                    <footer>
                      <span className="dotname">
                        {(r.author || d.brand.title)[0]}
                      </span>
                      {r.author || "我的随记"}
                      <div className="grow" />
                      {count ? (
                        <small>已创作 {count} 篇</small>
                      ) : r.demo ? (
                        <small>示例</small>
                      ) : (
                        <small>未创作</small>
                      )}
                    </footer>
                    <div className="quick">
                      <button
                        title="导出图文"
                        onClick={(e) => {
                          e.stopPropagation();
                          void bundle([r]);
                        }}
                      >
                        <Download />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void d.write([r.id]);
                        }}
                      >
                        <PenLine />
                        开始创作
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ))}
      </div>
      {items.length > limit && (
        <button className="outline" onClick={() => more(limit + 36)}>
          加载更多 · 还有 {items.length - limit} 条
        </button>
      )}
      {editMode && (
        <Dialog title={editMode} close={() => showBatch("")}>
          <div className="stack">
            {editMode === "批量分类" ? (
              <Input
                label="分类（留空清除）"
                value={batchValue}
                on={changeBatch}
              />
            ) : (
              <>
                <p>移动后解除原品牌稿件与这些灵感的关联，稿件内容保留。</p>
                <select
                  aria-label="目标品牌"
                  value={batchValue}
                  onChange={(e) => changeBatch(e.target.value)}
                >
                  <option value="">请选择品牌</option>
                  {d.brands
                    .filter((b) => b.id !== d.brand.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                </select>
              </>
            )}
            <button
              className="primary"
              disabled={editMode === "移动品牌" && !batchValue}
              onClick={async () => {
                if (editMode === "移动品牌")
                  await organize(chosen, undefined, batchValue);
                else await organize(chosen, batchValue.trim());
                showBatch("");
                mode(false);
                select([]);
                reset();
                d.notice("已整理 " + chosen.length + " 条灵感");
              }}
            >
              确认处理 {chosen.length} 条
            </button>
          </div>
        </Dialog>
      )}
      {multi && (
        <div className="selection" style={{ flexWrap: "wrap" }}>
          {" "}
          {["批量分类", "移动品牌"].map((t) => (
            <button
              key={t}
              disabled={
                !chosen.length || (t === "移动品牌" && d.brands.length < 2)
              }
              onClick={() => {
                changeBatch("");
                showBatch(t);
              }}
            >
              {t}
            </button>
          ))}
          已选 {chosen.length} 条
          <button disabled={!chosen.length} onClick={() => bundle(chosen)}>
            <Download />
            导出图文
          </button>
          <button
            disabled={!chosen.length}
            className="primary"
            onClick={() => d.write(ids)}
          >
            开始创作
          </button>
        </div>
      )}
    </>
  );
}
export function Idea({ initial }: { initial: Row }) {
  const d = useDesk(),
    [r, set] = useState(initial),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const [reading, progress] = useState("");
  const latest = d.ideas.find((x) => x.id === initial.id);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (initial.capture !== pending || !latest || latest.rev <= initial.rev)
      return;
    set((old) =>
      old.rev !== initial.rev || old.url !== initial.url
        ? old
        : {
            ...old,
            rev: latest.rev,
            ...Object.fromEntries(
              (
                [
                  "title",
                  "body",
                  "author",
                  "tags",
                  "images",
                  "capture",
                  "stats",
                  "approx",
                ] as const
              )
                .filter(
                  (k) => JSON.stringify(old[k]) === JSON.stringify(initial[k]),
                )
                .map((k) => [k, latest[k]]),
            ),
          },
    );
  }, [latest?.rev]);
  async function read(
    mode: "page" | "browser" | "paste",
    clip?: ReturnType<typeof readCopiedNote>,
    files: File[] = [],
  ) {
    const raw = unpack(r.url),
      url = raw.url || r.url;
    if (mode !== "paste" && !valid(url))
      return fail("请填写小红书笔记分享链接");
    const ctrl = (controller.current = new AbortController());
    wait(true);
    fail("");
    progress(
      mode === "browser"
        ? "请在弹出的窗口登录并打开这篇笔记，读取完成后窗口将关闭。"
        : "正在读取图文…",
    );
    try {
      const images = [
        ...new Set([...r.images, ...(await Promise.all(files.map(asset)))]),
      ];
      const base = {
        ...r,
        images,
        url,
        title: r.title || raw.title,
        author: r.author || raw.author || "",
      };
      const v =
        mode === "paste" && !clip
          ? {
              ...base,
              capture: "当前有 " + images.length + " 张图片。",
            }
          : await collect(base, mode, clip || undefined, ctrl.signal);
      if (!ctrl.signal.aborted) set(v);
    } catch (e) {
      fail(saveError(e));
    } finally {
      progress("");
      wait(false);
    }
  }
  const patch = (p: Partial<Row>) => set((old) => ({ ...old, ...p }));
  const field = (
    k:
      | "title"
      | "body"
      | "url"
      | "author"
      | "category"
      | "tags"
      | "why"
      | "point"
      | "experience",
    label: string,
    area = false,
    hint = "",
  ) => (
    <Input
      {...{ label, area, hint }}
      value={r[k]}
      on={(v) => patch({ [k]: v, ...(k === "url" ? { capture: "" } : {}) })}
    />
  );
  async function save(write = false) {
    wait(true);
    try {
      if (!r.url && !r.title && !r.body && !r.images.length)
        throw Error("请填写标题、正文、链接或添加图片");
      const share = unpack(r.url);
      const url = share.url || r.url;
      const needs =
        !!url && !r.body && !r.images.length && !r.capture && !reading;
      const v = await put({
        ...r,
        capture: needs ? pending : r.capture === pending ? "" : r.capture,
        author: r.author || share.author || "",
        demo: false,
        url: share.url || r.url,
        body: r.body || share.body,
        title: r.title || unpack(r.body || r.url).title,
      });
      if (needs) void enrich(v);
      d.edit(null);
      if (write) await d.write([v.id]);
      else d.notice("灵感已保存");
    } catch (e) {
      fail(saveError(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      title={r.rev || r.demo ? "灵感详情" : "快速收藏"}
      close={() => d.edit(null)}
    >
      <fieldset
        disabled={busy}
        style={{ border: 0, padding: 0, minWidth: 0, margin: 0 }}
        onPaste={async (e) => {
          const c = readCopiedNote(e.clipboardData),
            files = [...e.clipboardData.files];
          if (c || files.length) {
            e.preventDefault();
            if (!busy) await read("paste", c, files);
          }
        }}
        className="stack"
      >
        <div className="flex">
          {field("url", "小红书链接", false, "粘贴分享链接或口令")}
          {r.url && (
            <button
              className="soft"
              disabled={busy}
              onClick={() => read("page")}
            >
              读取图文
            </button>
          )}
        </div>
        {urlFrom(r.url) && valid(urlFrom(r.url)) && (
          <div className="reader">
            <div className="flex">
              <a target="_blank" rel="noreferrer" href={urlFrom(r.url)}>
                打开原文 ↗
              </a>
              {localReader && (
                <button
                  disabled={busy}
                  className="outline"
                  onClick={() => read("browser")}
                >
                  打开浏览器补采
                </button>
              )}
            </div>
            <small role="status">
              {reading ||
                (r.capture === pending &&
                Date.now() - Date.parse(r.updated) > 120000
                  ? "上次读取未完成，请点击读取图文。"
                  : r.capture) ||
                help}
            </small>
            {localReader && (
              <small>
                补采会打开临时 Chrome 或 Edge
                窗口，登录由你完成，不保存登录状态。读取后请点「保存灵感」。
              </small>
            )}
          </div>
        )}
        {field("title", "灵感标题")}
        <div className="pair">
          {field("author", "原作者")}
          {field("category", "分类", false, "自定义分类")}
        </div>
        <div className="pair">
          {["点赞", "收藏"].map((k) => (
            <label key={k}>
              {k}数{r.approx?.includes(k) ? "（约）" : ""}
              <input
                type="number"
                min="0"
                step="1"
                placeholder="未获取"
                value={r.stats?.[k] ?? ""}
                onChange={(e) => {
                  const v = e.currentTarget.value;
                  const stats = { ...r.stats };
                  if (!v) delete stats[k];
                  else if (Number.isSafeInteger(+v) && +v >= 0) stats[k] = +v;
                  else return;
                  patch({
                    stats,
                    approx: (r.approx || []).filter((x) => x !== k),
                  });
                }}
              />
            </label>
          ))}
        </div>
        {field("tags", "标签", false, "用空格或逗号分隔")}
        {field(
          "body",
          "原文",
          true,
          "粘贴正文，或在小红书笔记页全选复制后粘贴",
        )}
        <small>
          图片不全？打开原文，右键复制图片，回到原文框粘贴。也可拖入文件或点击「添加图片」批量补图。确认下方缩略图后保存灵感。
        </small>
        <Images
          images={r.images}
          on={(images) =>
            patch({
              images,
              capture: "当前有 " + images.length + " 张图片。",
            })
          }
        />
        <h3>我的思考 · 选填</h3>
        {field("why", "为什么收藏它？")}
        {field("point", "我有什么不同的看法？")}
        {field("experience", "我可以结合什么经历？", true)}
        {d.posts
          .filter((p) => p.refs.includes(r.id))
          .map((p) => (
            <button key={p.id} onClick={() => d.go("创作", p.id)}>
              关联稿件 · {postTitle(p) || "未命名"} ↗
            </button>
          ))}
        <div className="bar">
          <button
            onClick={() =>
              download(
                [source(r), r.body, thought(r)].join("\n\n"),
                safe(r.title) + ".txt",
              )
            }
          >
            下载 TXT
          </button>
          <button disabled={!r.images.length} onClick={() => bundle([r], true)}>
            下载图片
          </button>
          <button onClick={() => bundle([r])}>
            <Download />
            导出图文
          </button>
        </div>
      </fieldset>
      <footer className="actions">
        {err && <div className="error">{err}</div>}
        {(r.rev > 0 || r.demo) && (
          <button
            className="danger"
            onClick={async () => {
              if (confirm("删除这条灵感？已有稿件保留。")) {
                await remove([r]);
                d.edit(null);
              }
            }}
          >
            <Trash2 />
            删除
          </button>
        )}
        <div className="grow" />
        <button disabled={busy} className="outline" onClick={() => save(true)}>
          开始创作
        </button>
        <button disabled={busy} className="primary" onClick={() => save()}>
          保存灵感
        </button>
      </footer>
    </Dialog>
  );
}
