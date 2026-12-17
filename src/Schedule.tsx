import { postTitle } from "./store";
import Calendar from "@fullcalendar/react";
import grid from "@fullcalendar/daygrid";
import interaction, { Draggable } from "@fullcalendar/interaction";
import zh from "@fullcalendar/core/locales/zh-cn";
import { useState, useEffect, useRef } from "react";
import { useDesk, Dialog, Input } from "./ui";
import { local, put, saveError } from "./store";
export default function Schedule({ target }: { target: string }) {
  const d = useDesk(),
    ready = d.posts.filter((r) => r.status === "ready"),
    unused = ready.filter((r) => !r.planned),
    container = useRef<HTMLDivElement>(null);
  const [id, set] = useState(target),
    p = ready.find((r) => r.id === id),
    [date, when] = useState(
      p?.planned || local().slice(0, 10) + "T" + d.brand.time,
    ),
    [show, open] = useState(!!p),
    [err, fail] = useState("");
  useEffect(() => {
    const drag = new Draggable(container.current!, {
      itemSelector: ".draggable",
      eventData: (el) => ({
        id: el.dataset.id,
        title: el.innerText,
        create: false,
      }),
    });
    return () => drag.destroy();
  }, []);
  async function save(id: string, planned: string) {
    const r = ready.find((x) => x.id === id);
    if (!r) return;
    await put({ ...r, planned }, true);
    open(false);
    d.notice(planned ? "已安排发布时间" : "已取消排期，保留待发布状态");
  }
  const [now, tick] = useState(local());
  useEffect(() => {
    const t = setInterval(() => tick(local()), 30000);
    return () => clearInterval(t);
  }, []);
  const today = now.slice(0, 10);
  return (
    <>
      <div className="heading">
        <h1>发布排期</h1>
      </div>
      <div className="bar">
        {["今日发布", "逾期", "未来计划", "已完成"].map((t, i) => (
          <span key={t} className="chip">
            {t} ·{" "}
            {i === 3
              ? d.posts.filter((x) => x.status === "published").length
              : ready.filter(
                  (x) =>
                    x.planned &&
                    [
                      x.planned.startsWith(today),
                      x.planned < now,
                      x.planned.slice(0, 10) > today,
                    ][i],
                ).length}
          </span>
        ))}
      </div>
      {ready
        .filter((x) => x.planned && x.planned.slice(0, 10) <= today)
        .sort((a, b) => a.planned.localeCompare(b.planned))
        .map((x) => (
          <div className="bar panel" key={x.id}>
            <span
              style={{ color: x.planned < now ? "#c35b39" : "var(--klein)" }}
            >
              {x.planned < now ? "逾期" : "今日"} ·{" "}
              {x.planned.replace("T", " ")}
            </span>
            <b>{postTitle(x) || "未命名稿件"}</b>
            <div className="grow" />
            <button
              onClick={() => {
                set(x.id);
                when(x.planned);
                open(true);
              }}
            >
              调整时间
            </button>
            <button className="soft" onClick={() => d.go("创作", x.id)}>
              去确认发布
            </button>
          </div>
        ))}
      <div className="schedule">
        <div className="panel">
          <Calendar
            plugins={[grid, interaction]}
            locale={zh}
            firstDay={1}
            height="auto"
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "dayGridMonth,dayGridWeek",
            }}
            initialDate={p?.planned || today}
            editable
            droppable
            eventDurationEditable={false}
            events={d.posts
              .filter(
                (x) => x.planned || (x.status === "published" && x.published),
              )
              .map((r) => ({
                id: r.id,
                title: postTitle(r) || "未命名",
                start: r.planned || r.published,
                editable: r.status === "ready",
                color:
                  r.status === "published"
                    ? "#797981"
                    : r.planned < now
                      ? "#c35b39"
                      : r.planned.startsWith(today)
                        ? "#002fa7"
                        : "#526bb9",
              }))}
            dateClick={(e) => {
              set(unused[0]?.id || "");
              when(e.dateStr.slice(0, 10) + "T" + d.brand.time);
              open(true);
            }}
            eventClick={({ event }) => {
              const r = ready.find((x) => x.id === event.id);
              if (!r) return d.go("数据复盘", event.id);
              set(r.id);
              when(r.planned);
              open(true);
            }}
            drop={(e) =>
              void save(
                e.draggedEl.dataset.id!,
                e.dateStr.slice(0, 10) + "T" + d.brand.time,
              )
            }
            eventDrop={(e) => {
              void save(e.event.id, local(e.event.start!)).catch((err) => {
                e.revert();
                d.notice(saveError(err));
              });
            }}
          />
        </div>
        <section className="panel" ref={container}>
          <h3>尚未排期 · {unused.length}</h3>
          <p>点击日期选择稿件，或拖动到日历。橙色为逾期，灰色为已发布。</p>
          {unused.map((x) => (
            <button
              className="draggable"
              key={x.id}
              data-id={x.id}
              onClick={() => {
                set(x.id);
                when(today + "T" + d.brand.time);
                open(true);
              }}
            >
              {postTitle(x) || "未命名"}
            </button>
          ))}
        </section>
      </div>
      {show && (
        <Dialog title="安排发布" close={() => open(false)}>
          <div className="stack">
            {p?.planned ? (
              <h3>{postTitle(p) || "未命名稿件"}</h3>
            ) : unused.length ? (
              <select
                aria-label="选择稿件"
                value={id}
                onChange={(e) => set(e.target.value)}
              >
                {unused.map((x) => (
                  <option value={x.id} key={x.id}>
                    {postTitle(x) || "未命名"}
                  </option>
                ))}
              </select>
            ) : (
              <button onClick={() => d.go("内容库")}>
                暂无待排期内容，去内容库 →
              </button>
            )}
            <Input
              label="发布时间"
              type="datetime-local"
              value={date}
              on={when}
            />
            {p && (
              <div className="bar">
                <button onClick={() => d.go("创作", id)}>
                  打开稿件 / 确认发布
                </button>
                {p.planned && (
                  <button onClick={() => save(id, "")}>取消排期</button>
                )}
                <button
                  className="primary"
                  disabled={!date}
                  onClick={() =>
                    save(id, date).catch((e) => fail(saveError(e)))
                  }
                >
                  确认排期
                </button>
              </div>
            )}
            {err}
          </div>
        </Dialog>
      )}
    </>
  );
}
