import { askLettie, MAX_UPLOAD_BYTES } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { currentUser } from "@/lib/web/session";

export const maxDuration = 120;

/** Web app: a photo or PDF (optional) plus the user's own words (optional), answered once. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ status: "signed_out" }, { status: 401 });
  const form = await request.formData();
  const text = String(form.get("text") ?? "");
  const f = form.get("file");
  let file = null;
  if (f instanceof File && f.size > 0) {
    if (f.size > MAX_UPLOAD_BYTES) return Response.json({ status: "invalid", reason: "too_big" }, { status: 413 });
    file = { data: Buffer.from(await f.arrayBuffer()), mimeType: f.type || "application/octet-stream" };
  }
  const res = await askLettie(getWebDeps(), user, text, file);
  if (res.status === "ok") return Response.json({ status: "ok", checkId: res.check.id });
  return Response.json(res, { status: res.status === "error" ? 502 : 200 });
}
