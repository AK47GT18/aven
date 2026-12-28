import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".doc", ".txt", ".md"]);
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "admin-upload",
    limit: 20,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File too large (max 4 MB)" },
      { status: 400 }
    );
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return NextResponse.json(
      { error: "Only PDF, DOCX, DOC, TXT, or MD files are allowed" },
      { status: 400 }
    );
  }

  const safeBase = path
    .basename(file.name, ext)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "template";

  const filename = `${safeBase}-${Date.now()}${ext}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads", "templates");
  await fs.mkdir(uploadDir, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(uploadDir, filename), buffer);

  return NextResponse.json(
    {
      fileUrl: `/uploads/templates/${filename}`,
      fileFormat: ext.replace(".", ""),
      filename,
    },
    { status: 201 }
  );
}
