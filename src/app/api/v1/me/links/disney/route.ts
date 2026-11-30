import type { NextRequest } from "next/server";
import { platformGET, platformPOST } from "@/lib/platformRoute";

/**
 * 🆕 `GET · POST /api/v1/me/links/disney` — ربطُ Disney+ ومزامنتُه وفكُّه و«ما دخل» (هجرة ٢٨٥، المهمّة ٦٥٤). البابُ نفسُه لنتفليكس
 * (`lib/platformRoute.ts`): لا جلسةَ ولا سجلَّ يصل الخادم — الدخولُ والقراءةُ في متصفّح التطبيق على جهاز العضو.
 */
export async function GET() {
  return platformGET("disney");
}

export async function POST(req: NextRequest) {
  return platformPOST("disney", req);
}
