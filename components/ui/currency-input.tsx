"use client";

import { useEffect, useLayoutEffect, useRef, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { digitsOnly, formatNumber } from "@/lib/format/number";

/**
 * A grouped amount input: it shows `۱۲٬۵۰۰٬۰۰۰`, but stores `12500000`.
 *
 * The separators live only in the rendered string. Every keystroke collapses to
 * digits (`digitsOnly` also normalises a Persian/Arabic keyboard) and is handed
 * back to the caller as a plain number, so nothing grouped ever reaches form
 * state or the backend.
 *
 * It is controlled rather than registered: the value has to be reformatted on
 * each keystroke, which a native number input cannot do (it rejects separators).
 */

type CurrencyInputProps = Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "type"
> & {
  value: number;
  onChange: (value: number) => void;
};

const DIGIT = /[0-9۰-۹٠-٩]/;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function CurrencyInput({
  value,
  onChange,
  placeholder = "۰",
  ...props
}: CurrencyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingDigitIndex = useRef<number | null>(null);

  const display = value > 0 ? formatNumber(value) : "";

  // Reformatting moves the caret to the end; put it back where the digit count
  // says it belongs so editing the middle of a long number does not jump.
  useIsomorphicLayoutEffect(() => {
    const input = inputRef.current;
    const target = pendingDigitIndex.current;
    if (!input || target === null) return;
    pendingDigitIndex.current = null;

    if (target === 0) {
      input.setSelectionRange(0, 0);
      return;
    }

    let seen = 0;
    let position = display.length;
    for (let i = 0; i < display.length; i += 1) {
      if (DIGIT.test(display[i])) {
        seen += 1;
        if (seen === target) {
          position = i + 1;
          break;
        }
      }
    }
    input.setSelectionRange(position, position);
  }, [display]);

  return (
    <Input
      {...props}
      ref={inputRef}
      type="text"
      inputMode="numeric"
      dir="ltr"
      placeholder={placeholder}
      value={display}
      onChange={(event) => {
        const raw = event.target.value;
        const caret = event.target.selectionStart ?? raw.length;
        pendingDigitIndex.current = digitsOnly(raw.slice(0, caret)).length;
        const digits = digitsOnly(raw);
        onChange(digits === "" ? 0 : Number(digits));
      }}
    />
  );
}
