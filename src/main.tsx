import { postTitle } from "./store";
import "./extension";
import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { liveQuery } from "dexie";
import {
  Github,
  ArrowUpRight,
  Layers3,
  Files,
  CalendarDays,
  ChartNoAxesCombined,
  Palette,
  Settings,
  Database,
  Users,
  Search,
  ChevronDown,
  Plus,
  Check,
  Menu,
  Sun,
  Moon,
  Puzzle,
  HardDrive,
  ChevronRight,
  LayoutGrid,
  BookOpen,
} from "lucide-react";
import { db, Row, put, make, saveError, getSetting, setSetting } from "./store";
import { C, Pic, Desk } from "./ui";
import { expireTrash } from "./store";
import { initialize, sampleBrand } from "./demo";
import { Wall, Idea } from "./Wall";
import { Library, Writer } from "./Writing";
import { BeginnerGuide } from "./BeginnerGuide";
import { Manage } from "./Manage";
import "./style.css";
import "./lab.css";
const chapters = [
  "INSPIRATION",
  "LIBRARY",
  "SCHEDULE",
  "ANALYTICS",
  "STYLES",
  "BRANDS",
  "BACKUP",
  "SETTINGS",
];
function ThemeButton() {
  const [dark, setDark] = useState(
    () => document.documentElement.dataset.theme === "dark",
  );
  const label = dark ? "切换到浅色模式" : "切换到深色模式";
  return (
    <button
      className="theme-toggle"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        document
          .querySelector('meta[name="theme-color"]')
          ?.setAttribute("content", dark ? "#ffffff" : "#060608");
        setDark(!dark);
        try {
          localStorage.setItem("lab-theme", next);
        } catch {}
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
const Schedule = lazy(() => import("./Schedule")),
  Reviews = lazy(() => import("./Reviews")),
  Styles = lazy(() => import("./Styles"));
const nav = [
  ["灵感墙", LayoutGrid],
  ["内容库", Files],
  ["发布排期", CalendarDays],
  ["数据复盘", ChartNoAxesCombined],
  ["图文风格库", Palette],
  ["品牌管理", Users],
  ["数据备份", Database],
  ["设置", Settings],
] as const;
function App() {
  const [all, data] = useState<Row[]>([]),
    [id, brandId] = useState(""),
    [page, route] = useState("灵感墙"),
    [target, focus] = useState(""),
    [modal, edit] = useState<Row | null>(null),
    [msg, toast] = useState(""),
    [q, search] = useState(""),
    [menu, toggle] = useState(false),
    [side, show] = useState(false),
    [due, remind] = useState(false),
    [error, fail] = useState("");
  const [guide, setGuide] = useState(false);
  const [loaded, loose] = useState("");
  const [welcome, welcomeSet] = useState(false),
    [starting, start] = useState(false);
  const [incoming, receive] = useState<string[][]>();
  useEffect(() => {
    if (location.hash !== "#review" || !all.length) return;
    function onReview(e: Event) {
      const { brand, rows } = (
        e as CustomEvent<{
          brand: string;
          rows: Record<string, string | number>[];
        }>
      ).detail;
      if (!all.some((r) => r.kind === "brand" && r.id === brand)) return;
      const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
      brandId(brand);
      receive([
        keys,
        ...rows.map((row) => keys.map((k) => String(row[k] ?? ""))),
      ]);
      go("数据复盘");
      history.replaceState(null, "", location.pathname);
      e.preventDefault();
    }
    window.addEventListener("lab-review", onReview);
    return () => window.removeEventListener("lab-review", onReview);
  }, [all]);
  const flush = useRef<null | (() => Promise<{ row: Row; error: string }>)>(
    null,
  );
  useEffect(() => {
    initialize()
      .then(expireTrash)
      .catch((e) => fail(saveError(e)));
  }, []);
  const timer = useRef<number>(0),
    input = useRef<HTMLInputElement>(null);
  function notice(s: string) {
    toast(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => toast(""), 4600);
  }
  useEffect(() => {
    const sub = liveQuery(async () => {
      const brands = await db.docs
        .where("kind")
        .equals("brand")
        .filter((b) => !b.deleted)
        .toArray();
      const pref = await getSetting("current");
      const brand =
        brands.find((b) => b.id === id)?.id ||
        brands.find((b) => b.id === pref)?.id ||
        brands[0]?.id ||
        "";
      const [keys, history] = await Promise.all([
        db.docs.where("brand").equals(brand).primaryKeys(),
        db.docs.where("kind").equals("revision").primaryKeys(),
      ]);
      const ignored = new Set(history);
      const content = (
        await db.docs.bulkGet(keys.filter((k) => !ignored.has(k)))
      ).filter(
        (r): r is Row =>
          !!r && r.brand === brand && r.kind !== "brand" && !r.deleted,
      );
      return {
        rows: [...brands, ...content],
        brand,
        welcome: !!(await getSetting("welcome")),
        dirty: await getSetting("dirty"),
      };
    }).subscribe({
      next: (v) => {
        data(v.rows);
        welcomeSet(v.welcome);
        loose(v.brand);
        brandId((prev) =>
          v.rows.some((r) => r.id === prev && r.kind === "brand")
            ? prev
            : v.rows.some((r) => r.kind === "brand" && r.id === v.brand)
              ? v.brand
              : "",
        );
        remind(!!v.dirty && Date.now() - Date.parse(v.dirty) > 604800000);
      },
      error: (e) => fail(saveError(e)),
    });

    const updated = () => notice("新版已准备好，请等自动保存完成后刷新页面。");
    const sw = navigator.serviceWorker;
    if (sw?.controller) sw.addEventListener("controllerchange", updated);
    const reject = (e: PromiseRejectionEvent) => {
      notice(saveError(e.reason));
      e.preventDefault();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggle(false);
        show(false);
      }
      if (e.key === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    addEventListener("unhandledrejection", reject);
    addEventListener("keydown", key);
    return () => {
      sub.unsubscribe();
      sw?.removeEventListener("controllerchange", updated);
      removeEventListener("unhandledrejection", reject);
      removeEventListener("keydown", key);
    };
  }, [id]);
  const brands = all.filter((x) => x.kind === "brand"),
    brand = id ? brands.find((b) => b.id === id) : brands[0];
  if (!brand || loaded !== brand.id)
    return <div className="empty">{error || "正在打开本地资料库…"}</div>;
  if (welcome && location.hash !== "#review")
    return (
      <main className="intro">
        <article className="panel stack">
          <img src="./k-192.png" width="50" />
          <small>01 / XHS INSPIRATION LAB</small>
          <h1>
            小红书灵感实验室<span>．</span>
          </h1>
          <p>收藏灵感，形成观点，创作值得发布的内容。</p>
          <p>
            资料只保存在当前浏览器。清理网站数据或更换设备前，请先导出备份。
          </p>
          <div className="bar">
            {["开始使用", "体验示例", "导入备份"].map((v, i) => (
              <button
                key={v}
                className={i ? "outline" : "primary"}
                disabled={starting}
                onClick={async () => {
                  start(true);
                  try {
                    if (i === 1) brandId(await sampleBrand());
                    if (i === 2) route("数据备份");
                    await setSetting("welcome", "");
                  } catch (e) {
                    fail(saveError(e));
                  } finally {
                    start(false);
                  }
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <a href="./extension/" target="_blank">
            了解如何一键收藏图文 ↗
          </a>
          {error}
        </article>
      </main>
    );
  const rows = all.filter((r) => r.brand === brand.id),
    ideas = rows
      .filter((r) => r.kind === "idea")
      .sort((a, b) => b.created.localeCompare(a.created)),
    posts = rows
      .filter((r) => r.kind === "post")
      .sort((a, b) => b.updated.localeCompare(a.updated));
  async function go(s: string, t = "", nextBrand?: string) {
    if (flush.current) {
      const result = await flush.current();
      if (result.error) {
        notice(result.error);
        return;
      }
      const saved = result.row;
      data((old) =>
        old.map((x) => (x.id === saved.id && x.rev < saved.rev ? saved : x)),
      );
    }
    if (nextBrand) {
      brandId(nextBrand);
      void setSetting("current", nextBrand);
    }
    toggle(false);
    show(false);
    route(s);
    focus(t);
    search("");
    edit(null);
    window.scrollTo(0, 0);
  }
  function change(v: string) {
    void go("灵感墙", "", v);
  }
  const d: Desk = {
    brand,
    brands,
    rows,
    ideas,
    posts,
    search: q.trim().toLowerCase(),
    go,
    change,
    edit,
    notice,
    write: async (refs) => {
      const r = await put(make("post", brand.id, { refs }));
      data((old) => (old.some((o) => o.id === r.id) ? old : [r, ...old]));
      go("创作", r.id);
    },
  };
  const current = posts.find((p) => p.id === target);
  const index = nav.findIndex(([s]) => s === page);
  const counts = [
    0,
    posts.filter((x) => x.status === "draft").length,
    posts.filter((x) => x.status === "ready").length,
    posts.filter(
      (x) =>
        x.status === "published" &&
        !rows.some((y) => y.kind === "snapshot" && y.parent === x.id),
    ).length,
    0,
    0,
    due ? "!" : 0,
  ];
  return (
    <C.Provider value={d}>
      <div className="app">
        {(menu || side) && (
          <div
            className="mask"
            onClick={() => {
              toggle(false);
              show(false);
            }}
          />
        )}
        <aside className={side ? "shown" : ""}>
          <div className="logo">
            <img src="./k-192.png" alt="" />
            <div>
              小红书灵感实验室<small>XHS INSPIRATION LAB</small>
            </div>
          </div>
          <button className="brand" onClick={() => toggle(!menu)}>
            <span className="avatar">
              {brand.images.length ? (
                <Pic id={brand.images[0]} />
              ) : (
                brand.title.charAt(0)
              )}
            </span>
            <strong>{brand.title}</strong>
            <ChevronDown />
          </button>
          {menu && (
            <div className="dropdown">
              {brands.map((b) => (
                <button key={b.id} onClick={() => change(b.id)}>
                  {b.title}
                  {brand.id === b.id && <Check />}
                </button>
              ))}
              <button onClick={() => go("品牌管理")}>
                管理品牌
                <ChevronRight />
              </button>
            </div>
          )}
          <div className="navgroup">WORKSPACE</div>
          {nav.map(([s, Icon], i) => (
            <div key={s} className={i === 5 ? "lower" : ""}>
              {i === 4 && <div className="navgroup">RESOURCES</div>}
              <button
                className={
                  "nav " +
                  (s === page || (page === "创作" && i === 1) ? "active" : "")
                }
                onClick={() => go(s)}
              >
                <Icon />
                {s}
                {!!counts[i] && <small>{counts[i]}</small>}
              </button>
            </div>
          ))}
          <a
            className="btn nav repo-link"
            href="https://github.com/Hulexin/xhs-inspiration-lab"
            target="_blank"
            rel="noopener noreferrer"
            title="在新标签页打开 GitHub"
          >
            <Github aria-hidden="true" />
            GitHub
            <ArrowUpRight aria-hidden="true" />
          </a>
          <button className="local" onClick={() => go("数据备份")}>
            <HardDrive />
            {due ? "建议备份数据" : "数据保存在本机"}
            <i />
          </button>
        </aside>
        <main key={brand.id}>
          <header className="top">
            <button
              aria-label="打开导航"
              className="mobile"
              onClick={() => show(true)}
            >
              <Menu />
            </button>
            <div className="crumb">
              <span>{brand.title}</span>
              <ChevronRight />
              {page}
            </div>
            <div className="grow" />
            <label className="search">
              <Search />
              <input
                ref={input}
                value={q}
                onChange={(e) => search(e.target.value)}
                placeholder="搜索灵感、内容…"
                onKeyDown={(e) => {
                  if (e.key === "Escape") search("");
                }}
              />
              <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>
            </label>
            <button
              className="ext-help"
              aria-label="新手引导"
              aria-haspopup="dialog"
              title="新手引导"
              onClick={() => setGuide(true)}
            >
              <BookOpen />
              新手引导
            </button>
            <button
              className="ext-help"
              aria-label="安装收藏插件"
              title="安装收藏插件"
              onClick={() => go("设置")}
            >
              <Puzzle />
              安装收藏插件
            </button>
            <ThemeButton />
            <button
              className="primary"
              aria-label="快速收藏"
              title="快速收藏"
              onClick={() => edit(make("idea", brand.id))}
            >
              <Plus />
              快速收藏
            </button>
            {q && (
              <div className="results">
                <small>当前品牌的搜索结果</small>
                {[...ideas, ...posts]
                  .filter((x) =>
                    [
                      x.title,
                      x.body,
                      x.tags,
                      x.author,
                      x.point,
                      x.why,
                      x.category,
                    ]
                      .join("")
                      .toLowerCase()
                      .includes(d.search),
                  )
                  .slice(0, 10)
                  .map((x) => (
                    <button
                      key={x.id}
                      onClick={() => {
                        search("");
                        x.kind === "idea" ? edit(x) : go("创作", x.id);
                      }}
                    >
                      {x.kind === "idea" ? <Layers3 /> : <BookOpen />}
                      {x.kind === "idea"
                        ? x.title
                        : postTitle(x) || "未命名稿件"}
                    </button>
                  ))}
                <button onClick={() => search("")}>清除搜索</button>
              </div>
            )}
          </header>
          <div
            className="workspace"
            key={page}
            data-chapter={index === -1 ? "EDITOR" : chapters[index]}
          >
            {index > 0 && (
              <div className="chapter" aria-hidden="true">
                0{index + 1} / {chapters[index]}
              </div>
            )}
            {due && page !== "数据备份" && (
              <button className="warn" onClick={() => go("数据备份")}>
                有更改超过 7 天未备份，立即备份 →
              </button>
            )}
            <Suspense fallback={<div className="empty">载入中…</div>}>
              {page === "灵感墙" ? (
                <Wall key={brand.id} />
              ) : page === "内容库" ? (
                <Library />
              ) : page === "创作" && current ? (
                <Writer key={current.id} initial={current} flush={flush} />
              ) : page === "发布排期" ? (
                <Schedule target={target} />
              ) : page === "数据复盘" ? (
                <Reviews
                  target={target}
                  incoming={incoming}
                  clear={() => receive(undefined)}
                />
              ) : page === "图文风格库" ? (
                <Styles target={target} />
              ) : (
                <Manage key={brand.id + page} page={page} />
              )}
            </Suspense>
          </div>
        </main>
        {guide && <BeginnerGuide close={() => setGuide(false)} go={go} />}
        {modal && <Idea key={modal.id} initial={modal} />}
        {msg && (
          <div className="toast" role="status">
            {msg}
          </div>
        )}
      </div>
    </C.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.error);
