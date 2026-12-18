import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const p = await browser.newPage({
  viewport: { width: 1430, height: 900 },
  colorScheme: "light",
  serviceWorkers: "block",
});
p.setDefaultTimeout(5000);
const errors = [];
p.on("pageerror", (err) => errors.push(err.message));
const snap = async (name) => {
  await p.evaluate(() => document.fonts.ready);
  if (process.env.SHOTS)
    await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  if (overflow > 1) errors.push(name + " overflow " + overflow);
};
try {
  await p.goto(process.env.URL || "http://127.0.0.1:3290/");
  await p.getByText("开始使用", { exact: true }).waitFor();
  await p.setViewportSize({ width: 320, height: 720 });
  await snap("intro");
  await p.setViewportSize({ width: 1430, height: 900 });
  await p.getByText("体验示例", { exact: true }).click();
  await p.locator(".idea img").first().waitFor();
  const guide = p.getByRole("button", { name: "新手引导" });
  const plugin = p.getByRole("button", { name: "安装收藏插件" });
  async function checkGuide() {
    const a = await guide.boundingBox();
    const b = await plugin.boundingBox();
    assert.ok(a && b && a.x + a.width <= b.x);
    await guide.click();
    const dialog = p.locator("dialog");
    await dialog.getByText("新手引导").waitFor();
    assert.equal(await dialog.locator("li").count(), 6);
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  }
  await checkGuide();
  await snap("day");
  await p.getByLabel("切换到深色模式").click();
  await p.reload();
  await p.locator(".idea img").first().waitFor();
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await checkGuide();
  await snap("dark");
  for (const [name, label] of [
    ["schedule", "发布排期"],
    ["review", "数据复盘"],
    ["styles", "图文风格库"],
    ["settings", "设置"],
    ["library", "内容库"],
  ]) {
    await p.locator("aside .nav").filter({ hasText: label }).click();
    await p.locator(".heading").waitFor();
    await snap(name);
  }
  await p.getByText("新建内容", { exact: true }).click();
  await p.locator(".tiptap").waitFor();
  assert.equal(await p.getByLabel("我的核心观点").count(), 0);
  const title = p.getByLabel("文章标题");
  assert.equal(
    await title.evaluate((el) => getComputedStyle(el).borderTopStyle),
    "solid",
  );
  assert.ok(
    await title.evaluate(
      (el) => parseFloat(getComputedStyle(el).borderTopWidth) > 0,
    ),
  );
  await snap("write");
  await p.locator("aside .nav").first().click();
  await p.locator(".idea img").first().waitFor();
  await p.getByLabel("切换到浅色模式").click();
  for (const width of [1140, 975, 820, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    await checkGuide();
    await snap("w" + width);
  }
  await guide.click();
  await p.getByRole("button", { name: "前往数据备份" }).click();
  await p.getByText("导出全部数据", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Theme persistence, views and widths passed");
} finally {
  await browser.close();
}
