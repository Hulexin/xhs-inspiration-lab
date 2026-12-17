import { zipSync, unzipSync } from "fflate";
self.onmessage = ({ data }) => {
  try {
    let size = 0,
      n = 0;
    const out =
      data instanceof Uint8Array
        ? unzipSync(data, {
            filter: (f) => {
              if (
                ++n > 15000 ||
                (size += f.originalSize) > 536870912 ||
                /(^|\/)\.\.(\/|$)|^\/|:|\\|\0|__proto__/.test(f.name)
              )
                throw Error("备份路径或容量不符合要求");
              return !f.name.endsWith("/");
            },
          })
        : zipSync(data, { level: 1 });
    self.postMessage({ out });
  } catch (e: any) {
    self.postMessage({ error: e.message });
  }
};
