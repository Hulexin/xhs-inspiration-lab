const version = document.createElement("small");
version.textContent = "v" + chrome.runtime.getManifest().version;
document.querySelector("header").append(version);
const $ = (s) => document.querySelector(s),
  statusEl = $("p"),
  save = $("#save"),
  brand = $("select");
const fail = (e) => {
  statusEl.className = "error";
  statusEl.textContent = e.message;
};
async function call(msg) {
  const r = await chrome.runtime.sendMessage(msg);
  if (!r || r.error) throw Error(r?.error || "连接中断，请重新打开插件");
  return r;
}
$("#open").onclick = () => call({ op: "open" }).catch(fail);
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!/^https:\/\/(www|creator)\.xiaohongshu\.com\//.test(tab.url || ""))
    throw Error("请打开小红书笔记或创作服务平台的笔记数据页。");
  const info = await call({ op: "init", tab: tab.id });
  $("#title").textContent = info.title;
  $("#meta").textContent = [
    info.author,
    info.total ? info.total + " 张图片" : "暂未识别到图片",
  ]
    .filter(Boolean)
    .join(" · ");
  const review = $("#review");
  if (info.creator) {
    $("#title").textContent = "笔记数据 · " + info.rows.length + " 篇";
    $("#meta").textContent =
      info.rows[0].来源 === "笔记管理"
        ? "笔记管理 · 按标题和发布时间核对"
        : "只采集当前页面已显示的内容";
    for (const r of info.rows.slice(0, 3)) {
      const item = document.createElement("div");
      const label = document.createElement("strong");
      label.textContent = r.标题 || r.笔记ID || "未命名笔记";
      const values = document.createElement("small");
      values.textContent = [
        "曝光量",
        "阅读量",
        "评论",
        "点赞",
        "收藏",
        "分享",
        "涨粉",
        "咨询",
        "转化",
      ]
        .filter((k) => r[k] != null)
        .map(
          (k) => k + " " + (r.约数?.split(",").includes(k) ? "约" : "") + r[k],
        )
        .join(" · ");
      item.append(label, values);
      $("#stats").append(item);
    }
    if (info.rows.length > 3) $("#meta").textContent += " · 仅预览前 3 篇";
    save.hidden = $("#notes").hidden = true;
  } else {
    $("#stats").textContent =
      Object.entries(info.stats)
        .map(
          ([k, v]) =>
            k +
            " " +
            (info.approx.includes(k) ? "约" : "") +
            v.toLocaleString(),
        )
        .join(" · ") || "未读到公开互动数据";
    review.disabled = !Object.keys(info.stats).length;
  }
  review.onclick = async () => {
    review.disabled = save.disabled = brand.disabled = true;
    statusEl.textContent = "正在打开实验室，请在预览中核对账号和作品…";
    try {
      await call({
        op: "review",
        tab: tab.id,
        brand: brand.value,
        url: info.url,
        rows: info.rows,
      });
      statusEl.textContent = "请在实验室中确认导入。";
    } catch (e) {
      fail(e);
    } finally {
      review.disabled = save.disabled = brand.disabled = false;
    }
  };
  const remembered = localStorage.getItem("lastBrand");
  const current = info.brands.some((b) => b.id === remembered)
    ? remembered
    : info.current;
  brand.onchange = () => localStorage.setItem("lastBrand", brand.value);
  chrome.runtime.onMessage.addListener((m) => {
    if (m.progress && m.tab === tab.id)
      statusEl.textContent = "图片处理进度 " + m.progress;
  });
  for (const b of info.brands)
    brand.add(
      new Option(
        b.title + (b.account ? " · " + b.account : ""),
        b.id,
        false,
        b.id === current,
      ),
    );
  $("main").hidden = false;
  statusEl.textContent =
    "已连接 · " +
    (info.creator
      ? "请确认登录账号。复盘数据需在实验室预览后确认导入。"
      : "重复收藏可更新互动数。曝光与阅读请从创作后台采集。");
  save.onclick = async () => {
    review.disabled = brand.disabled = save.disabled = true;
    statusEl.className = "";
    statusEl.textContent = "正在保存图文，请保持实验室页面打开…";
    try {
      const r = await call({
        op: "save",
        tab: tab.id,
        desk: info.desk,
        category: $("#category").value.trim(),
        tags: $("#tags").value.trim(),
        why: $("#why").value.trim(),
        url: info.url,
        brand: brand.value,
      });
      localStorage.setItem("lastBrand", brand.value);
      for (const el of document.querySelectorAll(
        "#notes input,#notes textarea",
      ))
        el.value = "";
      statusEl.textContent =
        (r.duplicate ? "已收藏过，新增 " + r.added + " 张图片" : "已收藏") +
        " · " +
        brand.selectedOptions[0].text +
        " · 共 " +
        r.count +
        " 张图片。" +
        (r.missed
          ? r.missed + " 张未保存，请翻阅原图后再试。"
          : !r.count
            ? "未保存图片，可在灵感详情中补图。"
            : "");
    } catch (e) {
      fail(e);
    } finally {
      review.disabled = !Object.keys(info.stats).length;
      save.disabled = brand.disabled = false;
    }
  };
}
init().catch(fail);
