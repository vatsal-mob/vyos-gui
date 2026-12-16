import { useState, type ReactNode } from "react";
import { ArrowUp, ArrowDown, Settings2 } from "lucide-react";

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
    <>
      <div className="flex justify-between items-center">
        <h2 className="font-display font-semibold">Operations</h2>
        <button
          className="flex gap-2 items-center text-xs hover:text-primary"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          <Settings2 size={15} />
          Customize
        </button>
      </div>
      {editing && (
        <div className="bg-card border rounded-xl p-4 text-sm">
          {layout.map(({ name, wide, hidden }, i) => (
            <div key={name} className="flex gap-3 items-center border-b py-2">
              <label className="flex-1">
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
                />{" "}
                {name}
              </label>
              <label className="text-xs">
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
                />{" "}
                Full width
              </label>
              <button
                aria-label={"Move " + name + " up"}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp size={16} />
              </button>
              <button
                aria-label={"Move " + name + " down"}
                disabled={i === layout.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown size={16} />
              </button>
            </div>
          ))}
          <button className="text-primary mt-3" onClick={() => save(defaults)}>
            Reset layout
          </button>
        </div>
      )}
      <div className="grid xl:grid-cols-2 gap-4">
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
    </>
  );
}
