import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { requireAuthorizedUser } from "../../../../lib/supabase/server";

export const runtime = "nodejs";

const HIGHS_FILES: Record<string, [string, string]> = {
  "highs.mjs": ["highs/build/highs.mjs", "text/javascript; charset=utf-8"],
  "highs.js": ["highs/build/highs.js", "text/javascript; charset=utf-8"],
  "highs.wasm": ["highs/build/highs.wasm", "application/wasm"],
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ asset: string }> },
) {
  if (!(await requireAuthorizedUser())) {
    return NextResponse.json(
      { error: "Se requiere una sesión autorizada." },
      { status: 401 },
    );
  }
  const { asset } = await params;
  const entry = Object.hasOwn(HIGHS_FILES, asset) ? HIGHS_FILES[asset] : undefined;
  if (!entry) return new Response(null, { status: 404 });
  try {
    const data = await readFile(join(process.cwd(), "node_modules", entry[0]));
    return new Response(data, {
      headers: {
        "Content-Type": entry[1],
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
