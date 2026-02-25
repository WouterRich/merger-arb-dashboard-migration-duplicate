/**
 * Segment-based date input — MM/DD/YYYY
 *
 * Editing is driven entirely by onKeyDown so each segment (month,
 * day, year) can be typed independently without corrupting the others.
 *
 *  - Click a segment → select it
 *  - Type digits → fills segment; auto-advances when full (2 / 2 / 4 chars)
 *  - Backspace → removes last typed digit, or clears segment and steps back
 *  - ArrowLeft / ArrowRight → navigate segments
 *  - Tab / Shift+Tab → navigate segments within the field
 *  - Enter / Escape → forwarded to the external onKeyDown (inline commit/cancel)
 */

import { useState, useEffect, useRef } from "react";

interface DateInputProps {
  value: string;                     // MM/DD/YYYY display format
  onChange: (value: string) => void; // emits MM/DD/YYYY display format
  placeholder?: string;
  className?: string;
  error?: string | null;
  /** Called on blur. Use for inline commit. */
  onBlurCommit?: () => void;
  /** Keyboard handler — forwarded for Enter/Escape. */
  onKeyDown?: (e: React.KeyboardEvent) => void;
  /** Auto-focus on mount (inline editing). */
  autoFocus?: boolean;
}

// Segment metadata: positions in "MM/DD/YYYY" and digit count
const SEGS = [
  { start: 0, end: 2, digits: 2 },  // MM  → positions 0‑1
  { start: 3, end: 5, digits: 2 },  // DD  → positions 3‑4
  { start: 6, end: 10, digits: 4 }, // YYYY → positions 6‑9
] as const;

type SegIdx = 0 | 1 | 2;

function segFromPos(pos: number): SegIdx {
  if (pos <= 2) return 0;
  if (pos <= 5) return 1;
  return 2;
}

function selectSeg(input: HTMLInputElement, seg: SegIdx): void {
  const s = SEGS[seg];
  requestAnimationFrame(() => input.setSelectionRange(s.start, s.end));
}

/** Parse "MM/DD/YYYY" → ["MM","DD","YYYY"], or ["","",""] if invalid. */
function parseDisplay(val: string): [string, string, string] {
  if (val && val.length === 10 && val[2] === "/" && val[5] === "/") {
    return [val.slice(0, 2), val.slice(3, 5), val.slice(6, 10)];
  }
  return ["", "", ""];
}

/** Build the display string from committed parts + in-progress buffer. */
function buildDisplay(
  parts: [string, string, string],
  activeSeg: SegIdx,
  buf: string,
): string {
  const segs = parts.map((v, i) => {
    const pad = "_".repeat(SEGS[i as SegIdx].digits);
    if (i === activeSeg && buf.length > 0) {
      // Show what's been typed so far for this segment
      return (buf + pad).slice(0, SEGS[i as SegIdx].digits);
    }
    return v.length > 0 ? v : pad;
  });
  return `${segs[0]}/${segs[1]}/${segs[2]}`;
}

/* ── Component ─────────────────────────────────────────────────── */

export function DateInput({
  value,
  onChange,
  className = "form-input",
  error,
  placeholder = "MM/DD/YYYY",
  onBlurCommit,
  onKeyDown: externalKeyDown,
  autoFocus,
}: DateInputProps) {
  const [parts, setParts] = useState<[string, string, string]>(
    () => parseDisplay(value),
  );
  const [activeSeg, setActiveSeg] = useState<SegIdx>(0);
  const [buf, setBuf] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  // Sync from parent when value changes externally
  useEffect(() => {
    setParts(parseDisplay(value));
    setBuf("");
  }, [value]);

  function emitParts(p: [string, string, string]) {
    if (p.every((v, i) => v.length === SEGS[i as SegIdx].digits)) {
      onChange(`${p[0]}/${p[1]}/${p[2]}`);
    } else {
      onChange("");
    }
  }

  /** Switch active segment and clear the in-progress buffer. */
  function moveTo(seg: SegIdx) {
    setActiveSeg(seg);
    setBuf("");
    if (ref.current) selectSeg(ref.current, seg);
  }

  function handleFocus() {
    moveTo(0);
  }

  function handleClick(e: React.MouseEvent<HTMLInputElement>) {
    const pos = e.currentTarget.selectionStart ?? 0;
    const seg = segFromPos(pos);
    setActiveSeg(seg);
    setBuf("");
    selectSeg(e.currentTarget, seg);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const isDigit = e.key >= "0" && e.key <= "9";

    // ── Digit input ───────────────────────────────────────────────
    if (isDigit) {
      e.preventDefault();
      const newBuf = buf + e.key;
      const maxLen = SEGS[activeSeg].digits;

      if (newBuf.length === maxLen) {
        // Segment complete — commit and auto-advance
        const next = [...parts] as [string, string, string];
        next[activeSeg] = newBuf;
        setParts(next);
        setBuf("");
        emitParts(next);
        if (activeSeg < 2) {
          const nextSeg = (activeSeg + 1) as SegIdx;
          setActiveSeg(nextSeg);
          if (ref.current) selectSeg(ref.current, nextSeg);
        } else {
          if (ref.current) selectSeg(ref.current, activeSeg);
        }
      } else {
        setBuf(newBuf);
        if (ref.current) selectSeg(ref.current, activeSeg);
      }
      return;
    }

    // ── Backspace ─────────────────────────────────────────────────
    if (e.key === "Backspace") {
      e.preventDefault();
      if (buf.length > 0) {
        // Remove last typed digit from buffer
        setBuf(buf.slice(0, -1));
        if (ref.current) selectSeg(ref.current, activeSeg);
      } else {
        // Clear committed value for this segment, step back
        const next = [...parts] as [string, string, string];
        next[activeSeg] = "";
        setParts(next);
        emitParts(next);
        if (activeSeg > 0) {
          moveTo((activeSeg - 1) as SegIdx);
        } else {
          if (ref.current) selectSeg(ref.current, activeSeg);
        }
      }
      return;
    }

    // ── Segment navigation ────────────────────────────────────────
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (activeSeg > 0) moveTo((activeSeg - 1) as SegIdx);
      return;
    }

    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (activeSeg < 2) moveTo((activeSeg + 1) as SegIdx);
      return;
    }

    if (e.key === "Tab") {
      if (!e.shiftKey && activeSeg < 2) {
        e.preventDefault();
        moveTo((activeSeg + 1) as SegIdx);
      } else if (e.shiftKey && activeSeg > 0) {
        e.preventDefault();
        moveTo((activeSeg - 1) as SegIdx);
      }
      // Otherwise let Tab/Shift+Tab move focus to the next form field
      return;
    }

    // ── Enter / Escape — flush buffer then forward ────────────────
    if (e.key === "Enter" || e.key === "Escape") {
      if (e.key === "Enter" && buf.length > 0) {
        // Pad and commit the partial buffer before letting caller save
        const next = [...parts] as [string, string, string];
        next[activeSeg] = buf.padStart(SEGS[activeSeg].digits, "0");
        if (next.every((v, i) => v.length === SEGS[i as SegIdx].digits)) {
          onChange(`${next[0]}/${next[1]}/${next[2]}`);
        }
      }
      externalKeyDown?.(e);
      return;
    }

    // Block all other printable characters
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const text = e.clipboardData.getData("text");
    const parsed = parseDisplay(text);
    if (parsed[0]) {
      setParts(parsed);
      setBuf("");
      emitParts(parsed);
    }
  }

  function handleBlur() {
    // Flush any partial buffer on blur (pad with leading zeros)
    if (buf.length > 0) {
      const next = [...parts] as [string, string, string];
      next[activeSeg] = buf.padStart(SEGS[activeSeg].digits, "0");
      setParts(next);
      setBuf("");
      emitParts(next);
    } else {
      emitParts(parts);
    }
    onBlurCommit?.();
  }

  const isEmpty = parts.every((v) => v === "") && buf === "";
  const display = buildDisplay(parts, activeSeg, buf);

  return (
    <div style={{ display: "contents" }}>
      <input
        ref={ref}
        className={className}
        type="text"
        inputMode="numeric"
        value={isEmpty ? "" : display}
        placeholder={placeholder}
        onChange={() => {}}  // fully controlled via onKeyDown
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onClick={handleClick}
        onBlur={handleBlur}
        onPaste={handlePaste}
        maxLength={10}
        autoFocus={autoFocus}
        style={{ caretColor: "transparent" }}
      />
      {error && (
        <span
          style={{
            color: "var(--red)",
            fontSize: "0.72rem",
            marginTop: 2,
            display: "block",
          }}
        >
          {error}
        </span>
      )}
    </div>
  );
}

/* ── Conversion helpers (re-exported from format.ts) ──────────── */

export { isoToDisplay, displayToIso } from "../../utils/format";
