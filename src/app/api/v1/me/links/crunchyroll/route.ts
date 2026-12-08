import type { NextRequest } from "next/server";
import { platformGET, platformPOST } from "@/lib/platformRoute";

/**
 * 🆕 `GET · POST /api/v1/me/links/crunchyroll` — ربطُ كرانشي رول ومزامنتُه وفكُّه و«ما دخل» (هجرة ٣١٥، المهمّة ٨٥٦). البابُ نفسُه
 * لنتفليكس (`lib/platformRoute.ts`): لا جلسةَ ولا سجلَّ يصل الخادم — الدخولُ والقراءةُ في متصفّح التطبيق على جهاز العضو.
 */
export async function GET() {
  return platformGET("crunchyroll");
}

export async function POST(req: NextRequest) {
  return platformPOST("crunchyroll", req);
}
