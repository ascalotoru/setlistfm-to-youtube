import { getSessionUser } from "@/lib/auth";
import type { Locale } from "@/lib/types";
import { HeaderClient } from "./HeaderClient";

export async function Header({ locale }: { locale: Locale }) {
  const user = await getSessionUser();
  return <HeaderClient user={user} locale={locale} />;
}
