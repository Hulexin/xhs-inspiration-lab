import { ReferenceGallery } from "./ReferenceGallery";
import { liveQuery } from "dexie";
import { db, postTitle } from "./store";
import { useState, useRef, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  ArrowLeft,
  Plus,
  ChevronDown,
  Copy,
  Download,
  History,
  PanelLeft,
  Trash2,
  Bold,
  Italic,
  List,
  Heading2,
  Undo,
} from "lucide-react";
import { useDesk, Dialog, Input, Images, Tabs } from "./ui";
import {
  Row,
  states,
  local,
  plain,
  clean,
  put,
  day,
  saveError,
  remove,
  thought,
  source,
  valid,
  key,
  download,
  safe,
} from "./store";
import { bundle } from "./archive";
export function Library() {
  const d = useDesk(),
    [tab, set] = useState("全部"),
    [fold, toggle] = useState(false);
  return (
    <>
      <div className="heading">
        <h1>
          内容库 <sup>{d.posts.length}</sup>
        </h1>
        <div className="grow" />
        <button className="primary" onClick={() => d.write([])}>
          <Plus />
          新建内容
        </button>
      </div>
      <Tabs items={["全部", ...Object.values(states)]} value={tab} on={set} />
      {Object.entries(states).map(([k, v]) => {
        if (tab !== "全部" && tab !== v) return null;
        const rows = d.posts
          .filter((r) => r.status === k)
          .sort((a, b) =>
            k === "published"
              ? b.published.localeCompare(a.published)
              : k === "ready"
                ? (a.planned || "z").localeCompare(b.planned || "z")
                : 0,
          );
        return (
          <section className="panel" key={k}>
            <h3>
              {v} · {rows.length}
              {k === "published" && (
                <button onClick={() => toggle(!fold)}>
                  {fold ? "展开" : "收起"}
                  <ChevronDown />
                </button>
              )}
            </h3>
            {!(fold && k === "published") &&
              (rows.length ? (
                rows.map((p) => (
                  <div className="line" key={p.id}>
                    <button
                      className="title"
                      onClick={() => d.go("创作", p.id)}
                    >
                      {postTitle(p) || "未命名稿件"}
                    </button>
                    <small>关联 {p.refs.length} 条灵感</small>
                    <small>
                      {k === "draft"
                        ? day(p.updated)
                        : (p.published || p.planned || "尚未排期").replace(
                            "T",
                            " ",
                          )}
                    </small>
                    {k === "published" && p.url && (
                      <a href={p.url} target="_blank" rel="noreferrer">
                        查看作品 ↗
                      </a>
                    )}
                    <button
                      className="soft"
                      onClick={() =>
                        d.go(
                          k === "draft"
                            ? "创作"
                            : k === "ready"
                              ? "发布排期"
                              : "数据复盘",
                          p.id,
                        )
                      }
                    >
                      {k === "draft"
                        ? "继续创作"
                        : k === "ready"
                          ? p.planned
                            ? "调整排期"
                            : "安排发布"
                          : "复盘"}
                    </button>
                  </div>
                ))
              ) : (
                <p>暂无{v}的内容</p>
              ))}
          </section>
        );
      })}
    </>
  );
}
const checks = [
  "标题和正文表达一致",
  "有自己的观点或判断",
  "提供了具体案例、经验或方法",
  "数据和事实已经核实",
  "图片和文案已检查",
  "确认参考素材可以使用",
];
export function Writer({
  initial,
  flush,
}: {
  initial: Row;
  flush: { current: null | (() => Promise<{ row: Row; error: string }>) };
}) {
  const d = useDesk(),
    [r, display] = useState(initial),
    [status, show] = useState("已自动保存"),
    [side, toggle] = useState(true),
    [dialog, open] = useState(""),
    [checksOn, tick] = useState([true, false, false, true, false]),
    [url, link] = useState(initial.url),
    [date, time] = useState(initial.published || local()),
    [err, fail] = useState("");
  const [focusMode, concentrate] = useState(false),
    [reference, pick] = useState(""),
    [excerpt, quote] = useState("");
  const ref = useRef(initial),
    rev = useRef(initial.rev),
    chain = useRef(Promise.resolve()),
    last = useRef(0),
    error = useRef("");
  useEffect(() => {
    flush.current = async () => {
      let pending;
      do {
        pending = chain.current;
        await pending;
      } while (pending !== chain.current);
      return { row: committed.current, error: error.current };
    };
    return () => {
      flush.current = null;
    };
  }, [flush]);
  const [historyRows, historySet] = useState<Row[]>([]);
  useEffect(() => {
    if (dialog !== "历史版本") return;
    const sub = liveQuery(() =>
      db.docs
        .where("parent")
        .equals(r.id)
        .filter((v) => !v.deleted && v.kind === "revision")
        .toArray(),
    ).subscribe(historySet);
    return () => sub.unsubscribe();
  }, [r.id, dialog]);
  const committed = useRef(initial);
  function patch(change: Partial<Row>, force = false) {
    const next = (ref.current = { ...ref.current, ...change });
    display(next);
    show("保存中…");
    const version = force || Date.now() - last.current > 60000;
    if (version) last.current = Date.now();
    chain.current = chain.current.then(async () => {
      if (!version && next !== ref.current) return;
      try {
        const v = await put({ ...next, rev: rev.current }, version);
        committed.current = v;
        rev.current = v.rev;
        error.current = "";
        if (next === ref.current) show("已自动保存");
      } catch (e) {
        error.current = saveError(e);
        show(error.current);
      }
    });
    return chain.current;
  }
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (status !== "已自动保存") {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: false })],
    content: clean(initial.body),
    onUpdate: ({ editor }) => void patch({ body: editor.getHTML() }),
  });
  const refs = d.ideas.filter((i) => r.refs.includes(i.id)),
    rules = d.rows.filter((x) => x.kind === "rule");
  const b = d.brand;
  const bodyText = plain(r.body);
  const extracted = [...new Set(bodyText.match(/#[\p{L}\p{N}_-]+/gu) || [])];
  const activeRef = refs.find((i) => i.id === reference) || refs[0];

  const materials = [
    ["品牌人设", [b.title, b.persona, b.audience, b.field, b.tone].join("\n")],
    [
      "参考灵感与来源",
      [...refs.map((i) => source(i) + "\n" + i.body), r.excerpts].join("\n\n"),
    ],
    [
      "我的思考与经验",
      [r.point, r.experience, ...refs.map(thought)].join("\n"),
    ],
    [
      "标题、读者、大纲、正文与标签",
      [r.title, r.audience, r.outline, plain(r.body), r.tags].join("\n"),
    ],
    ["写作经验", rules.map((x) => x.body).join("\n")],
  ];
  async function state(s: Row["status"]) {
    if (s === "published" && (!valid(url) || !date || date > local()))
      return fail("请填写小红书作品链接与实际发布时间");
    if (
      s === "published" &&
      d.posts.some(
        (p) =>
          p.id !== r.id && p.status === "published" && key(url) === key(p.url),
      )
    )
      return fail("这个品牌已经登记过该作品");
    await patch(
      {
        status: s,
        planned: s === "ready" ? r.planned : "",
        published: s === "published" ? date : "",
        url: s === "published" ? url : "",
      },
      true,
    );
    if (!error.current) d.go(s === "published" ? "数据复盘" : "内容库");
    else fail(error.current);
  }
  const field = (
    k: "title" | "point" | "experience" | "audience" | "outline" | "tags",
    label: string,
    area = false,
    hint = "",
  ) => (
    <Input
      {...{ label, area, hint }}
      value={r[k]}
      on={(v) => patch({ [k]: v })}
    />
  );
  return (
    <div className={focusMode ? "concentrate" : ""}>
      <div className="bar">
        <button onClick={() => concentrate(!focusMode)}>
          {focusMode ? "退出专注" : "专注写作"}
        </button>
        <button onClick={() => d.go("内容库")}>
          <ArrowLeft />
          内容库
        </button>
        <button onClick={() => toggle(!side)}>
          <PanelLeft />
          参考
        </button>
        <small>
          {states[r.status]} · {status}
        </small>
        <div className="grow" />
        <button onClick={() => open("历史版本")}>
          <History />
          历史
        </button>
        <button onClick={() => open("复制创作资料")}>
          <Copy />
          复制创作资料
        </button>
        <button onClick={() => bundle([r])}>
          <Download />
          导出发布包
        </button>
        {r.status !== "draft" && (
          <button onClick={() => state("draft")}>转回创作中</button>
        )}
        {r.status !== "ready" && (
          <button className="outline" onClick={() => open("待发布")}>
            待发布
          </button>
        )}
        <button className="primary" onClick={() => open("已发布")}>
          {r.status === "published" ? "更正发布信息" : "已发布"}
        </button>
      </div>
      {error.current && (
        <div className="warn">
          {status}
          <button
            onClick={() => download(JSON.stringify(r), safe(r.title) + ".json")}
          >
            紧急导出当前稿件
          </button>
          <button onClick={() => patch({})}>重试保存</button>
        </div>
      )}
      <div className={"writer " + (side && !focusMode ? "" : "solo")}>
        {side && !focusMode && (
          <section className="references">
            <h3>参考灵感 · {refs.length}</h3>
            {refs.length > 1 && (
              <select
                aria-label="切换参考"
                value={activeRef?.id}
                onChange={(e) => {
                  pick(e.target.value);
                  quote("");
                }}
              >
                {refs.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                  </option>
                ))}
              </select>
            )}
            {refs
              .filter((i) => i === activeRef)
              .map((i) => (
                <details key={i.id} open>
                  <summary>{i.title}</summary>
                  <ReferenceGallery images={i.images} title={i.title} />
                  <p
                    onMouseUp={(e) => {
                      const sel = window.getSelection();
                      quote(
                        sel &&
                          e.currentTarget.contains(sel.anchorNode) &&
                          e.currentTarget.contains(sel.focusNode)
                          ? sel.toString().trim()
                          : "",
                      );
                    }}
                  >
                    {i.body}
                  </p>
                  {excerpt && (
                    <button
                      className="outline"
                      onClick={() => {
                        const text = excerpt;
                        void patch({
                          excerpts: [
                            r.excerpts,
                            text + "\n—— " + i.title + " " + i.url,
                          ]
                            .filter(Boolean)
                            .join("\n\n"),
                        });
                        quote("");
                      }}
                    >
                      摘录选段
                    </button>
                  )}
                  {i.url && (
                    <a href={i.url} target="_blank" rel="noreferrer">
                      打开原文 ↗
                    </a>
                  )}
                  {(i.why || i.point || i.experience) && (
                    <>
                      <strong>我的思考</strong>
                      <p>{thought(i)}</p>
                    </>
                  )}
                  <button
                    onClick={() => {
                      quote("");
                      void patch({ refs: r.refs.filter((x) => x !== i.id) });
                    }}
                  >
                    移除关联
                  </button>
                </details>
              ))}
            <select
              aria-label="添加灵感"
              value=""
              onChange={(e) => patch({ refs: [...r.refs, e.target.value] })}
            >
              <option disabled value="">
                ＋ 添加灵感
              </option>
              {d.ideas
                .filter((i) => !r.refs.includes(i.id))
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                  </option>
                ))}
            </select>
            <Input
              area
              label="摘录笔记（不随正文发布）"
              value={r.excerpts || ""}
              on={(v) => patch({ excerpts: v })}
            />
            <h3>写作经验</h3>
            {rules.length ? (
              rules.map((x) => <p key={x.id}>{x.body}</p>)
            ) : (
              <small>复盘采纳的经验会显示在这里。</small>
            )}
          </section>
        )}
        <section className="paper stack">
          <input
            className="headline"
            aria-label="文章标题"
            placeholder={postTitle(r) || "输入文章标题"}
            value={r.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          {!r.title.trim() && postTitle(r) && (
            <small>正在使用正文首行标题。填写上方文章标题可以覆盖它。</small>
          )}
          {field("point", "我的核心观点", false, "这篇内容最想告诉读者什么？")}
          <details>
            <summary>目标读者 · 个人经验 · 内容大纲</summary>
            {field("audience", "目标读者")}
            {field("experience", "个人经验", true)}
            {field("outline", "内容大纲", true)}
            <Input
              label="选题类型"
              value={r.category}
              on={(category) => patch({ category })}
              hint="例如 教程、案例"
            />
            <Input
              label="标题结构"
              value={r.headlineType || ""}
              on={(headlineType) => patch({ headlineType })}
              hint="例如 数字清单、提问"
            />
          </details>
          <div className="editor">
            <div className="tools">
              <b>正文</b>
              <button
                title="加粗"
                onClick={() => editor?.chain().focus().toggleBold().run()}
              >
                <Bold />
              </button>
              <button
                title="斜体"
                onClick={() => editor?.chain().focus().toggleItalic().run()}
              >
                <Italic />
              </button>
              <button
                title="正文小标题"
                onClick={() =>
                  editor?.chain().focus().toggleHeading({ level: 2 }).run()
                }
              >
                <Heading2 />
              </button>
              <button
                title="列表"
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
              >
                <List />
              </button>
              <button
                title="撤销"
                onClick={() => editor?.chain().focus().undo().run()}
              >
                <Undo />
              </button>
            </div>
            <EditorContent editor={editor} />
            <small>{plain(r.body).length} 字</small>
          </div>
          <small>
            标题 {Array.from(r.title).length} 字 · 正文{" "}
            {Array.from(bodyText.replace(/\s/g, "")).length} 字
          </small>
          {extracted.length > 0 && (
            <button
              onClick={() =>
                patch({
                  tags: [
                    ...new Set(
                      [...r.tags.split(/[,，\s]+/), ...extracted].filter(
                        Boolean,
                      ),
                    ),
                  ].join(" "),
                })
              }
            >
              提取话题 · {extracted.length}
            </button>
          )}
          {field("tags", "标签")}
          <b>发布图片</b>
          <Images images={r.images} on={(images) => patch({ images })} />
          <button
            className="danger"
            onClick={async () => {
              if (confirm("移入回收站？稿件、历史和复盘数据保留 30 天。")) {
                await chain.current;
                await remove([r]);
                flush.current = null;
                d.go("内容库");
              }
            }}
          >
            <Trash2 />
            删除稿件
          </button>
        </section>
      </div>
      {dialog && (
        <Dialog
          title={dialog}
          close={() => {
            open("");
            fail("");
          }}
        >
          <div className="stack">
            {dialog === "历史版本" ? (
              <>
                <button className="outline" onClick={() => patch({}, true)}>
                  保存当前版本
                </button>
                {historyRows
                  .filter((x) => x.kind === "revision" && x.parent === r.id)
                  .sort((a, b) => b.created.localeCompare(a.created))
                  .map((x) => {
                    const h: Row = JSON.parse(x.history);
                    return (
                      <details key={x.id}>
                        <summary>
                          {day(x.created)} · {postTitle(h) || "未命名"}
                        </summary>
                        <p>{plain(h.body) || "空白稿"}</p>
                        <button
                          onClick={() => {
                            const {
                              title,
                              body,
                              tags,
                              outline,
                              audience,
                              point,
                              experience,
                              images,
                            } = h;
                            editor?.commands.setContent(clean(body), {
                              emitUpdate: false,
                            });
                            void patch(
                              {
                                title,
                                body,
                                tags,
                                excerpts: h.excerpts ?? "",
                                category: h.category ?? "",
                                headlineType: h.headlineType ?? "",
                                style: h.style ?? "",
                                outline,
                                audience,
                                point,
                                experience,
                                images,
                              },
                              true,
                            );
                            open("");
                          }}
                        >
                          恢复此版文稿
                        </button>
                      </details>
                    );
                  })}
                <small>保留最近 40 版，恢复文稿不改变发布状态。</small>
              </>
            ) : dialog === "复制创作资料" ? (
              <>
                {materials.map(([name], i) => (
                  <label key={name}>
                    <input
                      type="checkbox"
                      checked={checksOn[i]}
                      onChange={() =>
                        tick(checksOn.map((v, j) => (j === i ? !v : v)))
                      }
                    />
                    {name}
                  </label>
                ))}
                <small>
                  仅复制到剪贴板，不自动发送给
                  AI。参考作者的经历不能当作自己的经历。
                </small>
                <button
                  className="primary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      materials
                        .filter((_, i) => checksOn[i])
                        .map((x) => x.join("\n"))
                        .join("\n\n"),
                    );
                    open("");
                    d.notice("已复制所选资料");
                  }}
                >
                  复制所选资料
                </button>
              </>
            ) : (
              <>
                <b>发布前检查 · 可跳过</b>
                {checks.map((x) => (
                  <label key={x}>
                    <input
                      type="checkbox"
                      checked={r.checks.includes(x)}
                      onChange={(e) =>
                        patch({
                          checks: e.target.checked
                            ? [...r.checks, x]
                            : r.checks.filter((v) => v !== x),
                        })
                      }
                    />
                    {x}
                  </label>
                ))}
                {dialog === "已发布" && (
                  <>
                    <Input label="作品链接" value={url} on={link} />
                    <Input
                      label="实际发布时间"
                      type="datetime-local"
                      value={date}
                      on={time}
                    />
                  </>
                )}
                <small>工作台仅记录状态，需自行在小红书发布。</small>
                {err && <b className="error">{err}</b>}
                <button
                  className="primary"
                  onClick={() =>
                    state(dialog === "待发布" ? "ready" : "published")
                  }
                >
                  确认{dialog}
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
