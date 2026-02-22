import { useState, useRef, useEffect } from "react";

/* ── Multi-select filter dropdown ────────────────────────────── */

export interface FilterDropdownProps {
  label: string;
  options: string[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
}

export default function FilterDropdown({ label, options, selected, onChange }: FilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const allSelected = selected.size === options.length;
  const noneSelected = selected.size === 0;

  function toggleAll() {
    onChange(allSelected ? new Set() : new Set(options));
  }

  function toggle(val: string) {
    const next = new Set(selected);
    if (next.has(val)) next.delete(val);
    else next.add(val);
    onChange(next);
  }

  const filterActive = !allSelected;

  return (
    <div className="filter-dropdown" ref={ref}>
      <button
        className={`filter-btn${filterActive ? " filter-btn--active" : ""}`}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <span className="filter-arrow">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="filter-menu">
          <label className="filter-option filter-option--toggle" onClick={toggleAll}>
            <span className={`filter-check${allSelected ? " checked" : noneSelected ? "" : " partial"}`}>
              {allSelected ? "✔" : noneSelected ? "" : "–"}
            </span>
            <span>{allSelected ? "None" : "All"}</span>
          </label>
          <div className="filter-divider" />
          {options.map((opt) => (
            <label key={opt} className="filter-option" onClick={() => toggle(opt)}>
              <span className={`filter-check${selected.has(opt) ? " checked" : ""}`}>
                {selected.has(opt) ? "✔" : ""}
              </span>
              <span>{opt}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
