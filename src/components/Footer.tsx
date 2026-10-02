"use client";

import { useI18n } from "@/i18n/provider";

export function Footer() {
  const { dict } = useI18n();
  return (
    <footer className="w-full border-t border-border py-6 text-center text-xs text-muted">
      <p>
        {dict.app.title} · {dict.footer.note}
      </p>
    </footer>
  );
}
