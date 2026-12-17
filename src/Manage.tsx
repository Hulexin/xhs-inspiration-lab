import { liveQuery } from "dexie";
import { gc, recycle } from "./store";
import { useState, useEffect } from "react";
import { useDesk, Input, Dialog, Images, Pic } from "./ui";
import {
  db,
  saveError,
  getSetting,
  make,
  put,
  remove,
  day,
  Row,
} from "./store";
import { backup, parseBackup, restore, bundle } from "./archive";
export function Manage({ page }: { page: string }) {
  const d = useDesk(),
    [r, set] = useState<Row | null>(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [info, report] = useState(""),
    [data, preview] = useState<Awaited<ReturnType<typeof parseBackup>> | null>(
      null,
    );
  async function refresh() {
    const e = await navigator.storage?.estimate(),
      b = await getSetting("backup");
    report(
      "本站已用 " +
        ((e?.usage || 0) / 1048576).toFixed(1) +
        " MB · 估算配额 " +
        (e?.quota ? (e.quota / 1073741824).toFixed(1) + " GB" : "未知") +
        " · 持久化" +
        ((await navigator.storage?.persisted()) ? "已授权" : "未授权") +
        " · 上次确认整库备份 " +
        (day(b) || "暂无"),
    );
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function run(fn: () => Promise<unknown>) {
    wait(true);
    fail("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      fail(saveError(e));
    } finally {
      wait(false);
    }
  }
  const stats = (rows: Row[]) =>
    ["品牌", "灵感", "稿件", "数据快照"]
      .map(
        (s, i) =>
          s +
          " " +
          rows.filter(
            (v) => v.kind === ["brand", "idea", "post", "snapshot"][i],
          ).length,
      )
      .join(" · ");
  const demos = d.ideas.filter((i) => i.demo);
  const [bins, setBins] = useState<Row[]>([]);
  useEffect(() => {
    if (page !== "数据备份") return;
    const sub = liveQuery(() =>
      db.docs
        .filter(
          (r) =>
            !!r.deleted &&
            r.batch === r.id &&
            (r.brand === d.brand.id || r.kind === "brand"),
        )
        .toArray(),
    ).subscribe(setBins);
    return () => sub.unsubscribe();
  }, [page, d.brand.id]);
  const [before, count] = useState("");
  const [originalRows, remember] = useState<Row[]>([]);
  return (
    <>
      <div className="heading">
        <h1>{page}</h1>
        <div className="grow" />
        {page === "品牌管理" && (
          <button className="primary" onClick={() => set(make("brand"))}>
            ＋ 新建品牌
          </button>
        )}
      </div>
      {page === "品牌管理" ? (
        <div className="brandgrid">
          {d.brands.map((b) => (
            <div key={b.id} className="panel">
              <h2 className="bar">
                <span className="avatar">
                  {b.images.length ? <Pic id={b.images[0]} /> : b.title[0]}
                </span>
                {b.title}
                {b.id === d.brand.id && <small>当前品牌</small>}
              </h2>
              <p>{b.persona || "填写定位、读者与口吻，写作时可以随时参考。"}</p>
              <div className="bar">
                <button className="outline" onClick={() => set(b)}>
                  编辑品牌
                </button>
                {b.id !== d.brand.id && (
                  <button onClick={() => d.change(b.id)}>切换</button>
                )}
                <button onClick={() => backup(b.id)}>备份</button>
                <button
                  disabled={d.brands.length === 1}
                  className="danger"
                  onClick={async () => {
                    const rows = await db.docs
                      .where("brand")
                      .equals(b.id)
                      .toArray();
                    if (
                      confirm(
                        "删除「" +
                          b.title +
                          "」？将移入回收站，保留 30 天。包含 " +
                          stats(rows) +
                          " 及全部历史与经验。建议先点「备份」。",
                      )
                    ) {
                      await remove([b]);
                      if (b.id === d.brand.id)
                        d.change(d.brands.find((x) => x.id !== b.id)!.id);
                    }
                  }}
                >
                  删除品牌
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <section className="panel stack">
            <h2>数据保存在当前浏览器</h2>
            <p>{info}</p>
            <div className="warn">
              请勿在无痕窗口长期创作。清除网站数据、更换浏览器、设备或域名，都可能无法访问原有内容。建议每周导出备份，保存在安全位置。
            </div>
            {page === "数据备份" ? (
              <>
                <div className="bar">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => run(() => backup())}
                  >
                    导出全部数据
                  </button>
                  <button
                    className="outline"
                    disabled={busy}
                    onClick={() => run(() => backup(d.brand.id))}
                  >
                    导出当前品牌
                  </button>
                  <label className="btn">
                    导入备份
                    <input
                      hidden
                      disabled={busy}
                      type="file"
                      multiple
                      accept=".zip"
                      onChange={(e) => {
                        const f = Array.from(e.target.files || []);
                        e.target.value = "";
                        if (f.length)
                          void run(async () => {
                            preview(null);
                            const old = await db.docs.toArray();
                            remember(old);
                            count(stats(old));
                            preview(await parseBackup(f));
                          });
                      }}
                    />
                  </label>
                </div>
                <small>
                  支持在线版和桌面版
                  ZIP。多卷请同时选中全部文件。每卷压缩及解压后各不超过 512
                  MB。备份中包含私有资料，请勿随意分享。
                </small>
                {busy && <p>正在处理，请勿关闭…</p>}
                {data && (
                  <section>
                    <button
                      disabled={busy}
                      className="outline"
                      onClick={() => run(() => backup())}
                    >
                      覆盖前备份当前资料
                    </button>
                    <p>本机 · {before}</p>
                    <p>文件 · {stats(data.rows)}</p>
                    <p>追加后 · {stats([...data.rows, ...originalRows])}</p>
                    {[false, true].map((replace) => (
                      <button
                        key={String(replace)}
                        disabled={busy}
                        className={replace ? "danger" : "primary"}
                        onClick={() =>
                          run(async () => {
                            if (
                              replace &&
                              !confirm(
                                "将覆盖所有品牌，现有本机数据会被替换。确认已经备份？",
                              )
                            )
                              return;
                            const id = await restore(data, replace);
                            d.change(id);
                            d.notice("已成功导入");
                          })
                        }
                      >
                        {replace ? "替换全部数据" : "作为新品牌导入"}
                      </button>
                    ))}
                  </section>
                )}
                <details className="panel">
                  <summary>回收站 · {bins.length}</summary>
                  <p>
                    显示当前品牌的删除记录及已删除品牌。保留 30
                    天，期满后打开应用时清除。
                  </p>
                  {bins.map((r) => (
                    <div key={r.id} className="bar">
                      <b>
                        {
                          {
                            post: "稿件",
                            idea: "灵感",
                            brand: "品牌",
                            snapshot: "数据快照",
                            rule: "经验",
                            revision: "历史",
                            legacy: "旧资料",
                          }[r.kind]
                        }{" "}
                        · {r.title || r.at || r.body.slice(0, 30) || "未命名"}
                      </b>
                      <small>{day(r.deleted)}</small>
                      <button onClick={() => run(() => recycle(r.id))}>
                        恢复
                      </button>
                      <button
                        className="danger"
                        onClick={() => {
                          if (confirm("永久删除及关联数据？此操作无法撤销。"))
                            void run(() => recycle(r.id, true));
                        }}
                      >
                        永久删除
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "请先保存所有窗口里正在编辑的图片。清理所有品牌未关联的附件？",
                        )
                      )
                        void run(() =>
                          db.transaction("rw", db.docs, db.assets, gc),
                        );
                    }}
                  >
                    清理无用图片
                  </button>
                </details>
                {d.rows
                  .filter((x) => x.kind === "legacy")
                  .map((x) => (
                    <button key={x.id} onClick={() => bundle([x])}>
                      下载桌面版资料 · {x.title}
                    </button>
                  ))}
              </>
            ) : (
              <>
                <button
                  className="outline"
                  onClick={() =>
                    run(async () => {
                      await navigator.storage?.persist();
                      await refresh();
                    })
                  }
                >
                  申请持久化存储
                </button>
                <button onClick={() => d.go("数据备份")}>管理备份 →</button>
                {!!demos.length && (
                  <button
                    className="danger"
                    onClick={() => {
                      if (confirm("清除当前品牌的示例灵感？已保存的稿件保留。"))
                        void run(() => remove(demos));
                    }}
                  >
                    清除 {demos.length} 条示例灵感
                  </button>
                )}
                <div className="plugin-guide">
                  <a target="_blank" href="./extension/">
                    安装教程、版本与常见问题 ↗
                  </a>
                  <h3>浏览器插件 · 收藏与复盘</h3>
                  <p>
                    在电脑 Chrome 或 Edge
                    浏览笔记时，可选择品牌收藏图文、点赞数和收藏数。也可在笔记详情或创作服务平台点击「采集复盘数据」，到实验室核对后导入。
                  </p>
                  <a
                    className="plugin-download"
                    href="./xhs-lab-extension.zip"
                    download="小红书灵感实验室插件.zip"
                  >
                    下载浏览器插件 ↓
                  </a>
                  <ol>
                    <li>
                      解压插件，在地址栏打开 chrome://extensions 或
                      edge://extensions。
                    </li>
                    <li>
                      开启开发者模式，选择「加载已解压的扩展程序」，选中包含
                      manifest.json 的目录。
                    </li>
                    <li>
                      使用同一浏览器配置打开实验室和小红书笔记，点击工具栏插件，选择品牌后点击「收藏图文」。
                    </li>
                  </ol>
                  <small>
                    当前插件连接
                    {new URL("./", location.href).href}
                    。图片不全时请翻阅笔记后再次收藏。仅收集你有权使用的内容。
                  </small>
                </div>
                <p>
                  小红书灵感实验室 ·
                  本地优先。网站不会自动发送创作资料给模型。使用外部工具前请核对复制内容。
                </p>
              </>
            )}
          </section>
        </>
      )}
      {err && <p className="error">{err}</p>}
      {r && (
        <Dialog
          title={r.title ? "品牌资料" : "新建品牌"}
          close={() => set(null)}
        >
          <div className="stack">
            <small>品牌头像</small>
            <Images
              images={r.images}
              on={(a) => set({ ...r, images: a.slice(-1) })}
            />
            {(
              [
                ["title", "账号名称"],
                ["account", "小红书账号标识"],
                ["url", "小红书主页链接"],
                ["persona", "品牌定位"],
                ["audience", "目标读者"],
                ["field", "内容领域"],
                ["tone", "表达口吻"],
                ["time", "默认发布时间"],
              ] as const
            ).map(([k, s]) => (
              <Input
                key={k}
                label={s}
                value={r[k]}
                type={k === "time" ? "time" : "text"}
                on={(v) => set({ ...r, [k]: v })}
              />
            ))}
            <button
              className="primary"
              disabled={!r.title.trim() || !r.time || busy}
              onClick={() =>
                run(async () => {
                  const v = await put({ ...r, title: r.title.trim() });
                  set(null);
                  d.change(v.id);
                })
              }
            >
              保存并切换
            </button>
            {err && <small className="error">{err}</small>}
          </div>
        </Dialog>
      )}
    </>
  );
}
