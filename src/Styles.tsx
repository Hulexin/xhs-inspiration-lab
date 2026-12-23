import { put, download } from "./store";
import { useState, useEffect } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Download } from "lucide-react";
import catalog from "./catalog.json";
import { useDesk, Dialog, Tabs } from "./ui";
import { unzipSync } from "fflate";
type Style = (typeof catalog)[number];

function Art({ s, i = 0 }: { s: Style; i?: number }) {
  const src = s.slides[i] || s.slides[0];
  return (
    <img
      src={src}
      alt={`${s.title} · 第 ${i + 1} 页`}
      loading="lazy"
      decoding="async"
    />
  );
}

async function pack(s: Style, example = false) {
  const res = await fetch(s.zip);
  if (!res.ok) throw Error("无法读取风格包");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (example) {
    const files = unzipSync(bytes);
    const html = files[s.example];
    if (!html) throw Error("风格包中未找到可编辑示例");
    download(
      new Blob([new Uint8Array(html)], { type: "text/html;charset=utf-8" }),
      s.title + "-可编辑示例.html",
    );
    return;
  }
  download(new Blob([bytes], { type: "application/zip" }), s.id + ".zip");
}

export default function Styles({ target }: { target: string }) {
  const d = useDesk(),
    b = d.brand,
    [s, set] = useState<Style | null>(
      target
        ? catalog.find(
            (x) =>
              x.id === (d.posts.find((v) => v.id === target)?.style || b.style),
          ) || null
        : null,
    ),
    [tab, filter] = useState("全部"),
    [offset, setOffset] = useState(0),
    p = target ? d.posts.find((r) => r.id === target) : undefined;

  useEffect(() => {
    setOffset(0);
  }, [s?.id]);

  const maxOffset = s ? Math.max(0, s.slides.length - 2) : 0;

  useEffect(() => {
    if (!s) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") setOffset((v) => Math.max(0, v - 1));
      else if (e.key === "ArrowRight")
        setOffset((v) => Math.min(maxOffset, v + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s, maxOffset]);

  return (
    <>
      <div className="heading">
        <h1>图文风格库</h1>
        {target && (
          <button className="outline" onClick={() => d.go("创作", target)}>
            ← 返回稿件
          </button>
        )}
      </div>
      <Tabs
        items={["全部", "已收藏", ...new Set(catalog.map((x) => x.category))]}
        value={tab}
        on={filter}
      />
      <div className="stylegrid">
        {catalog
          .filter(
            (x) =>
              tab === "全部" ||
              tab === x.category ||
              (tab === "已收藏" && b.favorites.includes(x.id)),
          )
          .map((x) => (
            <section key={x.id} className="panel">
              <button onClick={() => set(x)}>
                <Art s={x} />
              </button>
              <div className="bar">
                <h3>{x.title}</h3>
                <div className="grow" />
                <button
                  aria-label="收藏风格"
                  onClick={() =>
                    put({
                      ...b,
                      favorites: b.favorites.includes(x.id)
                        ? b.favorites.filter((k) => k !== x.id)
                        : [...b.favorites, x.id],
                    })
                  }
                >
                  <Bookmark
                    fill={b.favorites.includes(x.id) ? "currentColor" : "none"}
                  />
                </button>
              </div>
              <small>
                3:4 · {x.category} {x.id === b.style ? " · 当前默认" : ""}
              </small>
              <div className="bar">
                <button onClick={() => set(x)}>预览</button>
                <button
                  className="soft"
                  onClick={() => (target ? set(x) : pack(x))}
                >
                  <Download />
                  下载 Skill
                </button>
              </div>
            </section>
          ))}
      </div>
      {s && (
        <Dialog wide title={s.title} close={() => set(null)}>
          <div className="style-carousel">
            <button
              className="carousel-btn"
              aria-label="上一页样式"
              disabled={offset <= 0}
              onClick={() => setOffset((v) => Math.max(0, v - 1))}
            >
              <ChevronLeft />
            </button>
            <div className="pair">
              <Art s={s} i={offset} />
              {s.slides[offset + 1] && <Art s={s} i={offset + 1} />}
            </div>
            <button
              className="carousel-btn"
              aria-label="下一页样式"
              disabled={offset >= maxOffset}
              onClick={() => setOffset((v) => Math.min(maxOffset, v + 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="slide-nav">
            <small>
              第 {offset + 1}–{Math.min(offset + 2, s.slides.length)} 页 / 共{" "}
              {s.slides.length} 页 · 1080 × 1440 · 可编辑 HTML 工作台（{s.id}）
            </small>
            <div className="slide-dots">
              {s.slides.map((_, idx) => {
                const active = idx === offset || idx === offset + 1;
                return (
                  <button
                    key={idx}
                    className={active ? "on" : ""}
                    aria-label={`查看第 ${idx + 1} 页`}
                    onClick={() => setOffset(Math.min(idx, maxOffset))}
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </button>
                );
              })}
            </div>
          </div>
          <p>{s.design}</p>
          {p && (
            <button
              className="soft"
              onClick={async () => {
                await put({ ...p, style: s.id }, true);
                d.go("创作", p.id);
              }}
            >
              应用到此稿并返回
            </button>
          )}
          <p>
            解压风格包后，将整个 Skill 目录和稿件交给自己的 Agent，依照{" "}
            <code>SKILL.md</code> 生成可编辑 HTML
            卡片工作台；也可直接打开包内示例编辑文字并导出高清 PNG / JPG。
          </p>
          <div className="actions">
            <button onClick={() => pack(s, true)}>下载可编辑 HTML</button>
            <button onClick={() => put({ ...b, style: s.id })}>
              {b.style === s.id ? "当前默认风格" : "设为默认风格"}
            </button>
            <button className="primary" onClick={() => pack(s)}>
              下载风格包
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
