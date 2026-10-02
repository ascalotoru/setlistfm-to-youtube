"use client";

import { useI18n } from "@/i18n/provider";
import type { QuotaEstimate } from "@/lib/types";

export function QuotaBanner({
  quota,
  capped,
}: {
  quota: QuotaEstimate;
  capped: boolean;
}) {
  const { dict, locale } = useI18n();
  const number = new Intl.NumberFormat(locale).format;

  return (
    <div className="rounded-lg border border-border bg-surface-2/40 p-3 text-sm">
      <p className="text-muted">
        <span className="font-medium text-foreground">{dict.quota.title}: </span>
        {dict.quota.estimated
          .replace("{units}", number(quota.total))
          .replace("{daily}", number(10000))}
      </p>
      {capped ? (
        <p className="mt-1 text-amber-400">
          {dict.quota.capped.replace("{cap}", number(quota.cap))}
        </p>
      ) : quota.total > 7000 ? (
        <p className="mt-1 text-amber-400">{dict.quota.warning}</p>
      ) : null}
    </div>
  );
}
