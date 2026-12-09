import { ANIMATED_DIAGRAM_PRESETS, evaluateMathExpr } from "./animatedDiagram";
import type { MathSlide } from "../types";

export interface SlideValidationIssue {
  severity: "warn" | "error";
  message: string;
  fixable?: boolean;
}

function parseSimpleFraction(expr: string): { n: number; d: number } | null {
  const latexMatch = expr.match(/\\frac\s*\{\s*(-?\d+)\s*\}\s*\{\s*(\d+)\s*\}/);
  if (latexMatch) {
    const n = Number(latexMatch[1]);
    const d = Number(latexMatch[2]);
    if (Number.isFinite(n) && Number.isFinite(d) && d > 0) return { n, d };
  }
  const slashMatch = expr.match(/(?:^|[^0-9])(\d+)\s*\/\s*(\d+)(?:[^0-9]|$)/);
  if (slashMatch) {
    const n = Number(slashMatch[1]);
    const d = Number(slashMatch[2]);
    if (Number.isFinite(n) && Number.isFinite(d) && d > 0) return { n, d };
  }
  return null;
}

function parsePlainNumber(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$,\s]/g, "").trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function isValidBoundPair(minV: unknown, maxV: unknown): boolean {
  const a = Number(minV);
  const b = Number(maxV);
  return (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a) <= 1000 &&
    Math.abs(b) <= 1000 &&
    b - a >= 0.2 &&
    b - a <= 1000
  );
}

export function validateSlide(slide: MathSlide): SlideValidationIssue[] {
  const issues: SlideValidationIssue[] = [];
  const vd = slide.visualData || {};

  if (!slide.narration.trim()) {
    issues.push({
      severity: "warn",
      message: "النص المنطوق فارغ — لن يُنتَج تعليق صوتي لهذا المشهد.",
    });
  } else if (slide.narration.trim().length > 1750) {
    issues.push({
      severity: "warn",
      message: "النص المنطوق يتجاوز ١٧٥٠ حرفاً؛ يُفضّل اختصاره قليلاً لضمان جودة الصوت.",
    });
  }

  if (slide.layout === "fraction_circle") {
    const num = vd.numerator;
    const den = vd.denominator;
    if (den === undefined || den <= 0 || num === undefined || num < 0) {
      issues.push({
        severity: "error",
        message: "بيانات البسط والمقام في دائرة الكسر غير مكتملة أو غير صالحة.",
        fixable: true,
      });
    } else {
      const parsed =
        parseSimpleFraction(slide.mainExpression || "") ||
        parseSimpleFraction(slide.secondaryExpression || "");
      if (parsed && (parsed.n !== num || parsed.d !== den)) {
        issues.push({
          severity: "warn",
          message: `دائرة الكسر تعرض ${num}/${den} بينما المعادلة تحتوي ${parsed.n}/${parsed.d}.`,
          fixable: true,
        });
      } else if (num > den * 2) {
        issues.push({
          severity: "warn",
          message: "البسط أكبر بكثير من المقام داخل دائرة الكسر.",
          fixable: true,
        });
      }
    }
  }

  if (slide.layout === "right_triangle") {
    const a = parsePlainNumber(vd.sideA);
    const b = parsePlainNumber(vd.sideB);
    const c = parsePlainNumber(vd.sideC);
    if (!vd.sideA?.trim() || !vd.sideB?.trim() || !vd.sideC?.trim()) {
      issues.push({
        severity: "warn",
        message: "أحد أضلاع المثلث القائم فارغ.",
        fixable: true,
      });
    } else if (a !== null && b !== null && c !== null && a > 0 && b > 0 && c > 0) {
      if (Math.abs(a * a + b * b - c * c) > 0.15) {
        issues.push({
          severity: "error",
          message: `أطوال المثلث لا تحقق فيثاغورس (${a}² + ${b}² ≠ ${c}²).`,
          fixable: true,
        });
      }
    }
  }

  if (slide.layout === "equation_morph") {
    const stages = vd.morphStages || [];
    if (stages.length < 2) {
      issues.push({
        severity: "error",
        message: "تخطيط الحل المتتابع يحتاج إلى سطرين على الأقل.",
        fixable: true,
      });
    } else if (stages.some((st) => !st.expr?.trim())) {
      issues.push({
        severity: "warn",
        message: "أحد سطور الحل المتتابع لا يحتوي على معادلة.",
      });
    }
  }

  if (slide.layout === "area_model") {
    const required = [
      vd.topLabelA,
      vd.topLabelB,
      vd.sideLabelA,
      vd.sideLabelB,
      vd.topLeft,
      vd.topRight,
      vd.bottomLeft,
      vd.bottomRight,
    ];
    if (required.some((v) => !v || !v.trim())) {
      issues.push({
        severity: "warn",
        message: "إحدى خانات نموذج المساحة فارغة.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "split_compare") {
    if (!vd.traditionalLines?.length || !vd.shortcutLine?.trim()) {
      issues.push({
        severity: "warn",
        message: "بيانات المقارنة (التقليدي مقابل الذكي) غير مكتملة.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "find_mistake") {
    const steps = slide.steps || [];
    const idx = vd.mistakeLineIndex ?? -1;
    if (steps.length < 2 || idx < 0 || idx >= steps.length || !vd.correctionText?.trim()) {
      issues.push({
        severity: "warn",
        message: "تخطيط (أين الخطأ؟) يحتاج لسطر خطأ محدد ونص تصحيح واضح.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "animated_diagram") {
    const diag = vd.animatedDiagram;
    if (!diag) {
      issues.push({
        severity: "error",
        message: "بيانات الرسم المتحرك مفقودة.",
        fixable: true,
      });
    } else {
      if (!isValidBoundPair(diag.xMin, diag.xMax) || !isValidBoundPair(diag.yMin, diag.yMax)) {
        issues.push({
          severity: "error",
          message: "حدود محاور الرسم البياني (X/Y) غير صالحة أو مبالغ فيها.",
          fixable: true,
        });
      }
      for (const fn of diag.functions || []) {
        const testPts = [1, 2, 0.5, -1];
        const ok = testPts.some((x) => evaluateMathExpr(fn.expr, x) !== null);
        if (!ok) {
          issues.push({
            severity: "error",
            message: `تعذّر قراءة معادلة المنحنى "${fn.expr}" — استخدم صيغة مثل x^2 أو sin(x).`,
          });
        }
      }
    }
  }

  return issues;
}

export function autoFixSlide(slide: MathSlide): MathSlide {
  const vd = { ...(slide.visualData || {}) };

  if (slide.layout === "fraction_circle") {
    const parsed =
      parseSimpleFraction(slide.mainExpression || "") ||
      parseSimpleFraction(slide.secondaryExpression || "");
    if (parsed) {
      vd.numerator = Math.max(0, Math.min(24, parsed.n));
      vd.denominator = Math.max(1, Math.min(24, parsed.d));
    } else {
      const den = Math.max(1, Math.min(24, Math.round(vd.denominator || 4)));
      const num = Math.max(0, Math.min(den, Math.round(vd.numerator ?? 1)));
      vd.denominator = den;
      vd.numerator = num;
    }
  }

  if (slide.layout === "right_triangle") {
    const sideA = vd.sideA?.trim() || "3";
    const sideB = vd.sideB?.trim() || "4";
    const a = parsePlainNumber(sideA);
    const b = parsePlainNumber(sideB);
    let sideC = vd.sideC?.trim() || "?";
    if (a !== null && b !== null && a > 0 && b > 0) {
      const c = parsePlainNumber(sideC);
      if (c === null || Math.abs(a * a + b * b - c * c) > 0.15) {
        sideC = String(Math.round(Math.hypot(a, b) * 100) / 100);
      }
    }
    vd.sideA = sideA;
    vd.sideB = sideB;
    vd.sideC = sideC;
  }

  if (slide.layout === "equation_morph") {
    if (!vd.morphStages || vd.morphStages.length < 2) {
      vd.morphStages = [
        {
          expr: slide.mainExpression || "x + 3 = 8",
          movingToken: "+3",
          toToken: "-3",
          motionType: "flip_sign",
          note: "ننقل للطرف الآخر",
        },
        {
          expr: slide.secondaryExpression || "x = 5",
          note: slide.badgeText || "النتيجة النهائية",
        },
      ];
    }
  }

  if (slide.layout === "area_model") {
    const tA = vd.topLabelA?.trim() || "10";
    const tB = vd.topLabelB?.trim() || "4";
    const sA = vd.sideLabelA?.trim() || "10";
    const sB = vd.sideLabelB?.trim() || "2";
    const nTA = parsePlainNumber(tA);
    const nTB = parsePlainNumber(tB);
    const nSA = parsePlainNumber(sA);
    const nSB = parsePlainNumber(sB);
    vd.topLabelA = tA;
    vd.topLabelB = tB;
    vd.sideLabelA = sA;
    vd.sideLabelB = sB;
    vd.topLeft = vd.topLeft?.trim() || (nTA !== null && nSA !== null ? String(nTA * nSA) : `${sA}×${tA}`);
    vd.topRight = vd.topRight?.trim() || (nTB !== null && nSA !== null ? String(nTB * nSA) : `${sA}×${tB}`);
    vd.bottomLeft = vd.bottomLeft?.trim() || (nTA !== null && nSB !== null ? String(nTA * nSB) : `${sB}×${tA}`);
    vd.bottomRight = vd.bottomRight?.trim() || (nTB !== null && nSB !== null ? String(nTB * nSB) : `${sB}×${tB}`);
  }

  if (slide.layout === "split_compare") {
    vd.traditionalLabel = vd.traditionalLabel?.trim() || "الطريقة التقليدية";
    vd.shortcutLabel = vd.shortcutLabel?.trim() || "الطريقة الذهنية السريعة";
    vd.traditionalLines =
      vd.traditionalLines && vd.traditionalLines.length > 0
        ? vd.traditionalLines
        : ["الخطوة الأولى...", "الخطوة الثانية..."];
    vd.shortcutLine = vd.shortcutLine?.trim() || slide.mainExpression || "الحل السريع";
  }

  if (slide.layout === "find_mistake") {
    const steps =
      slide.steps && slide.steps.length >= 2
        ? slide.steps
        : [
            { expr: slide.mainExpression || "2(x + 3)", note: "المعطى" },
            { expr: "2x + 3", note: "فك القوس" },
          ];
    const safeIdx = Math.max(0, Math.min(steps.length - 1, vd.mistakeLineIndex ?? 1));
    vd.mistakeLineIndex = safeIdx;
    vd.correctionText = vd.correctionText?.trim() || "يجب تطبيق العملية على جميع الحدود";
    return { ...slide, steps, visualData: vd };
  }

  if (slide.layout === "animated_diagram") {
    const base = vd.animatedDiagram
      ? { ...vd.animatedDiagram }
      : JSON.parse(JSON.stringify(ANIMATED_DIAGRAM_PRESETS[0].data));
    if (!isValidBoundPair(base.xMin, base.xMax)) {
      base.xMin = -4;
      base.xMax = 4;
    }
    if (!isValidBoundPair(base.yMin, base.yMax)) {
      base.yMin = -2;
      base.yMax = 8;
    }
    vd.animatedDiagram = base;
  }

  return { ...slide, visualData: vd };
}
