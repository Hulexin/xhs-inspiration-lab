import { asset, db, make, setSetting, changed } from "./store";
const samples = [
  [
    "独处的周末，给家留白",
    "生活方式",
    "居住日记",
    "1600210492486-724fe5c67fb0",
    "把靠窗的角落清空，只留下常用的书、一盏灯和一张椅子。空间的留白，是给生活的余量。",
  ],
  [
    "值得反复用的 6 个选题思路",
    "内容运营",
    "运营手记",
    "topics",
    "从用户提问、常见误区、个人经历、具体清单、前后对比和不同视角出发，写下六个可落地的选题。",
  ],
  [
    "去山野找回生活的呼吸感",
    "旅行摄影",
    "山间来信",
    "1464822759023-fed622ff2c3b",
    "用远景交代季节与地点，在中景保留徒步者的比例，最后拍一片沾满露水的叶子。",
  ],
  [
    "一杯咖啡的杂志感拍法",
    "视觉设计",
    "光影研究所",
    "1495474472287-4d71bcdd2085",
    "侧光让咖啡的颜色更有层次，木质桌面和亚麻餐巾的质感形成对比。试着让画面边缘保持干净。",
  ],
  [
    "从日常里找到自己的表达方式",
    "内容运营",
    "写作便笺",
    "voice",
    "试着记录今天最想讲给朋友的一件事。写出当时的动作和声音，让观点从具体细节中长出来。",
  ],
  [
    "小空间改造，让工作室充满自然光",
    "生活方式",
    "空间手记",
    "1497366754035-f200968a6e72",
    "记录工位朝向、光线与植物位置的变化。",
  ],
  [
    "低成本拍摄好看的产品静物",
    "旅行摄影",
    "一格影像",
    "1516035069371-29a1b244cc32",
    "靠窗拍摄，小物件搭配一张反光白纸。",
  ],
  [
    "春日灵感配色｜自然的绿色系",
    "视觉设计",
    "一川设计",
    "palette",
    "提取森林、苔藓、石头和阳光的颜色，组合成适合自然生活类品牌的配色。",
  ],
  [
    "品牌视觉的留白练习",
    "视觉设计",
    "观察笔记",
    "1541701494587-cb58502866ab",
    "从画面里选择一个视觉重心，让色彩承担叙事。",
  ],
  [
    "把一周的灵感整理成创作日历",
    "内容运营",
    "周刊编辑",
    "1497215728101-856f4ea42174",
    "每周选出三个问题，安排调研与写作时间。",
  ],
  [
    "好内容从一个好问题开始",
    "内容运营",
    "编辑部来信",
    "question",
    "读者在哪里卡住了？需要我给出怎样的例子？",
  ],
  [
    "旅行中的街头色彩观察",
    "旅行摄影",
    "逛街计划",
    "1483985988355-763728e1935b",
    "留意沿街橱窗如何利用相邻色。",
  ],
];
function poster(name: string) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d")!;
  c.width = 800;
  c.height = name === "topics" ? 900 : 740;
  const text = (
    s: string,
    y: number,
    size: number,
    font = "sans-serif",
    left = 60,
  ) => {
    x.font = "bold " + size + "px " + font;
    x.fillText(s, left, y);
  };
  x.fillStyle =
    name === "topics"
      ? "#f5eacb"
      : name === "voice"
        ? "#cfdfea"
        : name === "palette"
          ? "#e7ecda"
          : "#efc6ae";
  x.fillRect(0, 0, 800, c.height);
  x.fillStyle = "#253a2e";
  if (name === "topics") {
    x.fillStyle = "#dd542d";
    x.beginPath();
    x.arc(695, 85, 29, 0, 7);
    x.fill();
    x.fillStyle = "#302921";
    text("CREATOR  NOTES     /     06", 94, 27);
    x.fillRect(62, 138, 673, 3);
    text("6", 530, 400, "Georgia", 42);
    text("个选题", 362, 127, "serif", 277);
    text("思路", 523, 133, "serif", 277);
    x.strokeStyle = "#dd542d";
    x.lineWidth = 13;
    x.beginPath();
    x.moveTo(271, 564);
    x.quadraticCurveTo(497, 521, 641, 555);
    x.stroke();
    text("让灵感持续发生", 712, 53);
    text("CONTENT  PLANNING                                  ↗", 838, 28);
  } else if (name === "palette") {
    text("Green Notes", 162, 93, "Georgia");
    text("春日配色指南     /     04", 246, 37);
    ["#163e32", "#659170", "#b2cb96", "#f5f1de"].forEach((col, i) => {
      x.fillStyle = col;
      x.beginPath();
      x.arc(153 + i * 163, 472, 122, 0, 7);
      x.fill();
    });
  } else {
    x.fillStyle = "#294460";
    text("“", 235, 245, "Georgia");
    text(name === "voice" ? "把生活写成" : "一个好问题，", 310, 92, "serif");
    text(
      name === "voice" ? "自己的语言。" : "胜过十个答案。",
      454,
      92,
      "serif",
    );
    x.fillRect(64, 562, 94, 5);
    text("写 作 便 笺     /     NOTES ON WRITING", 650, 28);
  }
  return new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/png"));
}
export async function initialize() {
  await db.open();
  await db.transaction("rw", db.docs, db.settings, async () => {
    if (!(await db.docs.count())) {
      await db.docs.add(make("brand", "", { title: "我的工作室" }));
      await setSetting("welcome", "1");
    }
  });
}
export async function sampleBrand() {
  const b = make("brand", "", { title: "示例工作室" });
  const items = await Promise.all(
    samples.map(async ([title, category, author, img, body], i) => {
      let images: string[] = [];
      try {
        const data = /^\d/.test(img)
          ? await (await fetch("./sample/" + img + ".jpg")).blob()
          : await poster(img);
        images = [await asset(data)];
      } catch {}
      return make("idea", b.id, {
        title,
        category,
        author,
        body,
        images,
        demo: true,
        created: new Date(Date.now() - 3600000 * (1 + i * 8)).toISOString(),
        star: [1, 4, 8].includes(i),
      });
    }),
  );
  await db.transaction("rw", db.docs, db.settings, async () => {
    await db.docs.bulkAdd([b, ...items]);
    await setSetting("current", b.id);
    await changed();
  });
  return b.id;
}
