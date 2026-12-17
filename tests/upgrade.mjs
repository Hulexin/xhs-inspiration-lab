import { chromium } from "playwright-core";
import path from "node:path";
import assert from "node:assert/strict";
const before = process.env.OLD_SITE;
assert.ok(before, "Set OLD_SITE to the previous public/xhslab directory");
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ serviceWorkers: "block" });
p.setDefaultTimeout(10000);
let folder = before;
try {
  await p.route("http://127.0.0.1:3290/xhslab/**", (r) =>
    r.fulfill({
      path: path.join(
        folder,
        new URL(r.request().url()).pathname.slice(8) || "index.html",
      ),
    }),
  );
  await p.goto("http://127.0.0.1:3290/xhslab/");
  await p.locator(".idea").first().waitFor();
  const brand = await p.locator("button.brand").innerText();
  await p.getByLabel("快速收集").fill("迁移前灵感");
  await p.getByLabel("快速收集").press("Enter");
  await p.getByRole("heading", { name: "迁移前灵感" }).waitFor();
  folder = "pages/public/xhslab";
  await p.reload();
  await p.getByRole("heading", { name: "迁移前灵感" }).waitFor();
  assert.equal(brand, await p.locator("button.brand").innerText());
  await p.getByText("筛选", { exact: true }).click();
  await p.getByLabel("灵感排序").selectOption("藏赞比");
  await p.getByText("多选", { exact: true }).click();
  await p.getByRole("heading", { name: "迁移前灵感" }).click();
  await p.getByText("批量分类", { exact: true }).click();
  await p.getByLabel("分类（留空清除）").fill("新分类");
  await p.getByText("确认处理 1 条").click();
  await p.locator(".cats").getByText("新分类", { exact: true }).waitFor();
  console.log(
    "V1.0 to V1.1 same-origin upgrade, sorting and batch categories passed",
  );
} finally {
  await b.close();
}
