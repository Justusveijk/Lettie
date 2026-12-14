import { ipKey } from "@/lib/limits";
import { askLettie, MAX_UPLOAD_BYTES } from "@/lib/web/ask";
import { getWebDeps } from "@/lib/web/deps";
import { currentUser } from "@/lib/web/session";

export const maxDuration = 120;

/** Web app: photos (up to 5 pages) or a PDF (optional) plus the user's own words (optional), answered once. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ status: "signed_out" }, { status: 401 });
  // Refuse oversized bodies before reading them into memory.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 256 * 1024) {
    return Response.json({ status: "invalid", reason: "too_big" }, { status: 413 });
  }
  const form = await request.formData();
  const text = String(form.get("text") ?? "");
  const parts = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (parts.reduce((n, f) => n + f.size, 0) > MAX_UPLOAD_BYTES) {
    return Response.json({ status: "invalid", reason: "too_big" }, { status: 413 });
  }
  const files = await Promise.all(
    parts.map(async (f) => ({ data: Buffer.from(await f.arrayBuffer()), mimeType: f.type || "application/octet-stream" })),
  );
  const res = await askLettie(getWebDeps(), user, text, files, { ipKey: ipKey(request.headers) });
  if (res.status === "ok") return Response.json({ status: "ok", checkId: res.check.id });
  return Response.json(res, { status: res.status === "error" ? 502 : 200 });
}
