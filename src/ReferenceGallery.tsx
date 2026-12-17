import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, Pic } from "./ui";

export function ReferenceGallery({
  images,
  title,
}: {
  images: string[];
  title: string;
}) {
  const [index, setIndex] = useState(0);
  const [large, expand] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const total = images.length;
  if (!total) return null;
  const current = Math.min(index, total - 1);
  const step = (delta: number) =>
    setIndex((i) => (Math.min(i, total - 1) + delta + total) % total);
  function frame(full: boolean) {
    return (
      <div
        className={"ref-gallery" + (full ? " enlarged" : "")}
        role="group"
        aria-label="参考图片"
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current =
            e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchCancel={() => (start.current = null)}
        onTouchEnd={(e) => {
          const origin = start.current;
          start.current = null;
          if (!origin || total < 2 || e.touches.length) return;
          const touch = e.changedTouches[0],
            dx = touch.clientX - origin.x;
          if (
            Math.abs(dx) > 40 &&
            Math.abs(dx) > 1.4 * Math.abs(touch.clientY - origin.y)
          ) {
            step(dx < 0 ? 1 : -1);
          }
        }}
      >
        <button
          className="ref-view"
          aria-label={full ? "收起图片" : "放大图片"}
          onClick={() => expand(!full)}
        >
          <Pic
            key={images[current]}
            id={images[current]}
            alt={title + " · 第 " + (current + 1) + " 张"}
          />
        </button>
        {total > 1 && (
          <>
            <button
              className="ref-prev"
              aria-label="上一张"
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="ref-next"
              aria-label="下一张"
              onClick={() => step(1)}
            >
              <ChevronRight />
            </button>
            <span aria-live="polite" aria-atomic="true">
              {current + 1} / {total}
            </span>
          </>
        )}
      </div>
    );
  }
  return (
    <div
      onKeyDown={(e) => {
        if (total < 2 || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      {frame(false)}
      {large && (
        <Dialog wide title="查看原图" close={() => expand(false)}>
          {frame(true)}
        </Dialog>
      )}
    </div>
  );
}
