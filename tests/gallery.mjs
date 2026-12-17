import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const p = await browser.newPage({
    hasTouch: true,
    viewport: { width: 1360, height: 860 },
  });
  p.setDefaultTimeout(8500);
  await p.goto(process.env.URL || "http://127.0.0.1:3290/");
  await p.getByText("体验示例", { exact: true }).click();
  for (const width of [390, 1360]) {
    await p.setViewportSize({ width, height: 860 });
    for (const label of ["时间线", "瀑布流"]) {
      await p.getByTitle(label, { exact: true }).click();
      const covers = p.locator(".idea .photo-cover");
      await covers.first().waitFor();
      assert.ok(
        await covers.evaluateAll((nodes) =>
          nodes.every(
            (n) => Math.abs((n.offsetWidth * 4) / 3 - n.offsetHeight) < 2,
          ),
        ),
      );
    }
  }
  await p.locator(".idea h3").first().click();
  const dialog = p.locator("dialog");
  await dialog
    .locator("input[type=file]")
    .setInputFiles(["public/k-192.png", "public/k-512.png"]);
  await dialog.locator(".photos img").nth(2).waitFor();
  await dialog.getByText("开始创作", { exact: true }).click();
  const frame = p.locator(".ref-gallery:not(.enlarged)");
  await frame.locator("img").waitFor();
  assert.equal(await frame.locator("img").count(), 1);
  for (const label of ["摘录全文", "选择图文风格", "使用的图文风格"])
    assert.equal(await p.getByText(label).count(), 0);
  await p.locator(".references details p").first().dblclick();
  await p.getByText("摘录选段", { exact: true }).click();
  assert.ok(await p.getByLabel(/摘录笔记/).inputValue());
  await frame.getByLabel("上一张").click();
  await frame.getByText("3 / 3").waitFor();
  await frame.getByLabel("下一张").click();
  await frame.getByText("1 / 3").waitFor();
  await frame.getByLabel("放大图片").click();
  await dialog.locator("img").waitFor();
  await p.keyboard.press("ArrowRight");
  await dialog.getByText("2 / 3").waitFor();
  await dialog.getByLabel("下一张").click();
  await dialog.getByText("3 / 3").waitFor();
  await p.keyboard.press("Escape");
  await frame.getByText("3 / 3").waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await frame.scrollIntoViewIfNeeded();
  const box = await frame.boundingBox();
  const c = await p.context().newCDPSession(p);
  for (const [type, x] of [
    ["touchStart", 0.72],
    ["touchMove", 0.5],
    ["touchMove", 0.23],
    ["touchEnd", 0],
  ])
    await c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x
        ? [{ x: box.x + box.width * x, y: box.y + box.height / 2 }]
        : [],
    });
  await frame.getByText("1 / 3").waitFor();
  assert.equal(await dialog.count(), 0);
  console.log(
    "Gallery: single visible photo, wrap, zoom, keyboard, mobile swipe passed",
  );
} finally {
  await browser.close();
}
