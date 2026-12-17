// Runs in an isolated world on the active tab only when the popup opens.
export function readNote() {
  const match = location.pathname.match(
    /^\/(?:explore|discovery\/item|search_result)\/([\w-]+)/,
  );
  const root = [
    ...document.querySelectorAll("#noteContainer,.note-container"),
  ].find((r) => r.getClientRects().length);
  if (location.origin !== "https://www.xiaohongshu.com" || !match || !root)
    return null;
  const text = (sel) => root.querySelector(sel)?.innerText?.trim() || "";
  const title = text("#detail-title"),
    body = text("#detail-desc");
  const tags = [...root.querySelectorAll("#detail-desc a")]
    .map((el) => el.innerText.trim())
    .filter((x) => x.startsWith("#"))
    .join(" ");
  const author = text(
    ".author .name,.author-wrapper .username,.info a.name,a.name",
  );
  const area =
    ":is(.note-slider,.media-container,.note-image-container,.swiper-wrapper)";
  const slides = [
    ...root.querySelectorAll(
      area + " .swiper-slide:not(.swiper-slide-duplicate)",
    ),
  ].sort(
    (a, b) =>
      Number(a.dataset.swiperSlideIndex) - Number(b.dataset.swiperSlideIndex),
  );
  const nodes = slides.length
    ? slides
    : [...root.querySelectorAll(area + ' :is(img,[style*="background"])')];
  const photos = [];
  const unique = new Set();
  for (const el of nodes) {
    const im = el.matches("img") ? el : el.querySelector("img");
    const bg = el.querySelector('[style*="background"]') || el;
    const sources = [
      im?.dataset.src,
      im?.dataset.original,
      im?.dataset.lazySrc,
      im?.currentSrc,
      im?.src,
      getComputedStyle(bg).backgroundImage.match(/^url\(["']?([^"')]+)/)?.[1],
    ];
    const urls = new Set();
    for (const raw of sources) {
      if (!raw) continue;
      try {
        const u = new URL(raw, location.href);
        if (
          !/^https?:$/.test(u.protocol) ||
          u.port ||
          u.username ||
          u.password ||
          !/^[-\w]+\.xhscdn\.com$/i.test(u.hostname) ||
          /avatar|fe-platform/.test(u.hostname)
        )
          continue;
        u.protocol = "https:";
        urls.add(u.href);
      } catch {}
    }
    const links = [...urls];
    if (links.length && !unique.has(links[0])) {
      unique.add(links[0]);
      photos.push(links);
    }
  }
  const total = Math.max(
    photos.length,
    slides.length,
    Number(
      text(".fraction,.swiper-pagination-fraction").match(/\/\s*(\d+)/)?.[1] ||
        0,
    ),
  );
  if (!title && !body && !photos.length) return null;
  const url = new URL(location.origin + location.pathname);
  for (const k of ["xsec_token", "xsec_source"]) {
    const value = new URL(location.href).searchParams.get(k);
    if (value) url.searchParams.set(k, value);
  }
  return {
    url: url.href,
    title,
    body,
    author,
    tags,
    photos: photos.slice(0, 30),
    total,
  };
}
