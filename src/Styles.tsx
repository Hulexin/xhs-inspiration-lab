import { postTitle } from "./store";
import { useState, useEffect, useRef } from "react";
import { Bookmark, Download } from "lucide-react";
import catalog from "./catalog.json";
import { useDesk, Dialog, Tabs } from "./ui";
import { put, plain } from "./store";
import { zip } from "./archive";
import { strToU8 as enc } from "fflate";
type Style = (typeof catalog)[number];
function draw(
  c: HTMLCanvasElement,
  t: Style,
  title: string,
  sub: string,
  i: number,
) {
  const x = c.getContext("2d")!;
  c.width = 1080;
  c.height = 1440;
  x.fillStyle = t.paper;
  x.fillRect(0, 0, 1080, 1440);
  x.fillStyle = t.color;
  x.font = "bold 34px sans-serif";
  x.fillText(t.label, 76, 110);
  x.fillRect(76, 159, 928, 3);
  x.fillRect(76, 1290, 928, 3);
  x.fillStyle = t.accent;
  x.font = "bold 39px Georgia";
  x.fillText("0" + (i + 1) + " / 02", 840, 110);
  if (!i && t.id === "blue-cards") {
    x.fillStyle = "#fff";
    x.fillRect(40, 226, 1000, 980);
    x.fillStyle = t.accent;
    x.fillRect(80, 268, 240, 68);
    x.fillStyle = "#fff";
    x.font = "bold 32px sans-serif";
    x.fillText("STEP   /   01", 104, 314);
    x.fillStyle = t.accent;
    x.font = "bold 154px sans-serif";
    x.fillText("↗", 815, 425);
  } else if (!i && t.id === "bold") {
    x.fillStyle = t.accent;
    x.font = "bold 54px sans-serif";
    x.fillText("★   ★   ★", 76, 357);
    x.lineWidth = 5;
    x.strokeStyle = t.accent;
    x.strokeRect(48, 460, 980, 380);
  } else if (!i && t.id === "list") {
    for (let n = 0; n < 3; n++) {
      x.strokeStyle = t.accent;
      x.lineWidth = 6;
      x.strokeRect(86 + n * 142, 260, 90, 90);
      x.font = "bold 88px sans-serif";
      x.fillText("✓", 95 + n * 142, 332);
    }
  } else if (!i && t.id === "case") {
    x.fillStyle = t.accent;
    for (let n = 0; n < 6; n++)
      x.fillRect(80 + 150 * n, 421 - 34 * n, 126, 40 + 34 * n);
  } else if (!i) {
    x.beginPath();
    x.arc(900, 355, 98, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = t.paper;
    x.font = "bold 125px serif";
    x.fillText("✳", 838, 395);
  }
  function write(s: string, y: number, size: number, w: number, font: string) {
    x.font = font;
    let l = "";
    for (const a of s + "\n") {
      if (a === "\n" || x.measureText(l + a).width > w) {
        x.fillText(l, 76, y);
        y += size;
        l = "";
      }
      if (a !== "\n") l += a;
    }
    return y;
  }
  x.fillStyle = t.color;
  const end = write(
    title,
    i ? 390 : 620,
    i ? 112 : 172,
    925,
    "bold " +
      (i ? 90 : t.id === "bold" ? 165 : 138) +
      "px " +
      (t.id === "editorial" ? "serif" : "sans-serif"),
  );
  x.fillStyle = t.accent;
  x.fillRect(76, end - 64, 145, 15);
  x.fillStyle = t.color;
  const bottom = write(sub, end + 62, 75, 920, "47px sans-serif");
  x.font = "bold 26px sans-serif";
  x.fillText("MEDIA DESK      /      " + t.title, 76, 1360);
  return bottom < 1345;
}
const inner = [
  "01   从细节开始",
  "记下当时看到的场景。\n\n02   写出自己的判断\n说清楚为什么这样想。\n\n03   给出一个行动\n让读者知道从哪里开始。",
];
function Art({ s, i = 0 }: { s: Style; i?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    draw(ref.current!, s, i ? inner[0] : s.heading, i ? inner[1] : s.sub, i);
  }, [s, i]);
  return <canvas ref={ref} />;
}
async function pack(s: Style, post: string, example = false) {
  const f: Record<string, Uint8Array> = {};
  for (const i of [0, 1]) {
    const c = document.createElement("canvas");
    draw(c, s, i ? inner[0] : s.heading, i ? inner[1] : s.sub, i);
    const b = await new Promise<Blob>((ok) => c.toBlob((t) => ok(t!)));
    f["preview/" + (i ? "content" : "cover") + ".png"] = new Uint8Array(
      await b.arrayBuffer(),
    );
  }
  f["SKILL.md"] = enc(
    [
      "---",
      "name: " + s.id,
      "description: 将用户授权的文章排版为" +
        s.title +
        "，生成可编辑的本地 HTML。",
      "---",
      s.design,
      "参考 preview 中的两页和 references/palette.json。画布为 1080 × 1440。保留原文事实、观点和来源，禁止杜撰案例。",
      "根据文稿规划封面、内容和总结页，逐页保存标题和正文，超长内容拆页。交付单个离线 HTML，文字可编辑，每页可导出原尺寸 PNG。不得引用远程脚本或上传数据。可参照 examples/可编辑示例.html 的绘制和导出实现。",
    ].join("\n"),
  );
  f["README.md"] = enc(
    "解压后，把此目录和自己的稿件交给 Agent，要求按 SKILL.md 生成 HTML。可直接打开 examples/可编辑示例.html 手动试排，每页点下载 PNG。使用系统字体，无外部资源。",
  );
  f["references/palette.json"] = enc(JSON.stringify(s, null, 2));
  f["fonts/README.txt"] = enc("使用设备系统字体。");
  f["assets/README.txt"] = enc("未附第三方素材。");
  if (post) f["文稿.txt"] = enc(post);
  f["examples/可编辑示例.html"] = enc(
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${s.title}</title><style>body{background:#eef0ec;font:17px sans-serif;max-width:820px;margin:auto}section{display:flex;flex-wrap:wrap;gap:24px;margin:30px 0}canvas{width:360px;max-width:100%}textarea{display:block;width:300px;padding:12px;margin:15px 0;font:inherit}button{padding:12px}</style><body><h2>${s.title} · 可编辑示例</h2><script>const paint=(${draw.toString()}),t=${JSON.stringify(s)};[[t.heading,t.sub],${JSON.stringify(inner)}].forEach(([h,b],i)=>{const el=document.createElement('section');el.innerHTML='<canvas></canvas><div>标题<textarea rows="3"></textarea>正文<textarea rows="9"></textarea><button>下载 PNG</button></div>';document.body.append(el);const c=el.querySelector('canvas'),[a,z]=el.querySelectorAll('textarea'),btn=el.querySelector('button');a.value=h;z.value=b;function render(){btn.disabled=!paint(c,t,a.value,z.value,i);btn.textContent=btn.disabled?'内容溢出，请缩短文字':'下载 PNG'}render();el.oninput=render;btn.onclick=()=>{let link=document.createElement('a');link.href=c.toDataURL();link.download='0'+(i+1)+'.png';link.click()}})</script></body></html>`,
  );
  if (example) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([new Uint8Array(f["examples/可编辑示例.html"])], {
        type: "text/html",
      }),
    );
    link.download = s.title + ".html";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return;
  }
  await zip(f, s.id);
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
    [id, select] = useState(target),
    p = d.posts.find((r) => r.id === id);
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
                  onClick={() => (target ? set(x) : pack(x, ""))}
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
          <div className="pair">
            <Art s={s} />
            <Art s={s} i={1} />
          </div>
          <p>{s.design}</p>
          <small>左为封面，右为内页 · 1080 × 1440 · 系统字体</small>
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
            解压风格包后，将文件夹和稿件交给自己的
            Agent，要求依照设计规范生成可编辑
            HTML。也可直接打开包内示例编辑文字、下载图片，回到稿件添加发布图片。
          </p>
          <select value={id} onChange={(e) => select(e.target.value)}>
            <option value="">不附带稿件</option>
            {d.posts.map((v) => (
              <option key={v.id} value={v.id}>
                {postTitle(v) || "未命名"}
              </option>
            ))}
          </select>
          <div className="actions">
            <button onClick={() => pack(s, "", true)}>下载可编辑 HTML</button>
            <button onClick={() => put({ ...b, style: s.id })}>
              {b.style === s.id ? "当前默认风格" : "设为默认风格"}
            </button>
            <button
              className="primary"
              onClick={() =>
                pack(s, p ? [p.title, plain(p.body), p.tags].join("\n\n") : "")
              }
            >
              下载风格包
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
