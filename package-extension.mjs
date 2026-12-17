import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { zipSync } from "fflate";
const files = Object.fromEntries(
  readdirSync("extension")
    .filter((name) => /\.(js|html|css|png|json)$/.test(name))
    .map((name) => [name, new Uint8Array(readFileSync("extension/" + name))]),
);
writeFileSync("public/xhs-lab-extension.zip", zipSync(files));
