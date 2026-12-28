import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ");
}

function buildMinimalPdf(title: string, body: string): Uint8Array {
  const lines = [title, "", ...body.split(/\r?\n/)].slice(0, 52);
  const textOps = lines
    .map((line, idx) => {
      const y = 760 - idx * 13;
      const font = idx === 0 ? "/F2 13 Tf" : "/F1 10 Tf";
      return `BT ${font} 50 ${y} Td (${escapePdfText(line.slice(0, 90))}) Tj ET`;
    })
    .join("\n");

  const stream = textOps;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream, "utf8")} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    "6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

function buildWordCompatibleDoc(title: string, body: string): Uint8Array {
  const escapedBody = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, "<br/>");
  const escapedTitle = title
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><title>${escapedTitle}</title></head>
<body style="font-family: Calibri, Arial, sans-serif; line-height: 1.5; padding: 24pt;">
<h2>${escapedTitle}</h2>
<p>${escapedBody}</p>
</body>
</html>`;
  return new TextEncoder().encode(html);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "docx" ? "docx" : "pdf";

  const item = await prisma.content.findFirst({
    where: { slug, isPublished: true },
  });

  if (!item) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  if (format === "docx") {
    const bytes = buildWordCompatibleDoc(item.title, item.body);
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${item.slug}.docx"`,
      },
    });
  }

  const pdfBytes = buildMinimalPdf(item.title, item.body);
  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${item.slug}.pdf"`,
    },
  });
}
