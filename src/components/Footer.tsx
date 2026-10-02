"use client";

import { useI18n } from "@/i18n/provider";

const REPO_URL = "https://github.com/ascalotoru/setlistfm-to-youtube";

export function Footer() {
  const { dict } = useI18n();
  return (
    <footer className="w-full border-t border-border py-6 text-center text-xs text-muted">
      <p>
        {dict.app.title} · {dict.footer.note}
      </p>
      <p className="mt-1">
        © 2026 Asier Carreño · AGPL-3.0-or-later ·{" "}
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          {dict.footer.source}
        </a>
      </p>
    </footer>
  );
}

