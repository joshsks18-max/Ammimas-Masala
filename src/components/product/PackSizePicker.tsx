"use client";

import type { CardVariant } from "./usePurchase";

export function PackSizePicker({
  variants,
  value,
  onChange,
  eligibleSize,
  offerLabel,
  name,
}: {
  variants: CardVariant[];
  value: number | undefined;
  onChange: (id: number) => void;
  eligibleSize: string | null;
  offerLabel: string;
  name: string;
}) {
  return (
    <fieldset>
      <legend className="sr-only">Pack size for {name}</legend>
      <div className="grid grid-cols-3 gap-2">
        {variants.map((v) => {
          const checked = v.id === value;
          const id = `pack-${name.replace(/\W+/g, "-")}-${v.id}`;
          return (
            <label
              key={v.id}
              htmlFor={id}
              className={`relative flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] px-2 py-2 text-center text-sm font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-plum ${
                checked ? "border-plum bg-plum text-white" : "border-mauve/60 bg-white hover:border-plum"
              } ${v.stock <= 0 ? "opacity-60" : ""}`}
            >
              <input id={id} type="radio" name={`pack-${name}`} className="sr-only" checked={checked} onChange={() => onChange(v.id)} />
              {v.size}
              {v.size === eligibleSize && (
                <span className={`mt-0.5 text-[11px] font-bold ${checked ? "text-turmeric" : "text-chilli"}`}>+{offerLabel.replace(/\s*FREE/i, "")} free</span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
