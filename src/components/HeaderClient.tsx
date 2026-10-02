"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/i18n/provider";
import { LOCALES, type Locale, type SessionUser } from "@/lib/types";

function LocaleSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const { dict } = useI18n();

  return (
    <div className="flex items-center gap-1 text-sm">
      {LOCALES.map((option) => {
        const segments = pathname.split("/");
        segments[1] = option;
        const href = segments.join("/") || `/${option}`;
        const active = option === locale;
        return (
          <Link
            key={option}
            href={href}
            aria-current={active ? "true" : undefined}
            className={`rounded px-2 py-1 transition-colors ${
              active
                ? "bg-surface-2 text-foreground"
                : "text-muted hover:text-foreground"
            }`}
          >
            {dict.locale[option]}
          </Link>
        );
      })}
    </div>
  );
}

export function HeaderClient({
  user,
  locale,
}: {
  user: SessionUser | null;
  locale: Locale;
}) {
  const { dict } = useI18n();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="w-full border-b border-border bg-surface/60 backdrop-blur">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href={`/${locale}`} className="flex items-center gap-2 font-semibold">
          <span className="inline-block h-5 w-5 rounded-sm bg-accent" />
          <span>{dict.app.title}</span>
        </Link>

        <div className="flex items-center gap-3">
          <LocaleSwitcher locale={locale} />
          {user ? (
            <div className="flex items-center gap-2">
              {user.picture ? (
                <Image
                  src={user.picture}
                  alt=""
                  width={28}
                  height={28}
                  className="rounded-full"
                  unoptimized
                />
              ) : null}
              <span className="hidden text-sm text-muted sm:inline">{user.name}</span>
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-50"
              >
                {dict.header.logout}
              </button>
            </div>
          ) : (
            <a
              href={`/api/auth/login?next=/${locale}`}
              className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              {dict.header.login}
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
