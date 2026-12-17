import { counts, publicFields } from "../extension/counts.js";
import { xhsId } from "./store";
export type NoteClip = {
  title: string;
  author: string;
  url: string;
  body: string;
  tags: string[];
  images: string[];
  stats?: Record<string, number>;
  approx?: string[];
};
// A template keeps the pasted page inert. Only the note's own fields leave the clipboard.
export function readCopiedNote(
  clipboard: Pick<DataTransfer, "getData">,
): NoteClip | null {
  const html = clipboard.getData("text/html");
  if (!html || html.length > 8e6) return null;
  if (!/detail-|noteContainer|note-container/.test(html)) return null;
  const template = document.createElement("template");
  template.innerHTML = html;
  const doc = template.content;
  const root =
    doc.querySelector("#noteContainer,.note-container") ||
    (doc.querySelector("#detail-desc") ? doc : null);
  if (!root) return null;
  const text = (el: Element | null) => el?.textContent?.trim() || "";
  const title = text(root.querySelector("#detail-title"));

  const desc = root.querySelector("#detail-desc");
  const tags = Array.from(desc?.querySelectorAll("a") || [])
    .map(text)
    .filter((t) => t.startsWith("#"))
    .map((t) => t.slice(1));
  desc?.querySelectorAll("br").forEach((el) => el.replaceWith("\n"));
  desc?.querySelectorAll("script,style,button").forEach((el) => el.remove());
  const body = text(desc).replace(/\n[ \t]+\n/g, "\n\n");
  const author = text(
    root.querySelector(
      ".info a.name, .author .name,.author-wrapper .username,a.name",
    ),
  );
  const slides = Array.from(
    root.querySelectorAll<HTMLElement>(
      ":is(.note-slider,.media-container,.swiper-wrapper,.note-image-container) .swiper-slide:not(.swiper-slide-duplicate)",
    ),
  ).sort(
    (a, b) =>
      Number(a.dataset.swiperSlideIndex) - Number(b.dataset.swiperSlideIndex),
  );
  const nodes = slides.length
    ? slides
    : Array.from(
        root.querySelectorAll(
          ':is(.note-slider,.media-container,.note-image-container) :is(img,[style*="background"])',
        ),
      );
  const images = [
    ...new Set(
      nodes
        .map((el) => {
          const im = el.matches("img") ? el : el.querySelector("img");
          const bg = el.matches('[style*="background"]')
            ? el
            : el.querySelector('[style*="background"]');
          const srcset =
            im?.getAttribute("srcset") ||
            el.querySelector("source")?.getAttribute("srcset");
          for (const src of [
            im?.getAttribute("data-current"),
            im?.getAttribute("data-src"),
            im?.getAttribute("data-original"),
            im?.getAttribute("data-lazy-src"),
            im?.getAttribute("src"),
            srcset?.split(",").pop()?.trim().split(/\s/)[0],
            bg?.getAttribute("style")?.match(/url\(["']?([^"')]+)/)?.[1],
          ]) {
            if (!src) continue;
            try {
              const u = new URL(src, "https://www.xiaohongshu.com/");
              if (
                /^https?:$/.test(u.protocol) &&
                /^[\w-]+\.xhscdn\.com$/i.test(u.hostname) &&
                !/avatar|fe-platform/.test(u.hostname)
              )
                return u.href;
            } catch {}
          }
          return "";
        })
        .filter(Boolean),
    ),
  ];
  // When a copy also includes the feed, match only the exact title, never the first card.
  const ids = new Set<string>();
  for (const a of doc.querySelectorAll("a[href]")) {
    if (!title || text(a) !== title) continue;
    try {
      const id = xhsId(
        new URL(a.getAttribute("href")!, "https://www.xiaohongshu.com/").href,
      );
      if (id) ids.add(id);
    } catch {}
  }
  const url =
    ids.size === 1
      ? "https://www.xiaohongshu.com/explore/" + Array.from(ids)[0]
      : "";
  const engagement = counts(publicFields(root));
  if (!body && !images.length && !Object.keys(engagement.stats).length)
    return null;
  return { title, body, author, images, tags, url, ...engagement };
}
