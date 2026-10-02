"use client";

import { useI18n } from "@/i18n/provider";
import type { ConverterOptions } from "@/lib/types";

interface OptionDef {
  key: keyof ConverterOptions;
  label: string;
  hint: string;
}

export function OptionsPanel({
  options,
  onChange,
  disabled,
}: {
  options: ConverterOptions;
  onChange: (next: ConverterOptions) => void;
  disabled?: boolean;
}) {
  const { dict } = useI18n();

  const items: OptionDef[] = [
    {
      key: "includeMainTapes",
      label: dict.options.mainTapes,
      hint: dict.options.mainTapesHint,
    },
    {
      key: "includeForeignTapes",
      label: dict.options.foreignTapes,
      hint: dict.options.foreignTapesHint,
    },
    {
      key: "coverOriginals",
      label: dict.options.coverOriginals,
      hint: dict.options.coverOriginalsHint,
    },
    {
      key: "splitMedleys",
      label: dict.options.splitMedleys,
      hint: dict.options.splitMedleysHint,
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <label
          key={item.key}
          className={`flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface-2/40 p-3 transition-colors hover:bg-surface-2 ${
            disabled ? "cursor-not-allowed opacity-60" : ""
          }`}
        >
          <input
            type="checkbox"
            checked={options[item.key]}
            disabled={disabled}
            onChange={(event) =>
              onChange({ ...options, [item.key]: event.target.checked })
            }
            className="mt-1 h-4 w-4 accent-[var(--accent)]"
          />
          <span>
            <span className="block text-sm font-medium">{item.label}</span>
            <span className="block text-xs text-muted">{item.hint}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
