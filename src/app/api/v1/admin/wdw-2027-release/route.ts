import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { requireSession } from "@/server/auth/session";
import { previewWdwRelease, applyWdwRelease, previewWdwMedia, applyWdwMedia } from "@/server/series/wdw2027Release";

const weekSchema = z.enum(["W02", "W03", "W04", "W05", "W06", "W07", "W08"]);
export async function POST(request: Request) {
  try {
    const { userId, roles } = await requireSession();
    if (!roles.includes("SUPERADMIN")) return NextResponse.json({ ok: false, error: "SuperAdmin access required." }, { status: 403 });
    // Replit terminates TLS at its proxy, so request.url may use the internal
    // service origin. Keep an exact origin allowlist rather than trusting an
    // arbitrary forwarded host or disabling the CSRF check.
    const allowedOrigins = new Set([
      new URL(request.url).origin,
      "https://www.okuhospitalitygroup.com",
      "https://okuhospitalitygroup.com",
    ]);
    if (!allowedOrigins.has(request.headers.get("origin") ?? "")) return NextResponse.json({ ok: false, error: "Same-origin request required." }, { status: 403 });
    const input = z.discriminatedUnion("action", [
      z.object({ action: z.literal("preview"), week: weekSchema }).strict(),
      z.object({ action: z.literal("apply"), week: weekSchema, digest: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
      z.object({ action: z.literal("preview-media"), week: weekSchema }).strict(),
      z.object({ action: z.literal("apply-media"), week: weekSchema, digest: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
    ]).parse(await request.json());
    const data = input.action === "preview" ? await previewWdwRelease(input.week)
      : input.action === "apply" ? await applyWdwRelease(input.week, input.digest, userId)
      : input.action === "preview-media" ? await previewWdwMedia(input.week)
      : await applyWdwMedia(input.week, input.digest, userId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    const status = error instanceof z.ZodError ? 400 : error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 500;
    if (status === 500) console.error("WDW programme release failed", error);
    return NextResponse.json({ ok: false, error: status < 500 && error instanceof Error ? error.message : "Release failed; the transaction was rolled back. Check the production schema and retry the preview." }, { status });
  }
}
