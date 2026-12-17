/** @returns {{stats:Record<string, number>,approx:string[]}} */
// Keep abbreviations distinguishable from exact dashboard counts.
export function counts(fields) {
  const stats = {},
    approx = [];
  for (const [key, raw] of Object.entries(fields)) {
    const m = String(raw ?? "")
      .replace(/[\s,，]/g, "")
      .match(
        /^(?:点赞|收藏|评论|分享|赞|转发)?(\d+(?:\.\d+)?)(万|亿|千|[wkWK])?(\+)?(?:次|人|赞|点赞|收藏|评论|分享|转发)?$/,
      );
    if (!m || (!m[2] && m[1].includes("."))) continue;
    const n = Math.round(
      +m[1] *
        (m[2] === "亿"
          ? 1e8
          : /[万wW]/.test(m[2] || "")
            ? 1e4
            : m[2]
              ? 1000
              : 1),
    );
    if (!Number.isSafeInteger(n)) continue;
    stats[key] = n;
    if (m[2] || m[3]) approx.push(key);
  }
  return { stats, approx };
}
export function publicFields(root) {
  if (!root)
    root = [
      ...document.querySelectorAll("#noteContainer,.note-container"),
    ].find((r) => r.getClientRects().length);
  if (!root) return {};
  const fields = {};
  for (const [key, selector] of Object.entries({
    点赞: '.like-wrapper,.like-container,[data-type="like"]',
    收藏: '.collect-wrapper,.collect-container,[data-type="collect"]',
    评论: '.chat-wrapper,.comment-wrapper,[data-type="comment"]',
    分享: '.share-wrapper,[data-type="share"]',
  })) {
    const nodes = [...root.querySelectorAll(selector)].filter(
      (el) =>
        !el.closest(
          '.comments-container,.comment-list,.comment-item,.comment-inner-container,.feeds-container,[hidden],[aria-hidden="true"]',
        ) &&
        (!el.isConnected || el.getClientRects().length),
    );
    const el =
      nodes.find((el) =>
        el.closest(
          ".interact-container,.engage-bar,.buttons,.interactions,.interact-wrapper",
        ),
      ) || nodes[0];
    if (!el) continue;
    const span = el.querySelector(".count,.num,.number") || el;
    fields[key] = span.textContent.trim() || el.getAttribute("aria-label");
  }
  return fields;
}
