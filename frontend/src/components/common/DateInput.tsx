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

/* ── Conversion helpers (re-exported from format.ts) ──────────── */

export { isoToDisplay, displayToIso } from "../../utils/format";
