import type { NextRequest } from "next/server";
import { platformGET, platformPOST } from "@/lib/platformRoute";

/**
 * 🆕 `GET · POST /api/v1/me/links/appletv` — ربطُ Apple TV ومزامنتُه وفكُّه و«ما دخل» (هجرة ٢٨٤، المهمّة ٦٥٢). البابُ نفسُه لنتفليكس
 * (`lib/platformRoute.ts`): لا جلسةَ ولا سجلَّ يصل الخادم — الدخولُ والقراءةُ في متصفّح التطبيق على جهاز العضو.
 */
export async function GET() {
  return platformGET("appletv");
}

export async function POST(req: NextRequest) {
  return platformPOST("appletv", req);
}
