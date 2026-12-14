import { followUp } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { currentUser } from "@/lib/web/session";

export const maxDuration = 120;

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ status: "signed_out" }, { status: 401 });
  if (Number(request.headers.get("content-length") ?? 0) > 16 * 1024) return Response.json({ status: "invalid", reason: "too_long" }, { status: 413 });
  const body = (await request.json().catch(() => ({}))) as { checkId?: string; question?: string };
  const res = await followUp(getWebDeps(), user, String(body.checkId ?? ""), String(body.question ?? ""));
  if (res.status === "ok") return Response.json({ status: "ok" });
  return Response.json(res, { status: res.status === "error" ? 502 : 200 });
}
