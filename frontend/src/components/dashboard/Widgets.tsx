import { useState, type ReactNode } from "react";
import { ArrowUp, ArrowDown, Settings2 } from "lucide-react";
import { Button } from "../ui/button";

type Slot = { name: string; wide: boolean; hidden: boolean };
const key = "vyos-dashboard-layout";
export default function Widgets({
  items,
}: {
  items: Record<string, ReactNode>;
}) {
  const [editing, setEditing] = useState(false);
  const defaults = Object.keys(items).map((name) => ({
    name,
    wide: name === "Interfaces",
    hidden: false,
  }));
  const [layout, setLayout] = useState<Slot[]>(() => {
    try {
      const stored: Slot[] = JSON.parse(localStorage.getItem(key) ?? "[]");
      return [
        ...stored.filter((s) => Object.keys(items).includes(s.name)),
        ...defaults.filter((d) => !stored.some((s) => s.name === d.name)),
      ];
    } catch {
      return defaults;
    }
  });
  function save(next: Slot[]) {
    setLayout(next);
    localStorage.setItem(key, JSON.stringify(next));
  }
  function move(i: number, offset: number) {
    const next = layout.slice();
    next.splice(i + offset, 0, ...next.splice(i, 1));
    save(next);
  }
  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-foreground">Operations</h2>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          <Settings2 size={14} aria-hidden />
          Customize
        </Button>
      </div>
      {editing && (
        <div className="panel p-3 text-[0.8125rem] sm:p-4">
          <div className="mb-1 flex items-center justify-between gap-3 border-b border-border pb-2">
            <span className="font-semibold text-foreground">
              Customize operations
            </span>
            <span className="panel-meta">
              {layout.filter((slot) => !slot.hidden).length} visible
            </span>
          </div>
          {layout.map(({ name, wide, hidden }, i) => (
            <div
              key={name}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/70 py-2.5 last:border-b-0"
            >
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="checkbox"
                  checked={!hidden}
                  onChange={() =>
                    save(
                      layout.map((s) =>
                        s.name === name ? { ...s, hidden: !hidden } : s,
                      ),
                    )
                  }
                />
                <span className="min-w-0 break-words">{name}</span>
              </label>
              <label className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={wide}
                  onChange={() =>
                    save(
                      layout.map((s) =>
                        s.name === name ? { ...s, wide: !wide } : s,
                      ),
                    )
                  }
                />
                Full width
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={"Move " + name + " up"}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp size={14} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={"Move " + name + " down"}
                disabled={i === layout.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown size={14} />
              </Button>
            </div>
          ))}
          <button
            type="button"
            className="text-link mt-3"
            onClick={() => save(defaults)}
          >
            Reset layout
          </button>
        </div>
      )}
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        {layout
          .filter((s) => !s.hidden)
          .map((s) => (
            <div
              key={s.name}
              className={s.wide ? "min-w-0 xl:col-span-2" : "min-w-0"}
            >
              {items[s.name]}
            </div>
          ))}
      </div>
    </section>
  );
}
