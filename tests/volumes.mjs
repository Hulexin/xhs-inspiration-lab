import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage();
const nav = (s) => p.locator("aside .nav").filter({ hasText: s }).click();
p.setDefaultTimeout(30000);
try {
  await p.goto("http://127.0.0.1:3290/");
  await p.getByText("开始使用", { exact: true }).click();
  await nav("内容库");
  await p.getByText("新建内容", { exact: true }).click();
  await p.getByLabel("文章标题").fill("分卷测试");
  await nav("数据备份");
  await p.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open("media-desk-online");
      r.onsuccess = () => ok(r.result);
    });
    const buffers = [];
    for (let i = 1; i <= 5; i++) {
      const bytes = new Uint8Array(20 * 1024 ** 2);
      bytes[0] = i;
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const id =
        Array.from(new Uint8Array(digest), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join("") + ".png";
      buffers.push({ id, data: new Blob([bytes], { type: "image/png" }) });
    }
    await new Promise((ok, no) => {
      const tx = db.transaction(["docs", "assets"], "readwrite");
      tx.oncomplete = ok;
      tx.onabort = no;
      const docs = tx.objectStore("docs");
      const query = docs.index("kind").get("post");
      query.onsuccess = () =>
        docs.put({ ...query.result, images: buffers.map((v) => v.id) });
      for (const item of buffers) tx.objectStore("assets").put(item);
    });
    db.close();
  });
  const files = [];
  p.on("dialog", (d) => d.accept());
  const done = new Promise((ok) =>
    p.on("download", async (dl) => {
      files.push(await dl.path());
      if (files.length === 2) ok();
    }),
  );
  await p.getByText("导出全部数据").click();
  await Promise.race([
    done,
    p
      .getByText(/磁盘不足|备份过大/)
      .waitFor()
      .then(() => {
        throw Error("unexpected error");
      }),
  ]).catch((e) => {
    if (files.length !== 2) throw e;
  });
  assert.equal(files.length, 2);
  await p.locator("input[type=file]").setInputFiles(files);
  await p.getByText("作为新品牌导入").click();
  await p.getByText("已成功导入").waitFor();
  console.log(
    "100 MiB attachments exported and re-imported across two volumes",
  );
} finally {
  await b.close();
}
