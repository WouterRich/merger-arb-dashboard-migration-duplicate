/**
 * Text-based date input with MM/DD/YYYY formatting.
 *
 * Uses `<input type="text">` so the display is always MM/DD/YYYY
 * regardless of browser locale.  Clicking on a segment (month,
 * day, year) selects that segment.  On initial focus the month
 * segment is always selected first.
 */

import { useState, useEffect, useRef } from "react";
import { autoFormatDate } from "../../utils/format";

interface DateInputProps {
  value: string;                    // MM/DD/YYYY display format
  onChange: (value: string) => void; // emits MM/DD/YYYY display format
  placeholder?: string;
  className?: string;
  error?: string | null;
  /** Called on blur AFTER internal state sync. Use for inline commit. */
  onBlurCommit?: () => void;
  /** Keyboard handler — use for Enter/Escape in inline editing. */
  onKeyDown?: (e: React.KeyboardEvent) => void;
  /** Auto-focus the input when mounted (for inline editing). */
  autoFocus?: boolean;
}

/** Select the MM, DD, or YYYY segment based on cursor position. */
function selectSegment(input: HTMLInputElement, pos: number): void {
  let start: number, end: number;
  if (pos <= 2)       { start = 0; end = 2; }
  else if (pos <= 5)  { start = 3; end = 5; }
  else                { start = 6; end = 10; }
  requestAnimationFrame(() => input.setSelectionRange(start, end));
}

export function DateInput({
  value,
  onChange,
  className = "form-input",
  error,
  placeholder = "MM/DD/YYYY",
  onBlurCommit,
  onKeyDown,
  autoFocus,
}: DateInputProps) {
  const [local, setLocal] = useState(value);
  const ref = useRef<HTMLInputElement>(null);

  // Sync when external value changes
  useEffect(() => { setLocal(value); }, [value]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const formatted = autoFormatDate(e.target.value);
    setLocal(formatted);
    if (formatted.length === 10 || formatted === "") {
      onChange(formatted);
    }
  }

  function handleBlur() {
    onChange(local);
    if (onBlurCommit) onBlurCommit();
  }

  function handleFocus() {
    // On focus (including autoFocus), always start at month segment
    if (ref.current) selectSegment(ref.current, 0);
  }

  function handleClick(e: React.MouseEvent<HTMLInputElement>) {
    // On click, select the segment the user clicked on
    const input = e.currentTarget;
    const pos = input.selectionStart ?? 0;
    if (local.length === 10) selectSegment(input, pos);
  }

  return (
    <div style={{ display: "contents" }}>
      <input
        ref={ref}
        className={className}
        type="text"
        inputMode="numeric"
        value={local}
        onChange={handleChange}
        onBlur={handleBlur}
        onFocus={handleFocus}
        onClick={handleClick}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        maxLength={10}
        autoFocus={autoFocus}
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
