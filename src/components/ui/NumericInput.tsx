import { useState, type InputHTMLAttributes } from 'react';

interface NumericInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number;
  onCommit: (nextValue: number) => void;
}

/**
 * Precision numeric field that holds local draft text while focused so users can freely
 * type multi-digit values (e.g. "350" cm) or negative coordinates ("-1.25") without
 * min/max clamping overwriting keystrokes mid-entry, and commits a single Undo entry on Enter/Blur.
 */
export function NumericInput({ value, onCommit, onBlur, onFocus, onKeyDown, ...rest }: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => String(value));

  const flushCommit = (rawText: string) => {
    const parsed = Number.parseFloat(rawText);
    if (Number.isFinite(parsed) && Math.abs(parsed - value) > 1e-6) {
      onCommit(parsed);
    }
  };

  return (
    <input
      {...rest}
      type="number"
      value={focused ? draft : String(value)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(String(value));
        onFocus?.(e);
      }}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onBlur={(e) => {
        setFocused(false);
        flushCommit(draft);
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(String(value));
          setFocused(false);
          e.currentTarget.blur();
        }
        onKeyDown?.(e);
      }}
    />
  );
}
