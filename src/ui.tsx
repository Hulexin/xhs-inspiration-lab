import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { X, ImagePlus, ArrowLeft, ArrowRight, Download } from "lucide-react";
import { db, Row, asset, download, saveError } from "./store";
export type Desk = {
  rows: Row[];
  brands: Row[];
  brand: Row;
  ideas: Row[];
  posts: Row[];
  search: string;
  go: (page: string, id?: string) => void;
  change: (id: string) => void;
  edit: (r: Row | null) => void;
  write: (ids: string[]) => Promise<void>;
  notice: (s: string) => void;
};
export const C = createContext<Desk>(null!);
export const useDesk = () => useContext(C);
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="关闭" onClick={close}>
          <X />
        </button>
      </header>
      <section>{children}</section>
    </dialog>
  );
}
const thumbs = new Map<string, Blob>();
async function shrink(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  try {
    if (bmp.width <= 480) return blob;
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = Math.min(
      2400,
      Math.max(1, Math.round((480 * bmp.height) / bmp.width)),
    );
    const pen = c.getContext("2d")!;
    pen.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok) =>
      c.toBlob((b) => ok(b || blob), "image/webp", 0.84),
    );
  } finally {
    bmp.close();
  }
}
export function Pic({
  id,
  alt = "",
  thumb = false,
  zoom = false,
}: {
  id: string;
  alt?: string;
  thumb?: boolean;
  zoom?: boolean;
}) {
  const [enlarge, show] = useState(false);
  const [src, set] = useState("");
  useEffect(() => {
    let alive = true,
      url = "";
    set("");
    db.assets.get(id).then(async (v) => {
      if (!alive || !v) return;
      let image = v.data;
      if (thumb) {
        image = thumbs.get(id) || (await shrink(image).catch(() => v.data));
        if (thumbs.size >= 80) thumbs.delete(thumbs.keys().next().value!);
        if (image.size < 500000) thumbs.set(id, image);
      }
      if (alive) set((url = URL.createObjectURL(image)));
    });
    return () => {
      alive = false;
      URL.revokeObjectURL(url);
    };
  }, [id, thumb]);
  return src ? (
    zoom ? (
      <>
        <button
          aria-label="放大图片"
          style={{ cursor: "zoom-in", padding: 0 }}
          onClick={() => show(true)}
        >
          <img src={src} alt={alt} />
        </button>
        {enlarge && (
          <Dialog wide title="查看原图" close={() => show(false)}>
            <img
              className="fullpic"
              onClick={() => show(false)}
              src={src}
              alt={alt}
            />
          </Dialog>
        )}
      </>
    ) : (
      <img loading="lazy" src={src} alt={alt} />
    )
  ) : (
    <span className="placeholder" />
  );
}
export function Input({
  label,
  value,
  on,
  area = false,
  hint = "",
  type = "text",
}: {
  label: string;
  value: string;
  on: (s: string) => void;
  area?: boolean;
  hint?: string;
  type?: string;
}) {
  return (
    <label className="field">
      {label}
      {area ? (
        <textarea
          aria-label={label}
          rows={3}
          value={value}
          placeholder={hint}
          onChange={(e) => on(e.target.value)}
        />
      ) : (
        <input
          aria-label={label}
          type={type}
          value={value}
          placeholder={hint}
          onChange={(e) => on(e.target.value)}
        />
      )}
    </label>
  );
}
export function Images({
  images,
  on,
}: {
  images: string[];
  on: (v: string[]) => void;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  const latest = useRef(images);
  latest.current = images;
  async function add(files: File[]) {
    set(true);
    fail("");
    try {
      const keys = await Promise.all(files.map(asset));
      on([...latest.current, ...keys]);
    } catch (e) {
      fail(saveError(e));
    } finally {
      set(false);
    }
  }
  function move(i: number, j: number) {
    const a = [...images];
    a.splice(j, 0, ...a.splice(i, 1));
    on(a);
  }
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void add([...e.dataTransfer.files]);
      }}
      className="photos"
    >
      {images.map((id, i) => (
        <div key={id + i}>
          <Pic zoom id={id} />
          <div className="flex">
            <button
              disabled={!i}
              onClick={() => move(i, i - 1)}
              aria-label="左移"
            >
              <ArrowLeft />
            </button>
            <button
              aria-label="下载图片"
              onClick={async () => {
                const f = await db.assets.get(id);
                if (f) download(f.data, i + 1 + "." + id.split(".").pop());
              }}
            >
              <Download />
            </button>
            <button
              aria-label="移除图片"
              onClick={() => on(images.filter((_, j) => i !== j))}
            >
              <X />
            </button>
            <button
              aria-label="右移"
              disabled={i === images.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowRight />
            </button>
          </div>
        </div>
      ))}
      <label className="drop">
        <ImagePlus />
        {busy ? "保存中…" : "添加图片"}
        <input
          type="file"
          hidden
          accept="image/*"
          multiple
          disabled={busy}
          onChange={(e) => {
            void add([...e.target.files!]);
            e.target.value = "";
          }}
        />
      </label>
      {error && <b className="error">{error}</b>}
    </div>
  );
}
export function Tabs({
  items,
  value,
  on,
}: {
  items: string[];
  value: string;
  on: (s: string) => void;
}) {
  return (
    <div className="tabs">
      {items.map((s) => (
        <button
          key={s}
          className={value === s ? "active" : ""}
          onClick={() => on(s)}
        >
          {s}
        </button>
      ))}
    </div>
  );
}
