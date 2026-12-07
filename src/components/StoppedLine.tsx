import { Icon } from "@/components/Icon";

/**
 * 🆕 T822 — **«وقفت عند 23:10 · Plex»** تحت أفعال صفحة العمل: سطرُ التطبيق (T821) نفسُه — خبرٌ خافتٌ لا زرّ.
 * مكوّنٌ واحدٌ لصفحتَي المسلسل والفيلم (مراجعةٌ مستقلّة: نسختان من السطر نفسِه تفترقان عند أوّل تعديل).
 */
export function StoppedLine({ text }: { text: string }) {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-13 text-muted">
      <Icon name="pause" size={14} className="shrink-0" />
      <span className="truncate">{text}</span>
    </p>
  );
}
