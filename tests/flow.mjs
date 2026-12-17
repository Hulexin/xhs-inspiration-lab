import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { unzipSync, zipSync, strToU8 as enc, strFromU8 as dec } from "fflate";

const b = await chromium.launch({ executablePath: process.env.CHROME });
const url = process.env.URL || "http://127.0.0.1:3290/";
const p = await b.newPage({ viewport: { width: 1380, height: 930 } });
const errs = [];
const collect = (page) => {
  page.on("pageerror", (e) => {
    errs.push(e.message);
    console.log(e.message);
  });
  page.on("request", (r) => {
    if (
      !r.url().startsWith(url) &&
      !r.url().startsWith("blob:") &&
      !r.url().startsWith("data:") &&
      !r.url().startsWith("file:")
    )
      errs.push("外部请求 " + r.url().slice(0, 45));
  });
};
collect(p);
p.on("requestfailed", (r) =>
  console.log("requestfailed", r.url(), r.failure()),
);
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 300));
});
p.setDefaultTimeout(4500);
const text = (s) => p.getByText(s, { exact: true }).first(),
  click = (s) => text(s).click(),
  fill = (k, v) => p.getByLabel(k, { exact: true }).first().fill(v),
  wait = (s) => text(s).waitFor(),
  nav = (s) => p.locator("aside .nav").filter({ hasText: s }).click();
const dialog = p.locator("dialog");
async function file(fn) {
  const [dl] = await Promise.all([p.waitForEvent("download"), fn()]);
  return readFileSync(await dl.path());
}
const upload = (loc, name, buffer) =>
  loc.setInputFiles({
    name,
    mimeType: "application/zip",
    buffer: Buffer.from(buffer),
  });
try {
  await p.route("**/__desk_read", (route) =>
    route.fulfill({ status: 422, json: { error: "小红书要求登录或验证" } }),
  );
  await p.goto(url);
  await click("体验示例");
  await p.locator("article.idea").first().waitFor();
  assert.equal(await p.locator(".idea").count(), 12);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await fill(
    "快速收集",
    "https://www.xiaohongshu.com/explore/123456789012345678901234?source=test",
  );
  await p.getByLabel("快速收集").press("Enter");
  await click("待补充标题");
  await fill("灵感标题", "第一条灵感");
  await fill("我有什么不同的看法？", "亲手验证");
  await dialog
    .locator("input[type=file]")
    .setInputFiles("public/sample/1495474472287-4d71bcdd2085.jpg");
  await dialog.locator(".photos img").waitFor();
  await click("保存灵感");
  await click("第一条灵感");
  const idea = unzipSync(await file(() => click("导出图文")));
  assert.ok(idea["图片/01.jpg"]);
  assert.match(dec(idea["我的思考.txt"]), /亲手验证/);
  await dialog.getByText("开始创作").click();
  await fill("文章标题", "测试成稿");
  await p.locator(".tiptap").fill("只写一句也保存");
  await p.getByText(/已自动保存/).waitFor();
  await p.reload();
  await nav("内容库");
  await click("测试成稿");
  await wait("只写一句也保存");
  await click("待发布");
  await click("确认待发布");
  await click("安排发布");
  await click("确认排期");
  await wait("已安排发布时间");
  await nav("内容库");
  await click("测试成稿");
  await click("已发布");
  await fill(
    "作品链接",
    "https://www.xiaohongshu.com/explore/111111111111111111111111",
  );
  await fill("实际发布时间", "2026-01-01T16:30");
  await click("确认已发布");
  await click("录入 / 复盘");
  await fill("采集时间", "2026-01-02T16:30");
  await fill("阅读量", "100");
  await fill("收藏", "12");
  await click("保存数据快照");
  await wait("已保存数据快照");
  await fill("什么经验值得重复使用？", "用一张表讲清楚");
  await click("保存并采纳经验");
  await wait("收藏率 12%");
  await click("导入数据");
  await fill("粘贴表格", "账号\t标题\t阅读量\n错误账号\t测试成稿\t166");
  await click("预览匹配");
  await dialog.getByText(/账号与当前品牌不符/).waitFor();
  const sheet = "标题\t阅读量\t采集时间\n测试成稿\t180\t2026-05-01T09:00";
  await dialog.locator("textarea").fill(sheet);
  await click("预览匹配");
  await p.getByLabel("匹配稿件").selectOption({ index: 1 });
  await click("确认导入");
  await dialog.waitFor({ state: "hidden" });
  await click("导入数据");
  await upload(
    dialog.locator("input[type=file]"),
    "data.csv",
    Buffer.from("标题,收藏,采集时间\n测试成稿,8,2026-06-01T10:00"),
  );
  await p.getByLabel("匹配稿件").selectOption({ index: 1 });
  await click("确认导入");
  await dialog.waitFor({ state: "hidden" });
  await click("导入数据");
  await fill("粘贴表格", sheet);
  await click("预览匹配");
  await p.getByLabel("匹配稿件").selectOption({ index: 1 });
  await click("确认导入");
  await dialog.waitFor({ state: "hidden" });
  await wait("收藏率 —");
  await nav("内容库");
  await click("新建内容");
  await fill("文章标题", "测试成稿");
  await click("已发布");
  await fill(
    "作品链接",
    "https://www.xiaohongshu.com/explore/222222222222222222222222",
  );
  await fill("实际发布时间", "2026-01-02T16:30");
  await click("确认已发布");
  await click("导入数据");
  await fill("粘贴表格", sheet);
  await click("预览匹配");
  assert.equal(await p.getByLabel("匹配稿件").inputValue(), "");
  assert.equal(
    await p.getByText("确认导入", { exact: true }).isDisabled(),
    true,
  );
  await dialog.getByLabel("关闭").click();
  await click("导入数据");
  const csv =
    "标题,作品链接,阅读量,采集时间\n测试成稿,https://www.xiaohongshu.com/explore/222222222222222222222222,321,2026-01-03T10:00";
  await upload(
    dialog.locator("input[type=file]"),
    "stats.csv",
    Buffer.from(csv),
  );
  await dialog.getByText(/按 ID 匹配/).waitFor();
  await click("确认导入");
  await dialog.waitFor({ state: "hidden" });
  await wait("阅读量 321");
  console.log("same-title suggestions and CSV ID matching passed");
  await nav("品牌管理");
  await click("＋ 新建品牌");
  await fill("账号名称", "品牌二");
  await click("保存并切换");
  await p.locator(".wall").waitFor({ state: "attached" });
  assert.equal(await p.locator(".idea").count(), 0);
  await fill(
    "快速收集",
    "https://www.xiaohongshu.com/explore/123456789012345678901234",
  );
  await p.getByLabel("快速收集").press("Enter");
  await wait("待补充标题");
  await nav("数据备份");
  const single = unzipSync(await file(() => click("导出当前品牌")));
  assert.equal(JSON.parse(dec(single["data.json"])).length, 2);
  p.once("dialog", (d) => d.dismiss());
  const raw = await file(() => click("导出全部数据"));
  await p.getByText(/上次确认整库备份 暂无/).waitFor();
  const f = unzipSync(raw);
  const rows = JSON.parse(dec(f["data.json"]));
  assert.equal(rows.filter((x) => x.kind === "snapshot").length, 4);
  console.log("writing, scheduling, metrics, backup passed");
  const other = await b.newPage({ viewport: { width: 390, height: 844 } });
  collect(other);
  other.setDefaultTimeout(5000);
  await other.goto(url);
  await other.getByText("开始使用", { exact: true }).click();
  await other.locator(".mobile").click();
  await other.locator(".nav").filter({ hasText: "数据备份" }).click();
  const load = (buf) =>
    upload(other.locator("input[type=file]"), "desk.zip", buf);
  await load(raw);
  await other.getByText("作为新品牌导入").click();
  await other.getByText("已成功导入").waitFor();
  await other.locator(".mobile").click();
  await other.locator(".brand").click();
  await other.locator(".dropdown").getByText("示例工作室（导入）").click();
  await other.getByText("第一条灵感").click();
  await other.locator(".photos img").waitFor();
  await other.getByLabel("关闭").click();
  await other.locator(".mobile").click();
  await other.locator(".nav").filter({ hasText: "数据备份" }).click();
  await load(zipSync({ ...f, "data.json": enc("[]") }));
  await other.locator(".error").waitFor();
  const desktop = {
    format: 1,
    rows: [
      { id: "initial", kind: "brand", name: "旧账号" },
      {
        id: "post",
        kind: "post",
        brand: "initial",
        title: "旧笔记",
        body: "<p>旧内容</p>",
        status: "成稿",
        pages: ["<html></html>"],
      },
    ],
    history: [],
  };
  await load(zipSync({ "desk.json": enc(JSON.stringify(desktop)) }));
  other.once("dialog", (d) => d.accept());
  await other.getByText("替换全部数据").click();
  await other.locator(".wall").waitFor({ state: "attached" });
  await other.locator(".mobile").click();
  await other.locator(".nav").filter({ hasText: "内容库" }).click();
  await other.getByText("旧笔记").waitFor();
  console.log("mobile, migration, damaged backup passed");
  await nav("图文风格库");
  const style = unzipSync(await file(() => click("下载 Skill")));
  const html = dec(style["examples/可编辑示例.html"]);
  const art = await b.newPage();
  collect(art);
  art.setDefaultTimeout(4000);
  await art.setContent(html);
  await art.locator("canvas").first().waitFor();
  await art.locator("textarea").first().fill("我的标题");
  const [dl] = await Promise.all([
    art.waitForEvent("download"),
    art.getByText("下载 PNG").first().click(),
  ]);
  assert.equal(readFileSync(await dl.path()).readUInt32BE(16), 1080);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload();
  await p.locator(".wall").waitFor({ state: "attached" });
  await nav("数据复盘");
  await wait("按发布日期看表现");
  console.log("offline and standalone HTML passed");
  await nav("内容库");
  await click("新建内容");
  await p.locator(".tiptap").waitFor();
  await p.evaluate(() => {
    const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "docs")
        throw new DOMException("quota", "QuotaExceededError");
      return orig.apply(this, args);
    };
  });
  await fill("文章标题", "紧急文稿");
  await wait("紧急导出当前稿件");
  const rescue = JSON.parse(
    (await file(() => click("紧急导出当前稿件")))
      .toString()
      .replace(/^\ufeff/, ""),
  );
  assert.equal(rescue.title, "紧急文稿");
  console.log("quota failure and emergency save passed");
  assert.deepEqual(errs, []);
} catch (e) {
  console.log(
    await p
      .locator("body")
      .innerText()
      .then((v) => v.slice(-440)),
  );
  throw e;
} finally {
  await b.close();
}
