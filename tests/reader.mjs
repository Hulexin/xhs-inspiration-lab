import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { check, trackGallery } from "../reader.mjs";
import { readFileSync } from "node:fs";
const base = process.env.URL || "http://127.0.0.1:3290/";
const id = "012345678901234567890123",
  url = "https://www.xiaohongshu.com/explore/" + id;
assert.throws(() => check("https://example.org/"));
assert.throws(() => check("https://www.xiaohongshu.com/login"));
assert.throws(() => check("https://example.org/1.jpg", true));
const b = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const p = await b.newPage({ serviceWorkers: "block" });
  p.setDefaultTimeout(6000);
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let blocked = false,
    images = 0;
  const failures = [];
  p.on("pageerror", (e) => failures.push(e.message));
  const jpg = readFileSync("public/sample/1495474472287-4d71bcdd2085.jpg");
  const src = "https://sns-webpic-qc.xhscdn.com/";
  const html =
    '<div id="noteContainer"><div class="author"><span class="name">测试作者</span></div><div id="detail-title">真实标题</div><div id="detail-desc">正文第一段<br>第二段<a>#测试</a></div><div class="interact-container"><span class="like-wrapper">47</span><span class="collect-wrapper">3.1万</span></div><div class="note-slider"><div class="swiper-slide"><img src="' +
    src +
    'a"></div></div></div>';
  const notePage = await b.newPage();
  const capture = trackGallery(notePage);
  await notePage.route(src + "**", (route) =>
    route.fulfill({ contentType: "image/jpeg", body: jpg }),
  );
  await notePage.setContent(
    html.replace("<img src=", '<img loading="lazy" src=') +
      '<img src="' +
      src +
      'unrelated">',
  );
  const inline = await capture();
  assert.deepEqual(Object.keys(inline), [src + "a"]);
  assert.equal(inline[src + "a"].data, jpg.toString("base64"));
  await notePage.close();
  await p.route("**/__desk_read", async (route) => {
    const req = route.request().postDataJSON();
    if (req.mode === "image") {
      images++;
      return route.fulfill(
        req.url.endsWith("b")
          ? { status: 404 }
          : { body: jpg, contentType: "image/jpeg" },
      );
    }
    if (req.mode === "browser")
      return route.fulfill({ json: { html, id, inline } });
    if (req.url.includes("/a/slow")) {
      await gate;
      return route.fulfill({ json: { id, html } });
    }
    if (blocked)
      return route.fulfill({
        status: 422,
        json: { error: "小红书要求登录或验证" },
      });
    const note = {
      noteId: id,
      interactInfo: { likedCount: "1,234", collectedCount: "0" },
      title: "公开标题",
      desc: "公开正文",
      user: { nickname: "原作者" },
      tagList: [{ name: "摄影" }],
      imageList: [{ urlDefault: src + "a" }, { urlDefault: src + "b" }],
    };
    return route.fulfill({
      json: {
        id,
        html:
          "<script>window.__INITIAL_STATE__=" +
          JSON.stringify({ note: { noteDetailMap: { [id]: { note } } } }) +
          "</script>",
      },
    });
  });
  await p.goto(base);
  await p.getByText("体验示例", { exact: true }).click();
  const add = async (link) => {
    const input = p.getByLabel("快速收集");
    await input.fill(link);
    await input.press("Enter");
  };
  const dialog = p.locator("dialog");
  await add(url);
  await p.getByText("公开标题", { exact: true }).click();
  assert.equal(
    await dialog.getByLabel("原文", { exact: true }).inputValue(),
    "公开正文",
  );
  assert.equal(await dialog.getByLabel("点赞数").inputValue(), "1234");
  assert.equal(await dialog.getByLabel("收藏数").inputValue(), "0");
  assert.equal(await dialog.getByLabel("原作者").inputValue(), "原作者");
  await dialog.getByText(/1 张图片未保存/).waitFor();
  await dialog.locator(".photos img").waitFor();
  assert.equal(images, 2);
  await dialog.getByLabel("关闭").click();
  await add(url + "?source=test");
  await dialog.waitFor();
  assert.equal(await p.locator("article").count(), 13);
  await dialog.getByLabel("关闭").click();
  blocked = true;
  await add("https://xhslink.com/a/demo");
  await p
    .getByText(/需登录/)
    .first()
    .click();
  await dialog.getByText("打开浏览器补采").click();
  await dialog.getByText(/已读取正文和 1 张图片/).waitFor();
  assert.equal(images, 2, "should reuse image bytes from browser");
  assert.match(
    await dialog.getByLabel("原文", { exact: true }).inputValue(),
    /正文第一段\n第二段/,
  );
  await dialog.getByText("保存灵感", { exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await p.reload();
  await p.getByText("真实标题", { exact: true }).click();
  await dialog.locator(".photos img").waitFor();
  await dialog.getByLabel("关闭").click();
  await p.getByText("快速收藏", { exact: true }).click();
  await dialog.getByLabel("小红书链接").fill(url);
  await dialog.getByText("读取图文").click();
  await dialog.getByText(/小红书要求登录或验证/).waitFor();
  await dialog.getByLabel("原文", { exact: true }).evaluate(
    (el, h) => {
      const dt = new DataTransfer();
      dt.setData("text/html", h);
      el.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, clipboardData: dt }),
      );
    },
    html
      .replace("<img src=", "<img data-original=")
      .replace(
        "</div></div></div>",
        '</div><div class="swiper-slide" style="background-image:url(' +
          src +
          'b)"></div></div></div>',
      ),
  );
  await dialog.getByText(/1 张图片未保存/).waitFor();
  await dialog.locator(".photos img").waitFor();
  assert.equal(await dialog.getByLabel("点赞数").inputValue(), "47");
  assert.equal(await dialog.getByLabel(/收藏数/).inputValue(), "31000");
  assert.equal(await dialog.getByLabel("灵感标题").inputValue(), "真实标题");
  await dialog.getByLabel("关闭").click();
  await add("https://xhslink.com/a/slow");
  await p.getByText("正在读取公开图文…", { exact: true }).first().click();
  await dialog.getByLabel("原文", { exact: true }).fill("手写的正文");
  release();
  await dialog.getByText(/已读取正文和 1 张图片/).waitFor();
  assert.equal(
    await dialog.getByLabel("原文", { exact: true }).inputValue(),
    "手写的正文",
  );
  assert.deepEqual(failures, []);
  console.log(
    "Public note, partial images, duplicate, login, paste, reload passed (fixtures)",
  );
} finally {
  await b.close();
}
