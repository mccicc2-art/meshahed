import React from "react";
import { AppearanceScreen } from "./AppearanceScreen";
import { ContentScreen } from "./ContentScreen";
import { PrivacyScreen } from "./PrivacyScreen";
import { NotificationsScreen, HelpScreen, AboutScreen, AccountScreen } from "./SmallScreens";
import { ProfileEditScreen } from "./ProfileEditScreen";
import { VerifyScreen } from "./VerifyScreen";
import { CustomizeScreen } from "./CustomizeScreen";
import { InvitesScreen } from "./InvitesScreen";
import { ImportScreen } from "./ImportScreen";
import { WidgetScreen } from "./WidgetScreen";
import { FeaturesScreen } from "./FeaturesScreen";
import { PlusScreen } from "./PlusScreen";
import { SupportersScreen } from "./SupportersScreen";
import { HomeServersScreen } from "./HomeServersScreen";
import { HomeDeviceScreen, KodiDeviceScreen, NuvioDeviceScreen, StremioDeviceScreen } from "../links/DeviceScreens";
import { LinkIntroScreen } from "../links/LinkIntroScreen";
import { LinksScreen } from "../links/LinksScreen";
import { NetflixScreen } from "../links/netflix/NetflixScreen";
import { OsnScreen } from "../links/osn/OsnScreen";
import { ShahidScreen } from "../links/shahid/ShahidScreen";
import { PrimeScreen } from "../links/prime/PrimeScreen";
import { AtvScreen } from "../links/appletv/AtvScreen";
import { DisneyScreen } from "../links/disney/DisneyScreen";
import { CrunchyrollScreen } from "../links/crunchyroll/CrunchyrollScreen";
import { useLinks } from "../links/api";
import { LegalScreen } from "./LegalScreen";


/**
 * 🆕 T729 — **خريطةُ أقسام الإعدادات الواحدة**: كانت في ملفّ المسار، ويقرؤها الآن المسارُ وتقسيمُ الآيباد (`SettingsSplit`) معاً — لا نسخةٌ ثانية.
 * `/settings/[section]` — صفحةٌ لكلِّ قسم كما في الويب (D-462: الرابطُ يقول أين أنت، والرجوعُ يعني الرجوع).
 */
export const SCREENS = {
  appearance: AppearanceScreen,
  content: ContentScreen,
  privacy: PrivacyScreen,
  notifications: NotificationsScreen,
  help: HelpScreen,
  about: AboutScreen,
  account: AccountScreen,
  /* 🆕 Phase 11-I · I3 — تعديلُ الملفّ (D-1106) والتوثيقُ (D-1107) صارا أصليّين */
  /* 🆕 T892 — بوجهَي «البيانات | التخصيص» (`ProfileEditScreen`) */
  profile: ProfileEditScreen,
  verify: VerifyScreen,
  /* 🆕 D-1112 — «الرئيسيّة والملفّ» صارت أصليّة */
  home: CustomizeScreen,
  /* 🆕 D-1360 (V-C · C4) — «الدعوات والمكافآت»: تبويبُ الأصدقاء أصليّ؛ الشركاءُ بابٌ ويبيٌّ من داخله */
  invites: InvitesScreen,
  /* 🆕 D-1369 (V-C · C6) — «الاستيراد والتصدير» أصليّة */
  import: ImportScreen,
  /* 🆕 ودجت لوبز (خطّةُ v2) — الإعدادُ والمعاينةُ والتخطيطات أصليّةٌ من أوّل يوم */
  widget: WidgetScreen,
  /* 🆕 «لا ويب في التطبيق» ١ — «المميزات» أصليّةٌ من سجلِّ النواة نفسِه (كانت بابَ `/features`) */
  features: FeaturesScreen,
  /* 🆕 «لا ويب في التطبيق» ٤ — Loopz+ والاشتراك شاشةٌ واحدة (كلُّ أبواب `/plus` والفوترة عبر `shell.nativeDoor`) */
  plus: PlusScreen,
  /* 🆕 D-gold-perks — لوحةُ داعمي لوبز (أعضاء Gold)، يفتحها زرُّ «اللوحة» في صفحة الاشتراك وسطرُ «داعم لوبز منذ» في الملفّ */
  supporters: SupportersScreen,
  /* 🆕 هجرة ٢٣٧ — صفحةٌ لكلِّ جهازٍ برابطه (وقبل الهجرة تعرض كلٌّ منها الشاشةَ القديمة)، و«اربط أجهزتك» قبل الاشتراك */
  stremio: StremioDeviceScreen,
  /* 🆕 هجرة ٢٦٧ — Nuvio: إضافةُ Stremio نفسُها برابطه وخانته */
  nuvio: NuvioDeviceScreen,
  plex: () => <HomeDeviceScreen kind="plex" />,
  jellyfin: () => <HomeDeviceScreen kind="jellyfin" />,
  emby: () => <HomeDeviceScreen kind="emby" />,
  kodi: KodiDeviceScreen,
  "link-intro": LinkIntroScreen,
  /* 🆕 هجرة ٢٦٥ — صفحةُ نتفليكس (الفكرة «ب»): الموافقةُ والدخولُ وسؤالُ الاستيراد والمزامنة */
  netflix: NetflixScreen,
  /* 🆕 هجرة ٢٦٨ — صفحةُ OSN+: صفحةُ المنصّة نفسُها */
  osn: OsnScreen,
  /* 🆕 هجرة ٢٧١ — صفحةُ شاهد: صفحةُ المنصّة نفسُها */
  shahid: ShahidScreen,
  prime: PrimeScreen,
  /* 🆕 هجرة ٢٨٤ — صفحةُ Apple TV: صفحةُ المنصّة نفسُها */
  appletv: AtvScreen,
  /* 🆕 هجرة ٢٨٥ — صفحةُ Disney+: صفحةُ المنصّة نفسُها */
  disney: DisneyScreen,
  /* 🆕 هجرة ٣١٥ — صفحةُ Crunchyroll: صفحةُ المنصّة نفسُها */
  crunchyroll: CrunchyrollScreen,
  /* «سيرفرات البيت» (هجرة ٢٣٥) — رابطٌ قديمٌ قد يفتحها: قبل الهجرة شاشتُها، وبعدها المدار */
  "home-servers": HomeServersEntry,
  /* 🆕 T752 — الخصوصيّةُ والشروطُ قسمان في تقسيم الآيباد (الصورةُ المعتمدة r15-legal): مسارُهما `/legal/[doc]` يبقى للجوال ولشاشة الدخول */
  "legal-privacy": () => <LegalScreen doc="privacy" />,
  "legal-terms": () => <LegalScreen doc="terms" />,
} as const;

/** بابُ «سيرفرات البيت» القديم: الشاشةُ نفسُها قبل الهجرة، والمدارُ بعدها */
function HomeServersEntry() {
  const links = useLinks();
  if ((links.data && !links.data.ready) || (!links.data && links.isError)) return <HomeServersScreen />;
  return <LinksScreen />;
}

export type SettingsSection = keyof typeof SCREENS;

/** 🆕 T729 — أقسامُ القائمة (صفوفُها تضيء في تقسيم الآيباد) */
export const MENU_SECTIONS = new Set<string>(["profile", "account", "appearance", "notifications", "content", "widget", "privacy", "import", "about"]);
/**
 * 🆕 T752 (الآيباد — الصورُ المعتمدة r15-set-customize/-help/-features/-verify/-supporters/-legal و r24-rewards) — **صفحاتٌ تُفتح داخل التقسيم
 * وليست صفوفاً في القائمة**: كانت تُفتح صفحةً كاملةً بصفوفٍ عرضُها نحو ١٢٩٠. تُرسم في لوح القسم، والقائمةُ تضيء صفَّ أبيها إن كان لها أب.
 * صفحاتُ الربط والمنصّات تبقى صفحةً كاملة (تصاميمُها المعتمدة كاملة).
 */
export const SPLIT_SECTIONS = new Set<string>([...MENU_SECTIONS, "home", "help", "features", "verify", "supporters", "invites", "legal-privacy", "legal-terms"]);
/** T752 — صفُّ القائمة الذي يضيء لصفحةٍ ليست صفّاً: «المميزات» والقانونيّتان تحت «عن Loopz»، والتوثيقُ تحت «الحساب» */
export const PARENT_ROW: Partial<Record<string, string>> = { features: "about", "legal-privacy": "about", "legal-terms": "about", verify: "account" };
