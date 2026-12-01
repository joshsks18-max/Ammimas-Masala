"use client";

export function QtyStepper({
  value,
  onChange,
  min = 1,
  max = 50,
  label,
  tone = "light",
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  label: string;
  tone?: "light" | "dark";
}) {
  const border = tone === "dark" ? "border-ivory/40" : "border-mauve/60";
  const btn = "grid h-10 w-10 place-items-center rounded-full text-lg leading-none transition-colors disabled:opacity-35";
  const hover = tone === "dark" ? "hover:bg-ivory/10" : "hover:bg-lavender-soft";
  return (
    <div role="group" aria-label={label} className={`inline-flex items-center rounded-full border-[1.5px] ${border}`}>
      <button type="button" className={`${btn} ${hover}`} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="Decrease quantity">
        −
      </button>
      <output className="w-8 text-center font-semibold tabular-nums" aria-live="polite">
        {value}
      </output>
      <button type="button" className={`${btn} ${hover}`} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Increase quantity">
        +
      </button>
    </div>
  );
}
