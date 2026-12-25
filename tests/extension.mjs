import { chromium } from "playwright-core";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  cpSync,
} from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import path from "node:path";
const dir = mkdtempSync(path.join(tmpdir(), "lab-ext-"));
const pages = process.env.TEST_PAGES === "1";
if (pages) {
  const { unzipSync } = await import("fflate");
  const files = unzipSync(
    readFileSync("pages/public/xhslab/xhs-lab-extension.zip"),
  );
  for (const [name, data] of Object.entries(files)) {
    assert.equal(path.basename(name), name);
    writeFileSync(path.join(dir, name), data);
  }
} else cpSync("extension", dir, { recursive: true });
// Substitute a fixture origin grant for the toolbar gesture in headless Chromium.
const manifest = JSON.parse(readFileSync(dir + "/manifest.json"));
manifest.host_permissions.push(
  "https://www.xiaohongshu.com/*",
  "https://creator.xiaohongshu.com/*",
);
writeFileSync(dir + "/manifest.json", JSON.stringify(manifest));
const ctx = await chromium.launchPersistentContext("", {
  executablePath: process.env.FULL_CHROME,
  channel: "chromium",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
ctx.setDefaultTimeout(pages ? 25000 : 8000);
let popup;
try {
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const lab = await ctx.newPage();
  await lab.goto(
    pages ? "https://lifeas.work/xhslab/" : "http://127.0.0.1:3290/",
  );
  await lab.getByText("开始使用", { exact: true }).click();
  await lab.getByText("品牌管理", { exact: true }).first().click();
  await lab.getByText("＋ 新建品牌").click();
  await lab.getByLabel("账号名称").fill("品牌二");
  await lab.getByText("保存并切换").click();
  await lab.locator(".wall").waitFor({ state: "attached" });
  const note = await ctx.newPage();
  await note.route("https://www.xiaohongshu.com/**", (r) =>
    r.fulfill({
      contentType: "text/html;charset=utf-8",
      body: '<div id="noteContainer"><div id="detail-title">测试笔记</div><div id="detail-desc">原创测试正文<br>第二段</div><div class="comment-item"><span class="like-wrapper">999</span></div><div class="interact-container"><span class="like-wrapper"><span class="count">1.2万</span></span><span class="collect-wrapper">0</span><span class="chat-wrapper">123</span></div><div class="note-slider"><div class="swiper-slide"><img data-src="https://sns-webpic-qc.xhscdn.com/one"></div></div></div>',
    }),
  );
  await note.goto(
    "https://www.xiaohongshu.com/explore/abcdef123456789012345678",
  );
  await worker.evaluate((jpg) => {
    self.fetch = async (input) => {
      const url = typeof input === "string" ? input : input?.url || "";
      return new Response(
        Uint8Array.from(atob(jpg), (c) => c.charCodeAt(0)),
        {
          headers: {
            "Content-Type": url.includes("cover-2")
              ? "application/octet-stream"
              : "image/jpeg",
          },
        },
      );
    };
  }, readFileSync("public/sample/1495474472287-4d71bcdd2085.jpg").toString("base64"));
  const waiting = ctx.waitForEvent("page");
  await worker.evaluate(() =>
    chrome.tabs.create({
      url: chrome.runtime.getURL("popup.html"),
      active: false,
    }),
  );
  popup = await waiting;
  await popup.locator("select").waitFor();
  assert.equal(await popup.locator("option:checked").textContent(), "品牌二");
  await popup.locator("#category").fill("产品测试");
  await popup.locator("#tags").fill("测试标签");
  await popup.locator("#why").fill("测试备注");
  await popup.locator("#save").click();
  await popup.getByText(/共 1 张图片/).waitFor();
  await lab.getByText("测试笔记", { exact: true }).waitFor();
  await popup.locator("#save").click();
  await popup.getByText(/已收藏过/).waitFor();
  assert.equal(await lab.locator(".idea").count(), 1);
  await popup.locator("select").selectOption({ label: "我的工作室" });
  await popup.locator("#save").click();
  await popup.getByText(/我的工作室 · 共 1 张图片/).waitFor();
  assert.equal(await lab.locator(".idea").count(), 1);
  await lab.reload();
  await lab.getByText("测试笔记", { exact: true }).click();
  await lab.locator(".photos img").waitFor();

  assert.ok(
    (
      await lab
        .locator("dialog input,dialog textarea")
        .evaluateAll((els) => els.map((x) => x.value).join("|"))
    ).includes("测试备注"),
  );
  assert.match(
    await lab.getByLabel("原文", { exact: true }).inputValue(),
    /原创测试正文/,
  );
  assert.equal(await lab.getByLabel(/点赞数/).inputValue(), "12000");
  assert.equal(await lab.getByLabel(/收藏数/).inputValue(), "0");
  await lab.getByLabel("关闭").click();
  await popup.locator("select").selectOption({ label: "品牌二" });
  const preview = ctx.waitForEvent("page");
  await popup.locator("#review").click();
  const review = await preview;
  await review
    .locator("dialog")
    .getByText(/点赞 约12000 · 收藏 0 · 评论 123/)
    .waitFor();
  assert.equal(await review.getByLabel("匹配稿件").inputValue(), "");
  await review.close();
  await popup.close();
  const library = lab.locator("aside .nav").filter({ hasText: "内容库" });
  await library.click();
  await lab.getByText("新建内容", { exact: true }).click();
  await lab.locator(".tiptap").fill("正文首行的标题");
  await lab.locator('[title="正文小标题"]').click();
  await lab
    .locator(".bar")
    .getByRole("button", { name: "内容库", exact: true })
    .click();
  await lab
    .locator(".line .title")
    .filter({ hasText: "正文首行的标题" })
    .click();
  await lab.getByLabel("文章标题").fill("手动填写的正式标题");
  await library.click();
  await lab.getByText("手动填写的正式标题", { exact: true }).waitFor();
  await lab.reload();
  await library.click();
  await lab.getByText("手动填写的正式标题", { exact: true }).click();
  await lab.getByText("已发布", { exact: true }).click();
  await lab
    .getByLabel("作品链接")
    .fill(
      "https://www.xiaohongshu.com/discovery/item/abcdef123456789012345678?source=test",
    );
  await lab.getByLabel("实际发布时间").fill("2025-11-10T12:31");
  await lab.getByText("确认已发布", { exact: true }).click();
  await lab.getByText("打开创作者中心 ↗", { exact: true }).waitFor();
  await note.route("https://creator.xiaohongshu.com/**", (r) =>
    r.fulfill({
      contentType: "text/html;charset=utf-8",
      body: '<table><thead><tr><th>笔记标题</th><th>发布时间</th><th>曝光</th><th>观看量</th><th>点赞数</th><th>收藏</th><th>分享</th></tr></thead><tbody><tr><td><a href="https://www.xiaohongshu.com/explore/abcdef123456789012345678">测试作品</a></td><td>2025-11-10 12:31</td><td>9,123</td><td>512</td><td>23</td><td>12</td><td>—</td></tr></tbody></table>',
    }),
  );
  await note.goto("https://creator.xiaohongshu.com/data");
  await note.bringToFront();
  const open = ctx.waitForEvent("page");
  await worker.evaluate(() =>
    chrome.tabs.create({
      url: chrome.runtime.getURL("popup.html"),
      active: false,
    }),
  );
  popup = await open;
  await popup.locator("#review").waitFor();
  const second = ctx.waitForEvent("page");
  await popup.locator("#review").click();
  const page = await second;
  await page
    .locator("dialog")
    .getByText(/曝光量 9123 · 阅读量 512 · 点赞 23 · 收藏 12/)
    .waitFor();
  await page.getByText(/按 ID 匹配/).waitFor();
  assert.match(
    await page.locator("dialog option:checked").innerText(),
    /手动填写的正式标题/,
  );
  await page.getByText("确认导入", { exact: true }).click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.getByText("阅读量 512", { exact: true }).waitFor();
  async function showCreator(path, body) {
    await popup.close();
    await note.route("https://creator.xiaohongshu.com/" + path, (r) =>
      r.fulfill({ contentType: "text/html;charset=utf-8", body }),
    );
    await note.goto("https://creator.xiaohongshu.com/" + path);
    await note.bringToFront();
    const waiting = ctx.waitForEvent("page");
    await worker.evaluate(() =>
      chrome.tabs.create({
        url: chrome.runtime.getURL("popup.html"),
        active: false,
      }),
    );
    popup = await waiting;
    await popup.locator("#review").waitFor();
  }
  const card = (title, time, nums, thumb = "") =>
    '<div class="note-card">' +
    thumb +
    '<div class="note-card__body"><div class="note-card__title">' +
    title +
    '</div><div class="note-card__row--time">' +
    time +
    '</div><div class="note-card__row--stats">' +
    nums
      .map(
        (n) =>
          '<div class="note-card__stat"><svg width="10"></svg><span>' +
          n +
          "</span></div>",
      )
      .join("") +
    "</div></div></div>";
  const first = card(
    "测试卡片一",
    "2023-04-04 23:25",
    [840, 10, 8, 9, 0],
    '<div class="note-card__cover" style="background-image:url(\'http://sns-webpic-qc.xhscdn.com/cover-1\')"></div>',
  );
  const next = card(
    "测试卡片二",
    "2022-07-21 13:13",
    [2713, 9, 46, 19, 3],
    '<div class="thumbnail"><img data-lazy-src="http://ci.xiaohongshu.com/cover-2"></div>',
  );
  await showCreator(
    "new/note-manager",
    first + next + "<div hidden>" + first + "</div>",
  );
  await popup.getByText("笔记数据 · 2 篇").waitFor();
  assert.match(
    await popup.locator("#stats").innerText(),
    /阅读量 840 · 评论 10 · 点赞 8 · 收藏 9 · 分享 0/,
  );
  assert.match(
    await popup.locator("#stats").innerText(),
    /阅读量 2,?713 · 评论 9 · 点赞 46 · 收藏 19 · 分享 3/,
  );
  const batch = ctx.waitForEvent("page");
  await popup.locator("#review").click();
  const previewCards = await batch;
  await previewCards
    .locator("dialog")
    .getByText(/阅读量 840 · 点赞 8 · 收藏 9 · 评论 10 · 分享 0/)
    .waitFor();
  for (const sel of await previewCards.getByLabel("匹配稿件").all()) {
    assert.equal(await sel.inputValue(), "");
    await sel.selectOption("new");
  }
  await previewCards.getByText("确认导入", { exact: true }).click();
  await previewCards.locator("dialog").waitFor({ state: "hidden" });
  await previewCards.getByText("阅读量 2713", { exact: true }).waitFor();
  assert.equal(await previewCards.locator(".review-cover img").count(), 2);
  const block = (label, v) =>
    '<div class="block-container"><span class="des">' +
    label +
    '</span><div class="content">' +
    v +
    '</div><span class="text-with-fans">999</span></div>';
  await showCreator(
    "statistics/note-detail?noteId=abcdef123456789012345678",
    '<div class="detail-top"><div class="detail-left"><div class="note-media" style="background-image:url(\'http://sns-img-al.xhscdn.com/detail-cover\')"></div></div><div class="detail-right"><div class="note-copy"><div class="note-title">测试详情</div><div class="publish-time">2025-11-10 12:31</div></div></div></div><div class="data-row">' +
      block("观看数", "3026") +
      block("曝光数", "-") +
      block("点赞数", "46") +
      block("涨粉数", "-") +
      "</div>",
  );
  assert.equal(
    await popup.locator("#stats small").innerText(),
    "阅读量 3026 · 点赞 46",
  );
  const detailPreview = ctx.waitForEvent("page");
  await popup.locator("#review").click();
  const detailPage = await detailPreview;
  await detailPage.locator("dialog .review-cover--sm img").waitFor();
  await detailPage.close();
  console.log(
    "Note manager cards, zero shares, no-link review import, detail metrics passed",
  );
  console.log(
    "Public interactions, comments excluded, creator preview and import passed",
  );
  console.log(
    "Extension popup, image, duplicate, brand routing and persistence passed",
  );
} catch (e) {
  console.log(
    await popup
      ?.locator("body")
      .innerText()
      .catch(() => ""),
    await ctx
      .pages()
      .at(-1)
      .locator("body")
      .innerText()
      .then((s) => s.slice(-420)),
  );
  throw e;
} finally {
  await ctx.close();
  rmSync(dir, { recursive: true, force: true });
}
