import { useRef } from "react";

/**
 * Auto-formatting MM/DD/YYYY date input.
 * Inserts slashes automatically as the user types digits.
 */

interface DateInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  error?: string | null;
}

/** Strip non-digits, then insert slashes at positions 2 and 4. */
function autoFormat(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8); // max 8 digits
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function DateInput({
  value,
  onChange,
  placeholder = "MM/DD/YYYY",
  className = "form-input",
  error,
}: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const formatted = autoFormat(e.target.value);
    onChange(formatted);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    // Allow backspace to delete normally (don't fight the user)
    if (e.key === "Backspace") return;
  }

  return (
    <div>
      <input
        ref={inputRef}
        className={className}
        type="text"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        maxLength={10}
      />
      {error && (
        <span style={{ color: "var(--red)", fontSize: "0.72rem", marginTop: 2, display: "block" }}>
          {error}
        </span>
      )}
    </div>
  );
}

/* ── Conversion helpers (exported for use in forms) ──────────── */

/** YYYY-MM-DD → MM/DD/YYYY for display */
export function isoToDisplay(iso: string | null | undefined): string {
  if (!iso) return "";
  const p = iso.slice(0, 10).split("-");
  if (p.length !== 3) return iso;
  return `${p[1]}/${p[2]}/${p[0]}`;
}

/** MM/DD/YYYY → YYYY-MM-DD for API. Returns null if invalid. */
export function displayToIso(display: string): string | null {
  if (!display.trim()) return null;
  const m = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, mm, dd, yyyy] = m;
  const mo = parseInt(mm, 10);
  const dy = parseInt(dd, 10);
  if (mo < 1 || mo > 12 || dy < 1 || dy > 31) return null;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}
