import catalog from "./catalog.json";
import { postTitle } from "./store";
import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import * as charts from "echarts/core";
import { LineChart } from "echarts/charts";
import { TooltipComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useDesk, Dialog, Input, Desk, Pic } from "./ui";
import {
  db,
  asset,
  make,
  metrics,
  Row,
  saveError,
  put,
  local,
  valid,
  key,
  changed,
  remove,
} from "./store";
charts.use([LineChart, TooltipComponent, GridComponent, CanvasRenderer]);
const rateLabels = ["收藏率", "互动率", "涨粉率"];
function value(stats: Row["stats"], metric: string) {
  if (metrics.includes(metric)) return stats[metric];
  const ks =
    metric === "互动率"
      ? ["点赞", "收藏", "评论", "分享"]
      : [metric === "涨粉率" ? "涨粉" : "收藏"];
  if (!stats.阅读量 || ks.some((k) => stats[k] == null)) return undefined;
  return +((100 * ks.reduce((v, k) => v + stats[k], 0)) / stats.阅读量).toFixed(
    2,
  );
}
function elapsed(d: string) {
  if (!d) return "时间未记录";
  const h = Math.floor((Date.now() - Date.parse(d)) / 36e5);
  return h < 1
    ? "不足 1 小时"
    : h < 24
      ? h + " 小时"
      : Math.floor(h / 24) + " 天";
}
function parseNum(t: string) {
  const s = t.replaceAll(",", "").trim();
  if (!/^\d+$/.test(s) || !Number.isSafeInteger(+s))
    throw Error("指标必须是非负整数，未知值留空");
  return +s;
}
const vals = (fields: Record<string, string>) =>
  Object.fromEntries(
    metrics
      .filter((k) => fields[k]?.trim())
      .map((k) => [k, parseNum(fields[k])]),
  );
function snapshots(d: Desk, id: string) {
  return d.rows
    .filter((x) => x.kind === "snapshot" && x.parent === id)
    .sort(
      (a, b) => b.at.localeCompare(a.at) || b.created.localeCompare(a.created),
    );
}
function statText(stats: Row["stats"], approx: string[] = []) {
  return Object.entries(stats)
    .map(([k, v]) => k + " " + (approx.includes(k) ? "约" : "") + v)
    .join(" · ");
}
function published(d: Desk) {
  return d.posts
    .filter((r) => r.status === "published")
    .sort((a, b) => b.published.localeCompare(a.published));
}
type Item = {
  manager?: boolean;
  lockedId?: string;
  row: Row;
  match: string;
  info: string;
  locked: boolean;
  implicit?: boolean;
  approx?: string[];
  at: string;
  stats: Row["stats"];
  coverNote?: string;
};
function analyze(d: Desk, table: string[][]): Item[] {
  if (table.length < 2) throw Error("请包含表头和数据");
  const keys = table[0].map((s) => s.trim()),
    posts = published(d);
  if (new Set(keys.filter(Boolean)).size !== keys.filter(Boolean).length)
    throw Error("存在重复表头，请核对");
  return table
    .slice(1)
    .filter((row) => row.some(Boolean))
    .map((a, i) => {
      if (a.length > keys.length) throw Error("表格列数不匹配");
      const f = Object.fromEntries(keys.map((k, j) => [k, a[j]?.trim() || ""]));
      const acct = f.账号;
      if (
        (f.品牌 && f.品牌 !== d.brand.title) ||
        [f.账号标识, f.小红书号, f.账号ID].some(
          (v) => v && v !== d.brand.account.trim(),
        )
      )
        throw Error(
          "第 " + (i + 2) + " 行账号与当前品牌不符，请核对账号或切换品牌",
        );
      if (acct && ![d.brand.account.trim(), d.brand.title].includes(acct))
        throw Error(
          "第 " + (i + 2) + " 行账号与当前品牌不符，请核对账号或切换品牌",
        );
      const title = f.标题 || f.笔记标题 || "",
        url = f.作品链接 || f.笔记链接 || f.链接 || "",
        note = f.笔记ID || key(url),
        id = f.稿件ID || f.ID;
      if (f.笔记ID && url && key(url) !== f.笔记ID)
        throw Error("笔记 ID 与链接不符");
      if (url && !valid(url)) throw Error("作品链接须为小红书网址");
      const date = f.发布时间 ? local(new Date(f.发布时间)) : "",
        at = f.采集时间 ? local(new Date(f.采集时间)) : local();
      const stats = vals(f);
      if (!Object.keys(stats).length)
        throw Error("第 " + (i + 2) + " 行未找到有效指标");
      const found = posts.filter((p) => note && key(p.url) === note),
        byId = posts.find((p) => id && p.id === id);
      if (id && d.rows.every((p) => p.id !== id) && !note)
        throw Error("稿件 ID 不属于当前品牌，请核对");
      if (
        found.length > 1 ||
        (byId && note && byId.url && key(byId.url) !== note) ||
        (found.length && id && found[0].id !== id)
      )
        throw Error("作品链接和稿件 ID 冲突，请核对第 " + (i + 2) + " 行");
      const match = found[0] || byId,
        candidates = posts.filter(
          (p) =>
            postTitle(p) === title ||
            (date &&
              Math.abs(Date.parse(date) - Date.parse(p.published)) < 36e5),
        );
      return {
        row: make("post", d.brand.id, {
          title,
          url,
          published: date,
          images: f.封面资源 ? [f.封面资源] : [],
          status: "published",
        }),
        manager: f.来源 === "笔记管理" && !url && !note && !!title && !!date,
        match: match?.id || "",
        locked: !!match,
        lockedId: match?.id,
        implicit: !f.采集时间,
        approx: (f.约数 || "").split(",").filter((k) => k in stats),
        info: match
          ? "按 ID 匹配"
          : candidates.length
            ? "请核对 · " + candidates.map(postTitle).join(" / ")
            : "未匹配",
        at,
        stats,
        coverNote: f.封面状态 || "",
      };
    });
}
async function commit(items: Item[], brand: Row) {
  await db.transaction("rw", db.docs, db.settings, async () => {
    const current = await db.docs.get(brand.id);
    if (!current || current.deleted || current.rev !== brand.rev)
      throw Error("品牌信息有变，请重新导入");
    for (const x of items) {
      if (x.match === "skip") continue;
      if (!Object.keys(x.stats).length)
        throw Error("请至少填写一个指标或跳过该行");
      let p = x.match === "new" ? x.row : await db.docs.get(x.match);
      if (
        !p ||
        p.deleted ||
        p.kind !== "post" ||
        p.brand !== brand.id ||
        p.status !== "published"
      )
        throw Error("请逐行确认匹配");
      if (x.row.url && p.url && key(x.row.url) !== key(p.url))
        throw Error("所选作品链接不一致");
      if (x.match === "new") {
        if (
          !p.title.trim() ||
          !p.published ||
          (!valid(p.url) && !(x.manager && !p.url))
        )
          throw Error("请核对标题、发布时间和小红书作品链接");
        if (
          await db.docs
            .where("brand")
            .equals(brand.id)
            .filter(
              (v) =>
                !v.deleted &&
                v.kind === "post" &&
                ((!!p!.url && key(v.url) === key(p!.url)) ||
                  (!!x.manager &&
                    v.status === "published" &&
                    v.published === p!.published &&
                    postTitle(v) === p!.title.trim())),
            )
            .count()
        )
          throw Error("作品已存在，不能重复建立");
        await db.docs.add({ ...p, rev: 1 });
      }
      if (x.row.images.length && x.match !== "new") {
        const cover = x.row.images[0];
        p = {
          ...p,
          images: [cover, ...p.images.filter((id) => id !== cover)],
          rev: p.rev + 1,
          updated: local(),
        };
        await db.docs.put(p);
      }
      if (!x.at || x.at > local() || (p.published && x.at < p.published))
        throw Error("采集时间应在发布后且不能晚于现在");
      const prior = await db.docs
        .where("parent")
        .equals(p.id)
        .filter((v) => !v.deleted && v.kind === "snapshot")
        .toArray();
      if (
        x.implicit &&
        prior.some((v) => JSON.stringify(v.stats) === JSON.stringify(x.stats))
      )
        continue;
      if (prior.some((v) => v.at === x.at)) {
        if (
          prior.some(
            (v) =>
              v.at === x.at &&
              JSON.stringify(v.stats) === JSON.stringify(x.stats),
          )
        )
          continue;
        throw Error("同一时刻已经有不同快照，请核对采集时间");
      }
      await db.docs.add(
        make("snapshot", brand.id, {
          parent: p.id,
          at: x.at,
          stats: x.stats,
          approx: x.approx || [],
        }),
      );
    }
    await changed();
  });
}
function Import({
  close,
  incoming,
}: {
  close: () => void;
  incoming?: string[][];
}) {
  const d = useDesk(),
    [text, set] = useState(""),
    [items, load] = useState<Item[]>([]),
    [err, fail] = useState("");
  useEffect(() => {
    if (incoming) preview(incoming);
  }, [incoming]);
  function preview(t: string[][]) {
    load([]);
    fail("");
    try {
      load(analyze(d, t));
    } catch (e) {
      fail(saveError(e));
    }
  }
  function parse(s: string) {
    const a = Papa.parse<string[]>(s.trim(), { skipEmptyLines: true });
    if (a.errors.length) {
      fail("表格格式错误，请检查分隔符");
      return;
    }
    preview(a.data);
  }
  async function file(f: File) {
    load([]);
    fail("");
    try {
      if (f.size > 20 * 1024 ** 2) throw Error("表格过大，请拆分到 20 MB 以内");
      if (!/\.csv$/i.test(f.name))
        throw Error("仅支持 UTF-8 CSV，也可以复制表格粘贴");
      parse(await f.text());
    } catch (e) {
      fail(saveError(e));
    }
  }
  return (
    <Dialog title={"导入复盘数据 · " + d.brand.title} close={close} wide>
      <div className="stack">
        {incoming ? (
          <p>
            插件采集了 {incoming.length - 1} 篇笔记。请确认当前品牌「
            {d.brand.title}
            」与小红书账号一致。约数来自页面缩写，空白表示未获取。可以修改指标或跳过该行。
          </p>
        ) : (
          <>
            <p>
              确认后台账号与当前品牌一致。上传 UTF-8 CSV
              或粘贴表格。使用首行表头，支持账号、作品链接、稿件ID、标题、发布时间、采集时间及各项指标。未填采集时间按现在记录，缺失指标留空。
            </p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => {
                if (e.target.files?.[0]) void file(e.target.files[0]);
                e.target.value = "";
              }}
            />
            <Input
              label="粘贴表格"
              area
              hint={"标题\t阅读量\t收藏\n示例文章\t1200\t25"}
              value={text}
              on={(s) => {
                set(s);
                load([]);
              }}
            />
            <button className="outline" onClick={() => parse(text)}>
              预览匹配
            </button>
          </>
        )}
        {items.map((x, i) => (
          <section key={i} className="panel">
            <div className="review-article">
              {incoming && (
                <div className="review-cover review-cover--sm">
                  {x.row.images[0] ? (
                    <Pic id={x.row.images[0]} alt="封面预览" thumb />
                  ) : (
                    <span>无封面</span>
                  )}
                </div>
              )}
              <div className="review-details">
                <b>
                  {x.row.title || x.row.url} · {x.info}
                </b>
                <p>
                  {x.manager && (
                    <>
                      发布于 {x.row.published.replace("T", " ")} ·
                      无作品链接，请核对稿件或新建历史作品
                      <br />
                    </>
                  )}
                  采集于 {x.at.replace("T", " ")} ·{" "}
                  {statText(x.stats, x.approx)}
                  {incoming && !x.row.images[0] && x.coverNote && (
                    <>
                      <br />
                      <small>未抓到封面：{x.coverNote}</small>
                    </>
                  )}
                </p>
              </div>
            </div>
            {incoming && (
              <details>
                <summary>核对或补充指标</summary>
                <div className="pair">
                  {metrics.map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        type="number"
                        min={0}
                        step={1}
                        placeholder="未获取"
                        value={x.stats[k] ?? ""}
                        onChange={(e) => {
                          const v = e.currentTarget.value;
                          const stats = { ...x.stats };
                          if (!v) delete stats[k];
                          else if (Number.isSafeInteger(+v) && +v >= 0)
                            stats[k] = +v;
                          else return;
                          load(
                            items.map((y) =>
                              y === x
                                ? {
                                    ...x,
                                    stats,
                                    approx: x.approx?.filter((a) => a !== k),
                                  }
                                : y,
                            ),
                          );
                        }}
                      />
                    </label>
                  ))}
                </div>
              </details>
            )}
            <select
              aria-label="匹配稿件"
              value={x.match}
              onChange={(e) =>
                load(
                  items.map((y) =>
                    y === x ? { ...x, match: e.target.value } : y,
                  ),
                )
              }
            >
              <option value="">请选择对应作品</option>
              {published(d)
                .filter((p) => !x.locked || p.id === x.lockedId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {postTitle(p) || "未命名稿件"} · {p.published}
                  </option>
                ))}
              {!x.locked && <option value="new">新建历史作品</option>}
              <option value="skip">跳过该行</option>
            </select>
            {incoming && x.match === "new" && (
              <div className="stack">
                {(["title", "url", "published"] as const).map((k) => (
                  <Input
                    key={k}
                    label={
                      {
                        title: "作品标题",
                        url: x.manager ? "作品链接（可稍后补充）" : "作品链接",
                        published: "实际发布时间",
                      }[k]
                    }
                    type={k === "published" ? "datetime-local" : "text"}
                    value={x.row[k]}
                    on={(v) =>
                      load(
                        items.map((y) =>
                          y === x ? { ...x, row: { ...x.row, [k]: v } } : y,
                        ),
                      )
                    }
                  />
                ))}
              </div>
            )}
          </section>
        ))}
        {err && <b className="error">{err}</b>}
        <button
          className="primary"
          disabled={!items.length || items.some((x) => !x.match)}
          onClick={async () => {
            try {
              await commit(items, d.brand);
              close();
              d.notice("已导入，重复快照已跳过");
            } catch (e) {
              fail(saveError(e));
            }
          }}
        >
          确认导入
        </button>
      </div>
    </Dialog>
  );
}
function CreatorGuide() {
  const d = useDesk();
  return (
    <div className="creator-guide">
      <div className="bar">
        <strong>从创作者中心采集</strong>
        <div className="grow" />
        <a
          href="https://creator.xiaohongshu.com/"
          target="_blank"
          rel="noreferrer"
        >
          打开创作者中心 ↗
        </a>
      </div>
      <p>
        登录「{d.brand.title}
        」对应的账号，打开笔记管理、笔记数据列表或单篇分析页。点击浏览器插件，选择此品牌和「采集复盘数据」，核对作品后确认导入。
      </p>
      <small>
        <a href="./xhs-lab-extension.zip" download="小红书灵感实验室插件.zip">
          下载采集插件
        </a>{" "}
        · Chrome / Edge 安装方法见设置。仅读取当前页面显示的指标。
      </small>
    </div>
  );
}
function Entry({ p, close }: { p: Row; close: () => void }) {
  const d = useDesk(),
    [at, set] = useState(local()),
    [fields, change] = useState<Record<string, string>>({}),
    [review, note] = useState(p.review),
    [err, fail] = useState("");
  const history = snapshots(d, p.id);
  return (
    <Dialog title={postTitle(p) || "作品复盘"} close={close} wide>
      <div className="stack">
        <small>
          已发布 {elapsed(p.published)} · 按实际采集时间记录。建议在 24 小时、7
          天和 30 天回访。
        </small>
        <CreatorGuide />
        {history.map((x) => (
          <details key={x.id}>
            <summary>
              {x.at?.replace("T", " ") || "旧数据 · 时间未知"}{" "}
              {x.at && p.published
                ? " · 发布后 " +
                  Math.floor(
                    (Date.parse(x.at) - Date.parse(p.published)) / 36e5,
                  ) +
                  " 小时"
                : ""}{" "}
              · 阅读量 {x.approx?.includes("阅读量") ? "约" : ""}
              {x.stats.阅读量 ?? "—"}
            </summary>
            <p>{statText(x.stats, x.approx)}</p>
            <button
              className="danger"
              onClick={() => {
                if (confirm("删除此快照？")) void remove([x]);
              }}
            >
              删除快照
            </button>
          </details>
        ))}
        <Input label="采集时间" type="datetime-local" value={at} on={set} />
        <div className="numbers">
          {metrics.map((k) => (
            <Input
              key={k}
              label={k}
              type="number"
              value={fields[k] || ""}
              on={(s) => change({ ...fields, [k]: s })}
            />
          ))}
        </div>
        <button
          className="primary"
          onClick={async () => {
            try {
              const stats = vals(fields);
              if (!Object.keys(stats).length) throw Error("请至少填写一个指标");
              await commit(
                [{ row: p, match: p.id, at, stats, info: "", locked: true }],
                d.brand,
              );
              change({});
              fail("已保存数据快照");
            } catch (e) {
              fail(saveError(e));
            }
          }}
        >
          保存数据快照
        </button>
        {err && <b>{err}</b>}
        {[
          "哪部分表现超出预期？",
          "下次可以改进什么？",
          "什么经验值得重复使用？",
        ].map((k, i) => (
          <Input
            key={k}
            label={k}
            value={review[i] || ""}
            on={(s) =>
              note([0, 1, 2].map((j) => (i === j ? s : review[j] || "")))
            }
          />
        ))}
        <div className="bar">
          <button
            className="outline"
            onClick={async () => {
              await put({ ...p, review });
              close();
            }}
          >
            保存复盘
          </button>
          <button
            className="primary"
            disabled={!review[2]?.trim()}
            onClick={async () => {
              await put({ ...p, review });
              if (
                !d.rows.some((x) => x.kind === "rule" && x.body === review[2])
              )
                await put(
                  make("rule", p.brand, { body: review[2], refs: [p.id] }),
                );
              close();
              d.notice("已加入当前品牌写作经验");
            }}
          >
            保存并采纳经验
          </button>
        </div>
      </div>
    </Dialog>
  );
}
export default function Reviews({
  target,
  incoming,
  clear,
}: {
  target: string;
  incoming?: string[][];
  clear: () => void;
}) {
  const d = useDesk(),
    [id, set] = useState(target),
    [metric, choose] = useState("阅读量"),
    [show, toggle] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  const rows = published(d).map((p) => ({
      ...p,
      latest: snapshots(d, p.id)[0]?.stats || {},
      approx: snapshots(d, p.id)[0]?.approx || [],
    })),
    current = rows.find((p) => p.id === id);
  const [curve, track] = useState(""),
    [dimension, groupBy] = useState("选题类型"),
    [stage, setStage] = useState(0);
  const work = rows.find((p) => p.id === curve);
  const history = work
    ? snapshots(d, work.id)
        .filter((x) => x.at)
        .reverse()
    : [];
  const labels = work
    ? history.map((x) => x.at.replace("T", " "))
    : rows.map((r) => r.published.slice(5, 10)).reverse();
  const values = work
    ? history.map((x) => value(x.stats, metric) ?? null)
    : rows.map((p) => value(p.latest, metric) ?? null).reverse();
  const groups = new Map<string, number[]>();
  for (const p of rows) {
    const name =
      dimension === "选题类型"
        ? p.category
        : dimension === "标题结构"
          ? p.headlineType
          : dimension === "图文风格"
            ? catalog.find((c) => c.id === p.style)?.title
            : p.published
              ? p.published.slice(11, 13) + " 时"
              : "";
    const entry = stage
      ? snapshots(d, p.id).find((x) => {
          const hours = (Date.parse(x.at) - Date.parse(p.published)) / 36e5;
          return hours >= stage && hours < stage + 24;
        })
      : null;
    const n = value(stage ? entry?.stats || {} : p.latest, metric);
    if (n == null) continue;
    const k = name || "未记录",
      a = groups.get(k) || [];
    a.push(n);
    groups.set(k, a);
  }

  const approximate = (p: (typeof rows)[number], k: string) =>
    p.approx.includes(k) ||
    (rateLabels.includes(k) &&
      p.approx.some((a) =>
        [
          "阅读量",
          ...(k === "互动率"
            ? ["点赞", "评论", "收藏", "分享"]
            : [k === "收藏率" ? "收藏" : "涨粉"]),
        ].includes(a),
      ));
  useEffect(() => {
    if (!ref.current || !rows.length) return;
    const chart = charts.init(ref.current);
    const draw = () => {
      const theme = getComputedStyle(document.documentElement);
      const accent = theme.getPropertyValue("--klein").trim();
      const muted = theme.getPropertyValue("--muted").trim();
      const line = theme.getPropertyValue("--line").trim();
      chart.setOption({
        textStyle: { color: muted },
        grid: { top: 20, left: 62, right: 25, bottom: 34 },
        tooltip: { trigger: "axis", renderMode: "richText" },
        xAxis: {
          type: "category",
          data: labels,
        },
        yAxis: { type: "value", splitLine: { lineStyle: { color: line } } },
        series: [
          {
            type: "line",
            data: values,
            color: accent,
            areaStyle: { opacity: 0.08 },
          },
        ],
      });
    };
    draw();
    const changes = new MutationObserver(draw);
    changes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const obs = new ResizeObserver(() => chart.resize());
    obs.observe(ref.current);
    return () => {
      changes.disconnect();
      obs.disconnect();
      chart.dispose();
    };
  }, [metric, JSON.stringify(values), JSON.stringify(labels), rows.length]);
  return (
    <>
      <div className="heading">
        <h1>数据复盘</h1>
        <div className="grow" />

        <button className="primary" onClick={() => toggle(true)}>
          导入数据
        </button>
      </div>
      <CreatorGuide />
      <section className="panel">
        <div className="bar">
          <h3>{work ? "单篇增长曲线" : "按发布日期看表现"}</h3>
          <select
            style={{ maxWidth: "100%" }}
            aria-label="查看增长曲线"
            value={curve}
            onChange={(e) => track(e.target.value)}
          >
            <option value="">全部作品</option>
            {rows.map((p) => (
              <option key={p.id} value={p.id}>
                {postTitle(p) || "未命名"} · {p.published.slice(0, 10)}
              </option>
            ))}
          </select>
          <select value={metric} onChange={(e) => choose(e.target.value)}>
            {[...metrics, ...rateLabels].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        {rows.length ? (
          <div style={{ height: 210 }} ref={ref} />
        ) : (
          <p>还没有已发布的稿件。前往内容库确认发布，或导入历史作品。</p>
        )}
        <small>
          {work
            ? "按实际采集时间显示，至少两个有效数据点可观察变化。"
            : "各作品取最新快照。"}
          收藏率、互动率和涨粉率均以阅读量为分母。互动合计点赞、收藏、评论和分享，缺失数据不参与计算。
        </small>
      </section>
      {!!rows.length && (
        <section className="panel stack">
          <div className="bar">
            <h3>分组对比 · 平均{metric}</h3>
            <select
              aria-label="对比维度"
              value={dimension}
              onChange={(e) => groupBy(e.target.value)}
            >
              {["选题类型", "标题结构", "发布时间", "图文风格"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <select
              aria-label="观察阶段"
              value={stage}
              onChange={(e) => setStage(+e.target.value)}
            >
              {[0, 24, 168, 720].map((n) => (
                <option key={n} value={n}>
                  {n ? "发布后第 " + (n / 24 + 1) + " 天" : "最新快照"}
                </option>
              ))}
            </select>
          </div>
          {[...groups].map(([name, a]) => (
            <div className="bar" key={name}>
              <b>{name}</b>
              <small>{a.length} 篇</small>
              <span>
                {+(a.reduce((m, n) => m + n, 0) / a.length).toFixed(2)}
                {rateLabels.includes(metric) ? "%" : ""}
              </span>
            </div>
          ))}
          {!groups.size && <p>所选时段暂无有效数据。</p>}
          <small>
            全部已发布作品，每篇取所选时段最后一次快照，按篇平均，含约数。
            {stage
              ? "发布后 " + stage + " 至不足 " + (stage + 24) + " 小时。"
              : ""}
            缺失不补零，小样本仅作参考。
          </small>
        </section>
      )}
      {rows.map((p) => (
        <section className="panel" key={p.id}>
          <div className="review-article">
            <div className="review-cover">
              {p.images[0] ? (
                <Pic id={p.images[0]} alt="作品封面" thumb zoom />
              ) : (
                <span>暂无封面</span>
              )}
            </div>
            <div className="review-details">
              <div className="bar">
                {p.url ? (
                  <a href={p.url} target="_blank" rel="noreferrer">
                    {postTitle(p) || "未命名稿件"} ↗
                  </a>
                ) : (
                  <b>{postTitle(p) || "未命名稿件"}</b>
                )}
                <small>
                  发布时间 {p.published.replace("T", " ") || "未记录"} · 已发布{" "}
                  {elapsed(p.published)}
                </small>
                <label className="btn outline cover-upload">
                  {p.images.length ? "更换封面" : "添加封面"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const id = await asset(file);
                        await put({
                          ...p,
                          images: [id, ...p.images.filter((x) => x !== id)],
                        });
                        d.notice("封面已保存");
                      } catch (err) {
                        d.notice(saveError(err));
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="grow" />
                <button onClick={() => d.go("创作", p.id)}>稿件</button>
                <button className="soft" onClick={() => set(p.id)}>
                  录入 / 复盘
                </button>
              </div>
              <div className="bar">
                {[
                  ...new Set([
                    metric,
                    "点赞",
                    "收藏",
                    "评论",
                    "分享",
                    ...rateLabels,
                  ]),
                ].map((k) => (
                  <span className="chip" key={k}>
                    {k}{" "}
                    {value(p.latest, k) == null
                      ? "—"
                      : (approximate(p, k) ? "约" : "") +
                        value(p.latest, k) +
                        (rateLabels.includes(k) ? "%" : "")}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      ))}
      <section className="panel">
        <h3>写作经验</h3>
        {d.rows
          .filter((v) => v.kind === "rule")
          .map((v) => (
            <div className="bar" key={v.id}>
              {v.body}
              <button
                onClick={() => {
                  const body = prompt("修改经验", v.body);
                  if (body) void put({ ...v, body });
                }}
              >
                编辑
              </button>
              <button
                onClick={() => {
                  if (confirm("删除此经验？")) void remove([v]);
                }}
              >
                删除
              </button>
            </div>
          ))}
      </section>
      {current && <Entry p={current} close={() => set("")} />}
      {(show || incoming) && (
        <Import
          incoming={incoming}
          close={() => {
            toggle(false);
            clear();
          }}
        />
      )}
    </>
  );
}
