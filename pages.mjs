import { cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";

const target = new URL(
  process.env.XHS_LAB_URL || "https://lifeas.work/xhslab/",
);
if (
  target.protocol !== "https:" ||
  target.username ||
  target.password ||
  !/^[a-z0-9.-]+$/i.test(target.hostname) ||
  target.href !== target.origin + target.pathname ||
  !/^[/a-z0-9_.~-]+$/i.test(target.pathname)
)
  throw Error("XHS_LAB_URL must be a clean HTTPS site URL");
if (!target.pathname.endsWith("/")) target.pathname += "/";

// Keep the local extension and preview untouched.
const out = "pages/public/xhslab";
rmSync(out, { recursive: true, force: true });
cpSync("dist", out, { recursive: true });
writeFileSync(
  out + "/LICENSE.txt",
  ["LICENSE", "THIRD-PARTY-MEDIA-DESK-LICENSE"]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n"),
);
const path = out + "/xhs-lab-extension.zip";
const files = unzipSync(readFileSync(path));
const manifest = JSON.parse(strFromU8(files["manifest.json"]));
manifest.host_permissions = [
  `https://${target.hostname}/*`,
  "https://*.xhscdn.com/*",
  "http://*.xhscdn.com/*",
  "https://*.xiaohongshu.com/*",
  "http://*.xiaohongshu.com/*",
];
manifest.version = "1.3.6";
manifest.name += `（${target.host}）`;
files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
const worker = strFromU8(files["worker.js"]);
if (!worker.includes("http://127.0.0.1:3290/"))
  throw Error("Check extension target");
files["worker.js"] = strToU8(
  worker.replace("http://127.0.0.1:3290/", target.href),
);
writeFileSync(path, zipSync(files));
