import { appStoreOf } from "@/lib/app-stores";
import { config } from "@/lib/config";
import { mailPlanCancelled } from "@/lib/mails";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { verifyToken } from "@/lib/privacy";

/** Online cancellation (the link Lettie sends after OPZEGGEN). */
export async function POST(request: Request) {
  const form = await request.formData();
  const token = verifyToken<{ u: string }>(String(form.get("t") ?? ""), "cancel");
  if (!token) return Response.redirect(`${config.baseUrl}/opzeggen?status=invalid`, 303);
  const deps = getDeps();
  const { store } = deps;
  const user = await store.getUser(token.u);
  const family = user?.familyId ? await store.getFamily(user.familyId) : null;
  if (!family || family.status === "cancelled") return Response.redirect(`${config.baseUrl}/opzeggen?status=none`, 303);
  // Bought in the phone app: only the person themselves can stop that, at Apple or Google.
  const appStore = appStoreOf(family);
  if (appStore) return Response.redirect(`${config.baseUrl}/opzeggen?status=${appStore}`, 303);
  await getPaymentProvider(family.currency).cancel(family);
  await mailPlanCancelled(deps, await store.updateFamily(family.id, { status: "cancelled" }));
  return Response.redirect(`${config.baseUrl}/opzeggen?status=done`, 303);
}
