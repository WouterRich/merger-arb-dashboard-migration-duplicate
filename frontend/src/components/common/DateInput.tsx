/**
 * Native HTML date input with MM/DD/YYYY ↔ ISO conversion.
 *
 * Uses `<input type="date">` for proper segment editing, keyboard
 * navigation, and native date-picker.  The component accepts and
 * emits MM/DD/YYYY strings to keep callers unchanged.
 */

interface DateInputProps {
  value: string;                   // MM/DD/YYYY display format
  onChange: (value: string) => void; // emits MM/DD/YYYY display format
  placeholder?: string;
  className?: string;
  error?: string | null;
}

/** MM/DD/YYYY → YYYY-MM-DD (for native input). */
function toIso(display: string): string {
  if (!display.trim()) return "";
  const m = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return "";
  const [, mm, dd, yyyy] = m;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

/** YYYY-MM-DD → MM/DD/YYYY (for callers). */
function toDisplay(iso: string): string {
  if (!iso) return "";
  const p = iso.split("-");
  if (p.length !== 3) return "";
  return `${p[1]}/${p[2]}/${p[0]}`;
}

export function DateInput({
  value,
  onChange,
  className = "form-input",
  error,
}: DateInputProps) {
  const isoValue = toIso(value);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    onChange(toDisplay(e.target.value));
  }

  return (
    <div>
      <input
        className={className}
        type="date"
        value={isoValue}
        onChange={handleChange}
      />
      {error && (
        <span style={{ color: "var(--red)", fontSize: "0.72rem", marginTop: 2, display: "block" }}>
          {error}
        </span>
      )}
    </div>
  );
}

/* ── Conversion helpers (re-exported from format.ts) ──────────── */

export { isoToDisplay, displayToIso } from "../../utils/format";
