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
  await snap("day");
  await p.getByLabel("切换到深色模式").click();
  await p.reload();
  await p.locator(".idea img").first().waitFor();
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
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
  await snap("write");
  await p.locator("aside .nav").first().click();
  await p.locator(".idea img").first().waitFor();
  await p.getByLabel("切换到浅色模式").click();
  for (const width of [1140, 975, 820, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    await snap("w" + width);
  }
  assert.deepEqual(errors, []);
  console.log("Theme persistence, views and widths passed");
} finally {
  await browser.close();
}
