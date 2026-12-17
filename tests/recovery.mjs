import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { unzipSync, zipSync, strToU8, strFromU8 } from "fflate";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage();
const url = process.env.URL || "http://127.0.0.1:3290/";
const nav = (s) => p.locator("aside .nav").filter({ hasText: s }).click();
const click = (s) => p.getByText(s, { exact: true }).first().click();
const read = async () => {
  p.once("dialog", (d) => d.dismiss());
  const [d] = await Promise.all([
    p.waitForEvent("download"),
    click("导出全部数据"),
  ]);
  const f = unzipSync(readFileSync(await d.path()));
  return {
    rows: ["data.json", "history/records.json"].flatMap((k) =>
      JSON.parse(strFromU8(f[k])),
    ),
    f,
  };
};
p.setDefaultTimeout(9000);
try {
  await p.goto(url);
  await click("开始使用");
  await nav("内容库");
  await click("新建内容");
  await p.getByLabel("文章标题").fill("可恢复");
  await p.locator(".tiptap").fill("测试正文 #试验");
  await p.getByText(/提取话题/).click();
  await p
    .locator(".photos input[type=file]")
    .setInputFiles("public/sample/1495474472287-4d71bcdd2085.jpg");
  await p.locator(".photos img").waitFor();
  await click("专注写作");
  await click("退出专注");
  await click("已发布");
  await p
    .getByLabel("作品链接")
    .fill("https://www.xiaohongshu.com/explore/111111111111111111111111");
  await p.getByLabel("实际发布时间").fill("2026-01-01T10:00");
  await click("确认已发布");
  await click("录入 / 复盘");
  await p.getByLabel("阅读量", { exact: true }).fill("42");
  await click("保存数据快照");
  await p.getByText("已保存数据快照").waitFor();
  await p.getByLabel("关闭").click();
  await nav("内容库");
  await click("可恢复");
  p.once("dialog", (d) => d.accept());
  await click("删除稿件");
  await nav("数据备份");
  await p.getByText(/回收站 · 1/).click();
  const removed = await read();
  assert.ok(
    removed.rows.filter((x) => x.kind !== "brand").every((x) => !!x.deleted),
  );
  await click("恢复");
  await p.getByText(/回收站 · 0/).waitFor();
  const { rows, f } = await read();
  assert.ok(rows.every((x) => !x.deleted));
  assert.ok(rows.some((x) => x.kind === "revision"));
  assert.ok(rows.some((x) => x.kind === "snapshot" && x.stats.阅读量 === 42));
  assert.ok(
    rows.some(
      (x) => x.kind === "post" && x.images.length && x.tags.includes("试验"),
    ),
  );
  console.log("Recycle, snapshots, revisions, tags, photos passed");
  const manifest = JSON.parse(strFromU8(f["manifest.json"]));
  const parts = [0, 1].map((index) => {
    const checks = Object.fromEntries(
      Object.entries(manifest.checks).filter(
        ([k]) => +k.startsWith("assets/") === index,
      ),
    );
    const files = Object.fromEntries(Object.keys(checks).map((k) => [k, f[k]]));
    files["manifest.json"] = strToU8(
      JSON.stringify({ ...manifest, checks, version: 2, index, total: 2 }),
    );
    return {
      name: index + ".zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipSync(files)),
    };
  });
  const input = p.locator("input[type=file]");
  await input.setInputFiles(parts[0]);
  await p.getByText(/请选择同一次备份/).waitFor();
  await input.setInputFiles(parts.reverse());
  await click("作为新品牌导入");
  await nav("内容库");
  await click("可恢复");
  await p.locator(".photos img").waitFor();
  console.log("Missing volume rejected, unordered volumes restored");
  await p.goto(url + "extension/");
  await p.getByText("安装与更新").waitFor();
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-420));
  throw e;
} finally {
  await b.close();
}
