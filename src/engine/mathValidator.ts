import { ANIMATED_DIAGRAM_PRESETS, evaluateMathExpr } from "./animatedDiagram";
import {
  buildLongDivisionDataObject,
  extractDivisionOperandsFromExpr,
} from "./longDivisionTimeline";
import {
  buildSticksMathDataObject,
  extractSticksOperandsFromExpr,
} from "./sticksMathTimeline";
import {
  buildVerticalArithmeticDataObject,
  extractVerticalOperands,
} from "./verticalArithmeticTimeline";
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

function normalizeToEvalExpr(raw: string): string {
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
  let s = (raw || "").replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
  s = s
    .replace(/٫/g, ".")
    .replace(/−|–/g, "-")
    .replace(/×|·/g, "*")
    .replace(/÷/g, "/")
    .replace(/√/g, "\\sqrt")
    .replace(/π/g, "pi")
    .replace(/\$/g, "")
    .replace(/\\left|\\right/g, "")
    .replace(/\\text\s*\{[^}]*\}/g, " ")
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi/g, "pi")
    .replace(/\\(sin|cos|tan|ln|log|abs)\b/g, "$1");

  // Map common Arabic algebraic letters to x/y/z/a/b/c
  const varMap: Record<string, string> = {
    س: "x",
    ص: "y",
    ع: "z",
    ن: "n",
    أ: "a",
    ب: "b",
    ج: "c",
  };
  s = s.replace(/[سصعنأبج]/g, (ch) => varMap[ch] || ch);

  // Convert \frac{a}{b} -> ((a)/(b)) up to 3 levels deep
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "(($1)/($2))");
    if (next === s) break;
    s = next;
  }
  // Convert \sqrt{a} -> sqrt(a)
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(/\\sqrt(?:\[[^\]]*\])?\s*\{([^{}]+)\}/g, "sqrt($1)");
    if (next === s) break;
    s = next;
  }
  return s.replace(/[{}]/g, "").trim();
}

function extractUnknownVars(evalExpr: string): string[] {
  const stripped = evalExpr.replace(/\b(sin|cos|tan|sqrt|abs|ln|log|exp|pi|e)\b/gi, "");
  const matches = stripped.match(/[a-zA-Z]/g) || [];
  return Array.from(new Set(matches.map((m) => m.toLowerCase())));
}

function roundShort(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function hasBalancedDelimiters(expr: string): { balanced: boolean; reason?: string } {
  const cleaned = (expr || "").replace(/\\(\{|\}|\(|\))/g, "");
  let parenDepth = 0;
  let braceDepth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "(") parenDepth++;
    else if (ch === ")") {
      parenDepth--;
      if (parenDepth < 0) {
        return { balanced: false, reason: "يوجد قوس إغلاق ')' إضافي دون قوس فتح." };
      }
    } else if (ch === "{") braceDepth++;
    else if (ch === "}") {
      braceDepth--;
      if (braceDepth < 0) {
        return { balanced: false, reason: "يوجد قوس معقوف '}' إضافي في الصيغة." };
      }
    }
  }
  if (parenDepth > 0) {
    return { balanced: false, reason: "يوجد قوس '(' مفتوح غير مغلق." };
  }
  if (braceDepth > 0) {
    return { balanced: false, reason: "يوجد قوس معقوف '{' مفتوح غير مغلق." };
  }
  return { balanced: true };
}

function validateEquationChain(exprs: string[]): SlideValidationIssue[] {
  const issues: SlideValidationIssue[] = [];
  let solvedVar: { name: string; val: number } | null = null;

  // Detect a final solved assignment like "x = 5" or "5 = x"
  for (let i = exprs.length - 1; i >= 0; i--) {
    const raw = exprs[i] || "";
    if (/(≠|≈|≤|≥|<|>|→|\\neq|\\approx|\\le|\\ge|\\rightarrow|\\pm|±)/.test(raw)) continue;
    const parts = raw.split("=");
    if (parts.length !== 2) continue;
    const left = normalizeToEvalExpr(parts[0]);
    const right = normalizeToEvalExpr(parts[1]);
    if (/^[a-zA-Z]$/.test(left) && extractUnknownVars(right).length === 0) {
      const val = evaluateMathExpr(right, 0);
      if (val !== null) {
        solvedVar = { name: left.toLowerCase(), val };
        break;
      }
    } else if (/^[a-zA-Z]$/.test(right) && extractUnknownVars(left).length === 0) {
      const val = evaluateMathExpr(left, 0);
      if (val !== null) {
        solvedVar = { name: right.toLowerCase(), val };
        break;
      }
    }
  }

  for (const raw of exprs) {
    if (!raw || /(≠|≈|≤|≥|<|>|→|\\neq|\\approx|\\le|\\ge|\\rightarrow|\\pm|±)/.test(raw)) continue;
    const parts = raw.split("=");
    if (parts.length !== 2) continue;
    let lhs = normalizeToEvalExpr(parts[0]);
    let rhs = normalizeToEvalExpr(parts[1]);
    if (!lhs || !rhs) continue;

    // Skip if either side contains unrecognized non-ASCII text (e.g., Arabic words)
    if (/[^\x00-\x7F]/.test(lhs) || /[^\x00-\x7F]/.test(rhs)) continue;

    const vars = Array.from(new Set([...extractUnknownVars(lhs), ...extractUnknownVars(rhs)]));

    if (vars.length === 0) {
      const lVal = evaluateMathExpr(lhs, 0);
      const rVal = evaluateMathExpr(rhs, 0);
      if (lVal !== null && rVal !== null && Math.abs(lVal - rVal) > 0.05) {
        issues.push({
          severity: "error",
          message: `المعادلة "${raw.trim()}" غير متوازنة حسابياً (${roundShort(lVal)} ≠ ${roundShort(rVal)}).`,
        });
      }
    } else if (solvedVar && vars.length === 1 && vars[0] === solvedVar.name) {
      const varRe = new RegExp(`(?<![a-zA-Z])${solvedVar.name}(?![a-zA-Z])`, "gi");
      const subLhs = lhs.replace(varRe, `(${solvedVar.val})`);
      const subRhs = rhs.replace(varRe, `(${solvedVar.val})`);
      const lVal = evaluateMathExpr(subLhs, 0);
      const rVal = evaluateMathExpr(subRhs, 0);
      if (lVal !== null && rVal !== null && Math.abs(lVal - rVal) > 0.08) {
        issues.push({
          severity: "error",
          message: `التعويض بـ ${solvedVar.name} = ${roundShort(solvedVar.val)} لا يحقق "${raw.trim()}" (${roundShort(lVal)} ≠ ${roundShort(rVal)}).`,
        });
      }
    }
  }

  return issues;
}

export function validateSlide(slide: MathSlide): SlideValidationIssue[] {
  const issues: SlideValidationIssue[] = [];
  const vd = slide.visualData || {};

  const delimiterTargets: string[] = [
    slide.mainExpression,
    slide.secondaryExpression || "",
    ...(slide.steps || []).map((st) => st.expr),
    ...(vd.morphStages || []).map((st) => st.expr),
    ...(vd.liveSolveSteps || []).map((st) => st.expr),
  ].filter((t) => Boolean(t && t.trim()));

  for (const expr of delimiterTargets) {
    const check = hasBalancedDelimiters(expr);
    if (!check.balanced) {
      issues.push({
        severity: "error",
        message: `خطأ صياغة في "${expr.trim()}": ${check.reason}`,
      });
      break;
    }
  }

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
    } else {
      issues.push(...validateEquationChain(stages.map((st) => st.expr)));
    }
  }

  if (slide.layout === "steps_list" && slide.steps && slide.steps.length > 0) {
    issues.push(...validateEquationChain(slide.steps.map((st) => st.expr)));
  }

  if (slide.layout === "live_solve") {
    const liveSteps = vd.liveSolveSteps || [];
    if (liveSteps.length < 2) {
      issues.push({
        severity: "error",
        message: "تخطيط الكتابة والحل المباشر يحتاج إلى سطرين على الأقل.",
        fixable: true,
      });
    } else if (liveSteps.some((st) => !st.expr?.trim())) {
      issues.push({
        severity: "warn",
        message: "أحد سطور الحل المباشر لا يحتوي على معادلة.",
      });
    } else {
      issues.push(...validateEquationChain(liveSteps.map((st) => st.expr)));
    }
  }

  if (slide.layout === "long_division") {
    const ld = vd.longDivision;
    if (!ld || !ld.dividend?.trim() || !ld.divisor?.trim() || Number(ld.divisor) <= 0) {
      issues.push({
        severity: "error",
        message: "تخطيط القسمة الطويلة يحتاج إلى مقسوم ومقسوم عليه صحيحين.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "vertical_arithmetic") {
    const va = vd.verticalArithmetic;
    if (!va || !va.operandA?.trim() || !va.operandB?.trim()) {
      issues.push({
        severity: "error",
        message: "تخطيط الحساب العمودي يحتاج إلى العدد الأول والعدد الثاني.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "sticks_math") {
    const sm = vd.sticksMath;
    if (!sm || !sm.operandA?.trim() || !sm.operandB?.trim()) {
      issues.push({
        severity: "error",
        message: "تخطيط الحساب بالعصي يحتاج إلى عددين صحيحين.",
        fixable: true,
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
    } else {
      const nTA = parsePlainNumber(vd.topLabelA);
      const nTB = parsePlainNumber(vd.topLabelB);
      const nSA = parsePlainNumber(vd.sideLabelA);
      const nSB = parsePlainNumber(vd.sideLabelB);
      if (nTA !== null && nTB !== null && nSA !== null && nSB !== null) {
        const expected = [
          { cur: parsePlainNumber(vd.topLeft), want: roundShort(nSA * nTA), name: "أعلى اليسار" },
          { cur: parsePlainNumber(vd.topRight), want: roundShort(nSA * nTB), name: "أعلى اليمين" },
          { cur: parsePlainNumber(vd.bottomLeft), want: roundShort(nSB * nTA), name: "أسفل اليسار" },
          { cur: parsePlainNumber(vd.bottomRight), want: roundShort(nSB * nTB), name: "أسفل اليمين" },
        ];
        const bad = expected.find((cell) => cell.cur === null || Math.abs(cell.cur - cell.want) > 0.05);
        if (bad) {
          issues.push({
            severity: "error",
            message: `ناتج خانة (${bad.name}) في نموذج المساحة لا يطابق حاصل الضرب (${bad.want}).`,
            fixable: true,
          });
        }
      }
    }
  }

  if (slide.layout === "number_line") {
    const minV = vd.lineMin ?? 0;
    const maxV = vd.lineMax ?? 10;
    if (!isValidBoundPair(minV, maxV)) {
      issues.push({
        severity: "error",
        message: "حدود خط الأعداد غير صالحة (يجب أن يكون الحد الأقصى أكبر من الحد الأدنى).",
        fixable: true,
      });
    } else if (
      vd.markerValue !== undefined &&
      Number.isFinite(vd.markerValue) &&
      (vd.markerValue < minV || vd.markerValue > maxV)
    ) {
      issues.push({
        severity: "warn",
        message: `قيمة المؤشر (${roundShort(vd.markerValue)}) تقع خارج نطاق خط الأعداد [${minV} .. ${maxV}].`,
        fixable: true,
      });
    }
  }

  if (slide.layout === "balance_scale" && vd.leftPan?.trim() && vd.rightPan?.trim()) {
    const chain = [`${vd.leftPan} = ${vd.rightPan}`];
    if (slide.secondaryExpression?.includes("=")) chain.push(slide.secondaryExpression);
    else if (slide.badgeText?.includes("=")) chain.push(slide.badgeText);
    issues.push(...validateEquationChain(chain));
  }

  if (slide.layout === "step_equation" && slide.mainExpression?.includes("=") && slide.secondaryExpression?.includes("=")) {
    issues.push(...validateEquationChain([slide.mainExpression, slide.secondaryExpression]));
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
        if (fn.fillUnderCurve && fn.areaToExpr?.trim()) {
          const okLow = testPts.some((x) => evaluateMathExpr(fn.areaToExpr!, x) !== null);
          if (!okLow) {
            issues.push({
              severity: "error",
              message: `تعذّر قراءة المنحنى السفلي "${fn.areaToExpr}" للتظليل.`,
            });
          }
        }
      }
    }
  }

  if (slide.layout === "geometry_angles") {
    const ga = vd.geometryAngles;
    if (!ga) {
      issues.push({
        severity: "error",
        message: "بيانات الهندسة والزوايا مفقودة.",
        fixable: true,
      });
    } else if (ga.mode === "triangle_angles") {
      const parseDeg = (raw?: string) => parsePlainNumber((raw || "").replace(/[°\s]/g, ""));
      const a = parseDeg(ga.angleA);
      const b = parseDeg(ga.angleB);
      const c = parseDeg(ga.angleC);
      if (a !== null && b !== null && c !== null && Math.abs(a + b + c - 180) > 0.5) {
        issues.push({
          severity: "error",
          message: `مجموع زوايا المثلث (${a}° + ${b}° + ${c}° = ${roundShort(a + b + c)}°) لا يساوي 180°.`,
          fixable: true,
        });
      }
    }
  }

  if (slide.layout === "venn_sets") {
    const vs = vd.vennSets;
    if (!vs || !vs.labelA?.trim() || !vs.labelB?.trim()) {
      issues.push({
        severity: "warn",
        message: "بيانات أشكال فن وتسميات المجموعتين غير مكتملة.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "sequence_pattern") {
    const sp = vd.sequencePattern;
    if (!sp || !Array.isArray(sp.terms) || sp.terms.filter((t) => t.trim()).length < 3) {
      issues.push({
        severity: "error",
        message: "تخطيط المتتالية يحتاج إلى 3 حدود على الأقل.",
        fixable: true,
      });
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

  if (slide.layout === "live_solve") {
    if (!vd.liveSolveQuestion?.trim()) {
      vd.liveSolveQuestion = slide.mainExpression || slide.title || "حل المعادلة";
    }
    if (!vd.liveSolveSteps || vd.liveSolveSteps.length < 2) {
      vd.liveSolveSteps = [
        {
          expr: slide.mainExpression || "2x + 4 = 14",
          propertyLabel: "كتابة المعطى",
          accentPart: slide.accentPart || "",
          crossOutPart: slide.crossOutPart || "",
        },
        {
          expr: slide.secondaryExpression || "x = 5",
          propertyLabel: slide.badgeText || "الوصول للنتيجة النهائية",
          isFinalAnswer: true,
        },
      ];
    }
  }

  if (slide.layout === "long_division") {
    const fromExpr = extractDivisionOperandsFromExpr(slide.mainExpression);
    const dividend = vd.longDivision?.dividend?.trim() || fromExpr?.dividend || "852";
    const divisor = vd.longDivision?.divisor?.trim() || fromExpr?.divisor || "4";
    vd.longDivision = buildLongDivisionDataObject(dividend, divisor);
  }

  if (slide.layout === "vertical_arithmetic") {
    const fromExpr = extractVerticalOperands(slide.mainExpression);
    const op = vd.verticalArithmetic?.op || fromExpr?.op || "add";
    const opA = vd.verticalArithmetic?.operandA?.trim() || fromExpr?.operandA || (op === "sub" ? "502" : "487");
    const opB = vd.verticalArithmetic?.operandB?.trim() || fromExpr?.operandB || (op === "sub" ? "187" : "365");
    vd.verticalArithmetic = buildVerticalArithmeticDataObject(op, opA, opB);
  }

  if (slide.layout === "sticks_math") {
    const fromExpr = extractSticksOperandsFromExpr(slide.mainExpression);
    const op = vd.sticksMath?.op || fromExpr?.op || "mul";
    const mode = vd.sticksMath?.mode || (op === "add" || op === "sub" ? "counting_ops" : "japanese_multiply");
    const opA = vd.sticksMath?.operandA?.trim() || fromExpr?.operandA || (mode === "counting_ops" ? "8" : "21");
    const opB = vd.sticksMath?.operandB?.trim() || fromExpr?.operandB || (mode === "counting_ops" ? "3" : "13");
    vd.sticksMath = buildSticksMathDataObject(mode, opA, opB, op);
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
    vd.topLeft =
      nTA !== null && nSA !== null
        ? String(roundShort(nTA * nSA))
        : vd.topLeft?.trim() || `${sA}×${tA}`;
    vd.topRight =
      nTB !== null && nSA !== null
        ? String(roundShort(nTB * nSA))
        : vd.topRight?.trim() || `${sA}×${tB}`;
    vd.bottomLeft =
      nTA !== null && nSB !== null
        ? String(roundShort(nTA * nSB))
        : vd.bottomLeft?.trim() || `${sB}×${tA}`;
    vd.bottomRight =
      nTB !== null && nSB !== null
        ? String(roundShort(nTB * nSB))
        : vd.bottomRight?.trim() || `${sB}×${tB}`;
  }

  if (slide.layout === "number_line") {
    let minV = Number.isFinite(vd.lineMin) ? Number(vd.lineMin) : 0;
    let maxV = Number.isFinite(vd.lineMax) ? Number(vd.lineMax) : 10;
    const marker = Number.isFinite(vd.markerValue) ? Number(vd.markerValue) : undefined;
    if (!isValidBoundPair(minV, maxV)) {
      if (marker !== undefined) {
        minV = Math.floor(marker - 3);
        maxV = Math.ceil(marker + 3);
      } else {
        minV = 0;
        maxV = 10;
      }
    }
    if (marker !== undefined && (marker < minV || marker > maxV)) {
      minV = Math.min(minV, Math.floor(marker - 1));
      maxV = Math.max(maxV, Math.ceil(marker + 1));
    }
    vd.lineMin = minV;
    vd.lineMax = maxV;
    if (marker === undefined) {
      vd.markerValue = roundShort((minV + maxV) / 2);
    }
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

  if (slide.layout === "geometry_angles") {
    const ga = vd.geometryAngles ? { ...vd.geometryAngles } : {
      mode: "triangle_angles" as const,
      angleA: "65°",
      angleB: "45°",
      angleC: "70°",
      labelA: "α",
      labelB: "β",
      labelC: "γ",
      highlightIndex: 2,
      ruleNote: "مجموع زوايا المثلث = 180°",
    };
    if (ga.mode === "triangle_angles") {
      const parseDeg = (raw?: string) => parsePlainNumber((raw || "").replace(/[°\s]/g, ""));
      const a = parseDeg(ga.angleA);
      const b = parseDeg(ga.angleB);
      const c = parseDeg(ga.angleC);
      if (a !== null && b !== null && a > 0 && b > 0 && a + b < 180) {
        if (c !== null && Math.abs(a + b + c - 180) > 0.5) {
          ga.angleC = `${roundShort(180 - a - b)}°`;
        }
      }
    }
    vd.geometryAngles = ga;
  }

  if (slide.layout === "venn_sets") {
    vd.vennSets = {
      labelA: vd.vennSets?.labelA?.trim() || "المجموعة A",
      labelB: vd.vennSets?.labelB?.trim() || "المجموعة B",
      onlyA: vd.vennSets?.onlyA?.trim() || "12",
      intersection: vd.vennSets?.intersection?.trim() || "5",
      onlyB: vd.vennSets?.onlyB?.trim() || "8",
      outside: vd.vennSets?.outside?.trim() || "",
      universalLabel: vd.vennSets?.universalLabel?.trim() || "U",
      highlightZone: vd.vennSets?.highlightZone || "intersection",
    };
  }

  if (slide.layout === "sequence_pattern") {
    const existingTerms = (vd.sequencePattern?.terms || []).map((t) => t.trim()).filter(Boolean);
    const exprParts = (slide.mainExpression || "")
      .split(/[،,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const terms =
      existingTerms.length >= 3
        ? existingTerms
        : exprParts.length >= 3
          ? exprParts.slice(0, 6)
          : ["2", "5", "8", "11", "?"];
    vd.sequencePattern = {
      terms,
      stepRules:
        vd.sequencePattern?.stepRules && vd.sequencePattern.stepRules.length > 0
          ? vd.sequencePattern.stepRules
          : Array.from({ length: Math.max(1, terms.length - 1) }, () => "+3"),
      revealedLast: vd.sequencePattern?.revealedLast?.trim() || "14",
      ruleSummary: vd.sequencePattern?.ruleSummary?.trim() || "نمط منتظم خطوة بخطوة",
    };
  }

  return { ...slide, visualData: vd };
}

export function autoFixAllSlides(slides: MathSlide[]): MathSlide[] {
  return slides.map((s) => autoFixSlide(s));
}

