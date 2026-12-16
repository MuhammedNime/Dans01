import type { MathProject, MathSlide } from "../types";

/**
 * Splits a multi-slide math lesson into 2..5 standalone vertical 9:16 Shorts/Reels clips,
 * each equipped with an attention-grabbing opening hook, core concept/example slides,
 * and a closing engagement pause/challenge CTA.
 */
export function repurposeProjectToShorts(project: MathProject): MathProject[] {
  const slides = project.slides || [];
  if (slides.length <= 3) {
    return [
      {
        ...project,
        id: `${project.id}-short-1`,
        title: `${project.title} (نسخة Shorts)`,
        aspectRatio: "9:16",
        brand: {
          ...project.brand,
          overlaySettings: {
            ...project.brand.overlaySettings,
            captionHighlightStyle:
              project.brand.overlaySettings?.captionHighlightStyle || "tiktok_pop",
          },
        },
        slides: slides.map((s, idx) => ({ ...s, id: `${s.id}-sh1-${idx}` })),
      },
    ];
  }

  // Filter core teaching slides vs hooks/outros
  const hookSlide = slides.find((s) => s.layout === "hero_hook") || slides[0];
  const coreSlides = slides.filter(
    (s, i) => !(i === 0 && s.layout === "hero_hook") && s.layout !== "challenge_outro"
  );
  const outroSlide = slides.find((s) => s.layout === "challenge_outro");

  // Aim for 2..5 Shorts with ~2..3 content slides per Short
  const targetShortCount = Math.max(2, Math.min(5, Math.ceil(coreSlides.length / 2.2)));
  const chunkSize = Math.max(1, Math.ceil(coreSlides.length / targetShortCount));

  const chunks: MathSlide[][] = [];
  for (let i = 0; i < coreSlides.length; i += chunkSize) {
    chunks.push(coreSlides.slice(i, i + chunkSize));
  }

  const nowIso = new Date().toISOString();

  return chunks.map((chunk, cIdx) => {
    const partNum = cIdx + 1;
    const lead = chunk[0];
    const subHook: MathSlide = {
      id: `short-${partNum}-hook-${Date.now()}`,
      layout: "hero_hook",
      theme: lead.theme || hookSlide.theme || "dark",
      kicker: `الجزء ${partNum} من ${chunks.length}`,
      title: lead.title || project.title,
      mainExpression: lead.mainExpression || hookSlide.mainExpression || "",
      secondaryExpression: lead.secondaryExpression || "شاهد الفكرة في ثوانٍ!",
      accentPart: lead.accentPart || "",
      badgeText: lead.kicker || "قاعدة ذهبية",
      visualData: { hookStyle: "spotlight_question", cardTone: "bold_accent" },
      narration: `في هذا المقطع السريع: ${lead.title || project.title}. شاهد القاعدة الأساسية والتطبيق المباشر!`,
      steps: [],
      durationSec: 3.4,
    };

    const closingChallenge: MathSlide =
      outroSlide && cIdx === chunks.length - 1
        ? {
            ...outroSlide,
            id: `short-${partNum}-outro-${Date.now()}`,
          }
        : {
            id: `short-${partNum}-pause-${Date.now()}`,
            layout: "pause_challenge",
            theme: "navy",
            kicker: "اختبر نفسك",
            title: `تحدي الجزء ${partNum}`,
            mainExpression: lead.secondaryExpression || lead.mainExpression || "احسب النتيجة!",
            narration: "أوقف الفيديو الآن وحاول تطبيق القاعدة بنفسك واكتب النتيجة في التعليقات!",
            steps: [],
            visualData: {
              pauseChallenge: {
                questionExpr: lead.mainExpression || lead.title || "؟",
                pausePrompt: "⏸️ أوقف الفيديو الآن واحسبها في عقلك!",
                waitSeconds: 3,
                revealAnswer: lead.secondaryExpression || lead.badgeText || "✓ راجع الخطوة السابقة",
                revealRule: `القاعدة: ${lead.title || project.title}`,
              },
            },
            durationSec: 4.8,
          };

    const shortSlides: MathSlide[] = [
      subHook,
      ...chunk.map((s, sIdx) => ({
        ...s,
        id: `${s.id}-short-${partNum}-${sIdx}`,
      })),
      closingChallenge,
    ];

    return {
      ...project,
      id: `${project.id}-short-${partNum}-${Date.now()}`,
      title: `${project.title} — (مقطع ${partNum}: ${lead.title || lead.kicker})`,
      aspectRatio: "9:16",
      createdAt: nowIso,
      brand: {
        ...project.brand,
        overlaySettings: {
          ...project.brand.overlaySettings,
          captionHighlightStyle:
            project.brand.overlaySettings?.captionHighlightStyle || "tiktok_pop",
        },
        visualStyle: {
          ...(project.brand.visualStyle || {}),
          seamlessLoop: true,
        },
      },
      slides: shortSlides,
    };
  });
}
