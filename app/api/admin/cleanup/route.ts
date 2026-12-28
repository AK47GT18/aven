import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session";
import {
  cleanupRedundantJobs,
  getRedundantJobsReport,
} from "@/lib/jobs-maintenance";

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const report = await getRedundantJobsReport();
  return NextResponse.json(report);
}

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const result = await cleanupRedundantJobs();
  return NextResponse.json(result);
}
