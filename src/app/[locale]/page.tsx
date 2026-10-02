import { SetlistConverter } from "@/components/SetlistConverter";
import { getSessionUser } from "@/lib/auth";

export default async function HomePage() {
  const user = await getSessionUser();

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <SetlistConverter signedIn={Boolean(user)} />
    </div>
  );
}
