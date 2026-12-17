// Optional loopback reader for npm run dev/preview. No storage or account cookies.
const pageHosts = new Set([
  "www.xiaohongshu.com",
  "xiaohongshu.com",
  "xhslink.com",
  "www.xhslink.com",
]);
export function check(raw, image = false) {
  const u = new URL(raw);
  if (
    !/^https?:$/.test(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    raw.length > 8192
  )
    throw Error("地址不受支持");
  if (image) {
    if (
      !/^[a-z0-9-]+\.xhscdn\.com$/i.test(u.hostname) ||
      /avatar|fe-platform/.test(u.hostname)
    )
      throw Error("图片来源不受支持");
  } else {
    if (!pageHosts.has(u.hostname)) throw Error("请填写小红书笔记链接");
    if (
      /^\/(login|signin|captcha|verify|website-login|security)(\/|$)/.test(
        u.pathname,
      )
    )
      throw Error("小红书要求登录或验证");
    if (!u.hostname.endsWith("xhslink.com") && !noteId(u))
      throw Error("请复制笔记详情页链接");
  }
  u.protocol = "https:";
  return u;
}
const noteId = (u) =>
  u.pathname.match(
    /^\/(?:explore|discovery\/item|search_result)\/([\w-]+)/i,
  )?.[1];
async function request(raw, image, res, signal) {
  let u = check(raw, image);
  for (let n = 0; n < 5; n++) {
    const response = await fetch(u, {
      redirect: "manual",
      signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
      headers: image
        ? { accept: "image/*", referer: "https://www.xiaohongshu.com/" }
        : { accept: "text/html", "accept-language": "zh-CN" },
    });
    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.has("location")
    ) {
      await response.body?.cancel();
      u = check(new URL(response.headers.get("location"), u).href, image);
      continue;
    }
    if (!response.ok || !response.body) throw Error("小红书未返回可读内容");
    const mime = response.headers.get("content-type")?.split(";")[0];
    if (image && !/^image\/(jpeg|jpg|webp|png|avif|gif)$/i.test(mime))
      throw Error("图片不可用");
    let total = 0;
    const data = [];
    for await (const part of response.body) {
      if ((total += part.length) > (image ? 16 : 8) * 1024 ** 2)
        throw Error("内容过大");
      data.push(part);
    }
    const buffer = Buffer.concat(data);
    if (image) {
      res.setHeader("Content-Type", mime === "image/jpg" ? "image/jpeg" : mime);
      res.end(buffer);
    } else res.end(JSON.stringify({ html: buffer.toString(), id: noteId(u) }));
    return;
  }
  throw Error("链接多次跳转，请打开笔记后复制完整链接");
}
// Only transfer images that belong to the current note's gallery.
export function trackGallery(page) {
  const responses = new Map();
  page.on("response", (res) => {
    if (!res.ok() || res.request().resourceType() !== "image") return;
    try {
      check(res.url(), true);
    } catch {
      return;
    }
    if (responses.size >= 400) responses.delete(responses.keys().next().value);
    responses.set(res.url(), res);
  });
  return async () => {
    const urls = await page.evaluate(async () => {
      const root = document.querySelector("#noteContainer,.note-container");
      if (!root) return [];
      const gallery =
        ":is(.note-slider,.media-container,.swiper-wrapper,.note-image-container)";
      const imgs = [...root.querySelectorAll(gallery + " img")].slice(0, 60);
      for (const im of imgs) im.loading = "eager";
      await Promise.race([
        Promise.allSettled(imgs.map((im) => im.decode())),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
      const urls = [];
      for (const im of imgs) {
        if (im.naturalWidth > 8 && im.currentSrc) urls.push(im.currentSrc);
      }
      for (const el of root.querySelectorAll(
        gallery + ' [style*="background"]',
      )) {
        const url =
          getComputedStyle(el).backgroundImage.match(
            /^url\(["']?([^"')]+)/,
          )?.[1];
        if (url) urls.push(url);
      }
      return [...new Set(urls)].slice(0, 30);
    });
    const inline = {};
    let budget = 48 * 1024 ** 2;
    for (const url of urls) {
      const res = responses.get(url);
      if (!res) continue;
      const mime = res
        .headers()
        ["content-type"]?.split(";")[0]
        .trim()
        .toLowerCase();
      if (!/^image\/(jpeg|jpg|png|webp|avif|gif)$/.test(mime)) continue;
      const limit = Math.min(16 * 1024 ** 2, budget);
      if (Number(res.headers()["content-length"]) > limit) continue;
      const data = await res.body().catch(() => null);
      if (!data?.length || data.length > limit) continue;
      budget -= data.length;
      inline[url] = {
        type: mime.replace("image/jpg", "image/jpeg"),
        data: data.toString("base64"),
      };
    }
    return inline;
  };
}
let busy = false;
async function visible(raw, signal) {
  const url = check(raw);
  if (busy) throw Error("已有读取窗口，请先完成或关闭");
  busy = true;
  let browser;
  try {
    const { chromium } = await import("playwright-core");
    for (const channel of ["chrome", "msedge"]) {
      try {
        browser = await chromium.launch({ channel, headless: false });
        break;
      } catch {}
    }
    if (!browser)
      throw Error("未发现 Chrome 或 Edge，请打开原文后全选复制并粘贴");
    signal.throwIfAborted();
    signal.addEventListener("abort", () => void browser.close(), {
      once: true,
    });
    const page = await browser.newPage({
      acceptDownloads: false,
      serviceWorkers: "block",
    });
    const gallery = trackGallery(page);
    let id = noteId(url);
    // Redirect targets are reported as requests even when routing only sees the first hop.
    page.on("request", (req) => {
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
        const u = new URL(req.url());
        if (pageHosts.has(u.hostname) && u.protocol === "https:")
          id ||= noteId(u);
      }
    });
    await page.route("**/*", (route) => {
      const req = route.request();
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
        const u = new URL(req.url());
        if (u.protocol !== "https:" || !pageHosts.has(u.hostname))
          return route.abort();
        if (id && noteId(u) && noteId(u) !== id) return route.abort();
      }
      return route.continue();
    });
    await page.goto(url.href, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    id ||= noteId(new URL(page.url()));
    if (!id) throw Error("短链接未能定位笔记，请打开原文并复制完整笔记链接");
    await page.waitForFunction(
      () =>
        !!document.querySelector(
          ":is(#noteContainer,.note-container) :is(#detail-desc,.note-slider img)",
        ),
      null,
      { timeout: 150000 },
    );
    await page.waitForTimeout(1000);
    const actual = check(page.url());
    if (!id || noteId(actual) !== id)
      throw Error("浏览器离开了原笔记，请重新读取");
    const inline = await gallery();
    const html = await page.evaluate(() => {
      const el = document.querySelector("#noteContainer,.note-container");
      if (!el) return "";
      const copy = el.cloneNode(true);
      const imgs = el.querySelectorAll("img");
      copy.querySelectorAll("img").forEach((img, i) => {
        if (
          /^https?:/.test(imgs[i].currentSrc) &&
          imgs[i].naturalWidth > 8 &&
          /[.]xhscdn[.]com$/i.test(new URL(imgs[i].currentSrc).hostname)
        ) {
          img.src = imgs[i].currentSrc;
          img.removeAttribute("data-src");
          img.setAttribute("data-current", imgs[i].currentSrc);
        }
      });
      copy
        .querySelectorAll(
          "script,style,iframe,.comments-container,.comment-list,form,input,video",
        )
        .forEach((v) => v.remove());
      return copy.outerHTML;
    });
    if (html.length > 8000000 || noteId(new URL(page.url())) !== id)
      throw Error("笔记不可用");
    return { html, id, inline };
  } finally {
    busy = false;
    await browser?.close().catch(() => {});
  }
}
export function register(server) {
  server.middlewares.use("/__desk_read", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "application/json;charset=utf-8");
    const host = req.headers.host || "";
    if (
      !/^(127\.0\.0\.1|localhost):\d+$/.test(host) ||
      req.headers.origin !== "http://" + host ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      ) ||
      req.method !== "POST" ||
      req.headers["x-desk-read"] !== "1"
    ) {
      res.statusCode = 403;
      res.end("{}");
      return;
    }
    const ctrl = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) ctrl.abort();
    });
    try {
      let text = "";
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 9000) throw Error("链接过长");
      }
      const { url, mode } = JSON.parse(text);
      if (mode === "browser")
        res.end(JSON.stringify(await visible(url, ctrl.signal)));
      else await request(url, mode === "image", res, ctrl.signal);
    } catch (e) {
      if (!res.headersSent) {
        res.statusCode = 422;
        res.end(
          JSON.stringify({
            error: /^[\u4e00-\u9fa5]/.test(e.message)
              ? e.message
              : "未能读取笔记，可能需要登录，或链接已失效",
          }),
        );
      }
    }
  });
}
