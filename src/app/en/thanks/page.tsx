import { Footer, Header } from "@/components/chrome";
import { StartCard } from "@/components/start-card";
import { getDeps } from "@/lib/deps";
import { verifyToken } from "@/lib/privacy";


export default async function Thanks({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const token = verifyToken<{ f: string }>(f, "thanks");
  const family = token ? await getDeps().store.getFamily(token.f) : null;
  return (
    <div lang="en">
      <Header lang="en" />
      <main className="page">
        <div className="wrap">
          <h1>Thank you</h1>
          {family ? (
            <>
              <p>
                Your family plan is set up. We&rsquo;ll email you when US text messaging opens. Family members with a Dutch or
                Belgian number can start on WhatsApp right away:
              </p>
              <StartCard family={family} lang="en" />
            </>
          ) : (
            <p>This link doesn&rsquo;t work. Please email us and we&rsquo;ll sort it out.</p>
          )}
        </div>
      </main>
      <Footer lang="en" />
    </div>
  );
}

// Reads the query string or the database on every request.
export const instant = false;
