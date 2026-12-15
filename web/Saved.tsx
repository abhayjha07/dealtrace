import { remember } from "./preferences";
import { useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import { read, save, type Named } from "./assumptions";

export function Saved<T>({
  storage,
  value,
  apply,
  onChange,
}: {
  storage: string;
  value: T;
  apply: (v: T) => void;
  onChange?: (s: Named<T>[]) => void;
}) {
  const [list, set] = useState(() => read<T>(storage));
  const [name, input] = useState("");
  const [show, toggle] = useState(false);
  const [selected, pick] = useState("");

  const [temporary, warn] = useState(false);
  function persist(rows: Named<T>[]) {
    warn(!remember(storage, JSON.stringify(rows)));
    set(rows);
    onChange?.(rows);
  }

  return (
    <div className="row-inline">
      {temporary && (
        <span role="status">
          Browser storage unavailable. Saved for this view only.
        </span>
      )}{" "}
      {list.length > 0 && (
        <>
          <select
            aria-label="Saved views"
            className="select-compact"
            value={selected}
            onChange={(e) => {
              pick(e.target.value);
              const s = list.find((x) => x.name === e.target.value);
              if (s) apply(s.value);
            }}
          >
            <option value="">Saved views ({list.length})</option>
            {list.map((v) => (
              <option key={v.name}>{v.name}</option>
            ))}
          </select>
          {selected && (
            <button
              type="button"
              title="Remove saved view"
              aria-label="Remove saved view"
              onClick={() => {
                persist(list.filter((x) => x.name !== selected));
                pick("");
              }}
            >
              <Trash2 />
            </button>
          )}
        </>
      )}
      {show ? (
        <form
          className="row-inline"
          onSubmit={(e) => {
            e.preventDefault();
            persist(save(list, name, value));
            pick(name.trim());
            input("");
            toggle(false);
          }}
        >
          <input
            autoFocus
            aria-label="View name"
            maxLength={60}
            placeholder="Name this view"
            value={name}
            onChange={(e) => input(e.target.value)}
          />
          <button type="submit" className="primary" disabled={!name.trim()}>
            {list.some((v) => v.name === name.trim()) ? "Update" : "Save"}
          </button>
          <button type="button" onClick={() => toggle(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => toggle(true)}>
          <Bookmark /> Save view
        </button>
      )}
    </div>
  );
}
