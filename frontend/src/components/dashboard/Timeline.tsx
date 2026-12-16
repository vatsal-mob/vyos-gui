import { useId, useMemo, useState, type PointerEvent } from "react";
import { area, line, bisector, tickStep } from "d3";
import type { Sample } from "../../hooks/useMonitoring";
import { chartRows, Metric, WindowRange } from "../../lib/performance";

type Trace = { key: Metric; label: string; color: string };
interface Props {
  rows: Sample[];
  hourly: boolean;
  range: WindowRange;
  cursor: number | null;
  point: (ts: number | null) => void;
  zoom: (r: WindowRange) => void;
  traces: Trace[];
  title: string;
  unit: string;
  fixed?: number;
}
const time = (ts: number, days: boolean) =>
  new Date(ts * 1000).toLocaleString(
    undefined,
    days
      ? { day: "numeric", month: "short" }
      : { hour: "2-digit", minute: "2-digit", hour12: false },
  );
const nearest = bisector<Sample, number>((p) => p.ts).center;

export function Timeline({
  rows,
  hourly,
  range,
  cursor,
  point,
  zoom,
  traces,
  title,
  unit,
  fixed,
}: Props) {
  const id = useId().replace(/:/g, "");
  const [start, setStart] = useState<number | null>(null);
  const data = useMemo(
    () =>
      chartRows(
        rows,
        hourly,
        traces.map((t) => t.key),
      ),
    [rows, traces, hourly],
  );
  const [left, right] = range;
  const duration = right - left;
  const x = (ts: number) => ((ts - left) / duration) * 100;
  const values = data.flatMap((p) =>
    traces.flatMap((t) => (p[t.key] == null ? [] : [Number(p[t.key])])),
  );
  const high = Math.max(1, ...values);
  const step = tickStep(0, high, 4);
  const max = fixed ?? Math.ceil(high / step) * step;
  const picked =
    cursor != null && data.length ? data[nearest(data, cursor)] : null;
  const sample =
    picked &&
    Math.abs(picked.ts - (cursor ?? 0)) <
      Math.max(duration / 60, hourly ? 3600 : 65)
      ? picked
      : null;
  const position = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return (
      left +
      Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * duration
    );
  };
  return (
    <section className="rounded-xl border bg-card p-4 min-w-0 h-full">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-semibold text-sm">
          {title}{" "}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {unit}
          </span>
        </h2>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {traces.map((t) => (
            <span key={t.key} className="flex items-center gap-1.5">
              <i
                className="w-3 h-0.5 rounded"
                style={{ background: t.color }}
              />
              {t.label}
            </span>
          ))}
        </div>
      </div>
      {!values.length ? (
        <p className="h-56 grid place-items-center text-sm text-muted-foreground">
          No readings in this window
        </p>
      ) : (
        <div className="mt-6 ml-10 mr-2 pb-6 relative h-52">
          <div
            className="relative h-full touch-pan-y select-none cursor-crosshair"
            aria-label={title + " chart. Drag to zoom."}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const ts = position(e);
              setStart(ts);
              point(ts);
            }}
            onPointerMove={(e) => point(position(e))}
            onPointerLeave={() => {
              if (start == null) point(null);
            }}
            onPointerCancel={() => {
              setStart(null);
              point(null);
            }}
            onPointerUp={(e) => {
              const end = position(e);
              if (
                start != null &&
                Math.abs(start - end) >
                  Math.max(hourly ? 7200 : 60, duration / 40)
              ) {
                zoom([Math.min(start, end), Math.max(start, end)]);
                point(null);
              }
              setStart(null);
            }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                className="absolute w-full border-t border-dashed border-border/80"
                key={i}
                style={{ top: i * 25 + "%" }}
              >
                <span className="font-mono text-[10px] text-muted-foreground absolute right-full pr-2 -translate-y-1/2">
                  {+((max * (4 - i)) / 4).toFixed(2)}
                </span>
              </div>
            ))}
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="absolute top-full mt-2 text-muted-foreground text-[10px] font-mono whitespace-nowrap"
                style={{
                  left: 25 * i + "%",
                  transform: `translateX(-${25 * i}%)`,
                }}
              >
                {time(left + (duration * i) / 4, duration > 86400)}
              </span>
            ))}
            <svg
              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
              viewBox="0 0 800 180"
              preserveAspectRatio="none"
              aria-hidden
            >
              {traces.map((t, i) => {
                const gid = id + "shade" + i;
                const valid = (p: Sample) => p[t.key] != null;
                const px = (p: Sample) => x(p.ts) * 8;
                const py = (p: Sample) => 180 - (Number(p[t.key]) * 180) / max;
                const curve = line<Sample>().defined(valid).x(px).y(py)(data);
                const shade = area<Sample>()
                  .defined(valid)
                  .x(px)
                  .y0(180)
                  .y1(py)(data);
                return (
                  <g key={gid}>
                    <defs>
                      <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                        <stop stopColor={t.color} stopOpacity={0.25} />
                        <stop
                          offset="100%"
                          stopColor={t.color}
                          stopOpacity={0.015}
                        />
                      </linearGradient>
                    </defs>
                    <path d={shade ?? ""} fill={`url(#${gid})`} />
                    <path
                      d={curve ?? ""}
                      fill="none"
                      stroke={t.color}
                      strokeWidth={1.8}
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                    />
                    {data.map((p, j) =>
                      valid(p) &&
                      (!j || !valid(data[j - 1])) &&
                      (j === data.length - 1 || !valid(data[j + 1])) ? (
                        <circle
                          key={j}
                          cx={px(p)}
                          cy={py(p)}
                          r={3}
                          fill={t.color}
                        />
                      ) : null,
                    )}
                  </g>
                );
              })}
            </svg>
            {cursor != null && (
              <div
                className="pointer-events-none absolute inset-y-0 border-l border-muted-foreground"
                style={{ left: x(cursor) + "%" }}
              />
            )}
            {cursor != null && start != null ? (
              <div
                className="absolute inset-y-0 bg-primary/15"
                style={{
                  left: Math.min(x(start), x(cursor)) + "%",
                  width: Math.abs(x(start) - x(cursor)) + "%",
                }}
              />
            ) : (
              cursor != null && (
                <div
                  className="absolute z-10 top-1 pointer-events-none p-2 rounded border bg-card text-xs shadow-md"
                  style={
                    x(cursor) > 50
                      ? { right: 100 - x(cursor) + "%" }
                      : { left: x(cursor) + "%" }
                  }
                >
                  <p className="mb-1 text-muted-foreground">
                    {new Date((sample?.ts ?? cursor) * 1000).toLocaleString()}
                  </p>
                  {traces.map((t) => (
                    <p key={t.key} className="whitespace-nowrap">
                      {t.label} ·{" "}
                      {sample?.[t.key] == null
                        ? "—"
                        : Number(sample[t.key]).toFixed(2)}{" "}
                      {unit}
                    </p>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}
