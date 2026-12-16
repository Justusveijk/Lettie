import { ipKey } from "@/lib/limits";
import { answerFor, askLettie, isRequestId, MAX_UPLOAD_BYTES } from "@/lib/web/ask";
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
  const rid = form.get("rid");
  const res = await askLettie(getWebDeps(), user, text, files, {
    ipKey: ipKey(request.headers),
    requestId: isRequestId(rid) ? rid : undefined,
  });
  if (res.status === "ok") return Response.json({ status: "ok", checkId: res.check.id });
  return Response.json(res, { status: res.status === "error" ? 502 : 200 });
}

/**
 * Is the answer for this request ready? The browser asks this when it lost the connection while
 * Lettie was working (phone locked, app in the background), so the answer still shows up.
 */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ status: "signed_out" }, { status: 401 });
  const rid = new URL(request.url).searchParams.get("rid");
  if (!isRequestId(rid)) return Response.json({ status: "invalid" }, { status: 400 });
  const check = await answerFor(getWebDeps(), user, rid);
  return Response.json(check ? { status: "ok", checkId: check.id } : { status: "pending" }, { headers: { "Cache-Control": "no-store" } });
}
