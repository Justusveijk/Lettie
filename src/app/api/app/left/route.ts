import { counterOf, planView } from "@/lib/web/plan-view";
import { currentUser } from "@/lib/web/session";

/** How many questions are left, for the counter in the top bar. The bar stays put between screens, so it asks. */
export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ status: "signed_out" }, { status: 401 });
  return Response.json(counterOf(await planView(user)));
}
