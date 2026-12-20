import {
  calibrateAnimatedDiagramBounds,
  detectAnimatedDiagramContextMismatch,
  evaluateMathExpr,
  synthesizeFallbackGeometryDiagram,
} from "./animatedDiagram.ts";
import { sanitizeDisplayNarration } from "./lessonSchema.ts";
import {
  buildLongDivisionDataObject,
  extractDivisionOperandsFromExpr,
} from "./longDivisionTimeline.ts";
import {
  buildSticksMathDataObject,
  extractSticksOperandsFromExpr,
} from "./sticksMathTimeline.ts";
import {
  buildVerticalArithmeticDataObject,
  extractVerticalOperands,
} from "./verticalArithmeticTimeline.ts";
import {
  inferVisualProofModeFromContext,
  resolvePauseChallengeData,
  resolveStatsChartData,
  resolveViralPuzzleData,
  resolveVisual3DSolidData,
  resolveVisualProofData,
} from "./visual3dAndProofs.ts";
import {
  sanitizeGeometryConstructionFromAI,
  validateGeometrySchemaIntegrity,
} from "./aiDirectorSchema.ts";
import {
  solveGeometryConstruction,
  verifyAdditionalGeometryRelationships,
} from "./geometryEngine.ts";
import type { MathSlide } from "../types.ts";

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
    .replace(/\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log|exp|abs)\b/g, "$1");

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
  const stripped = evalExpr.replace(
    /\b(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|sqrt|abs|ln|log|exp|pi|e)\b/gi,
    ""
  );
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

function isCalculusOrSymbolicEquation(raw: string): boolean {
  return /['′]|\\lim|lim\s*_|\b(lim)\b|\\to\b|->|→|\\Delta|Δ|∞|\\infty|\\int|∫|\\sum|Σ|d\s*\/\s*dx|dy\s*\/\s*dx|\\frac\s*\{d\}|\b[fghFGH]\s*\(/.test(
    raw
  );
}

function validateEquationChain(exprs: string[]): SlideValidationIssue[] {
  const issues: SlideValidationIssue[] = [];
  let solvedVar: { name: string; val: number } | null = null;

  // Detect a final solved assignment like "x = 5" or "5 = x"
  for (let i = exprs.length - 1; i >= 0; i--) {
    const raw = exprs[i] || "";
    if (/(≠|≈|≤|≥|<|>|→|\\neq|\\approx|\\le|\\ge|\\rightarrow|\\pm|±)/.test(raw)) continue;
    if (isCalculusOrSymbolicEquation(raw)) continue;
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
    if (isCalculusOrSymbolicEquation(raw)) continue;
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

type IneqOp = "<" | ">" | "<=" | ">=";

function parseNormalizedInequality(raw: string): {
  raw: string;
  lhs: string;
  op: IneqOp;
  rhs: string;
} | null {
  if (!raw || /(≠|≈|→|\\neq|\\approx|\\rightarrow|\\pm|±|=)/.test(raw.replace(/<=|>=|\\le|\\ge/g, ""))) {
    return null;
  }
  if (isCalculusOrSymbolicEquation(raw)) return null;
  const normalizedOps = raw
    .replace(/\\leq?|≤/g, "<=")
    .replace(/\\geq?|≥/g, ">=")
    .replace(/\\lt/g, "<")
    .replace(/\\gt/g, ">");

  const opMatches = normalizedOps.match(/<=|>=|<|>/g);
  if (!opMatches || opMatches.length !== 1) return null;
  const op = opMatches[0] as IneqOp;
  const splitIdx = normalizedOps.indexOf(op);
  const lhsRaw = normalizedOps.slice(0, splitIdx);
  const rhsRaw = normalizedOps.slice(splitIdx + op.length);
  const lhs = normalizeToEvalExpr(lhsRaw);
  const rhs = normalizeToEvalExpr(rhsRaw);
  if (!lhs || !rhs) return null;
  if (/[^\x00-\x7F]/.test(lhs) || /[^\x00-\x7F]/.test(rhs)) return null;
  return { raw, lhs, op, rhs };
}

function compareIneq(lVal: number, op: IneqOp, rVal: number): boolean {
  switch (op) {
    case "<":
      return lVal < rVal - 1e-6;
    case "<=":
      return lVal <= rVal + 1e-6;
    case ">":
      return lVal > rVal + 1e-6;
    case ">=":
      return lVal >= rVal - 1e-6;
  }
}

function validateInequalityChain(exprs: string[]): SlideValidationIssue[] {
  const issues: SlideValidationIssue[] = [];
  const parsedList = exprs
    .map((e) => parseNormalizedInequality(e))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (parsedList.length < 2) return issues;

  let solvedIneq: {
    varName: string;
    boundary: number;
    isGreater: boolean;
    inclusive: boolean;
  } | null = null;

  for (let i = parsedList.length - 1; i >= 0; i--) {
    const item = parsedList[i];
    if (/^[a-zA-Z]$/.test(item.lhs) && extractUnknownVars(item.rhs).length === 0) {
      const b = evaluateMathExpr(item.rhs, 0);
      if (b !== null) {
        solvedIneq = {
          varName: item.lhs.toLowerCase(),
          boundary: b,
          isGreater: item.op === ">" || item.op === ">=",
          inclusive: item.op === "<=" || item.op === ">=",
        };
        break;
      }
    } else if (/^[a-zA-Z]$/.test(item.rhs) && extractUnknownVars(item.lhs).length === 0) {
      const b = evaluateMathExpr(item.lhs, 0);
      if (b !== null) {
        solvedIneq = {
          varName: item.rhs.toLowerCase(),
          boundary: b,
          isGreater: item.op === "<" || item.op === "<=",
          inclusive: item.op === "<=" || item.op === ">=",
        };
        break;
      }
    }
  }

  if (!solvedIneq) return issues;

  const varRe = new RegExp(`(?<![a-zA-Z])${solvedIneq.varName}(?![a-zA-Z])`, "gi");
  const testPoint = solvedIneq.isGreater ? solvedIneq.boundary + 2.5 : solvedIneq.boundary - 2.5;

  for (const item of parsedList) {
    const vars = Array.from(
      new Set([...extractUnknownVars(item.lhs), ...extractUnknownVars(item.rhs)])
    );
    if (vars.length !== 1 || vars[0] !== solvedIneq.varName) continue;

    // Skip quadratic / nonlinear inequalities since linear ray doesn't uniquely describe 2 roots
    if (/(\^2|\^3|\*\*|abs\(|sqrt\()/.test(item.lhs + item.rhs)) continue;

    const subBoundL = evaluateMathExpr(item.lhs.replace(varRe, `(${solvedIneq.boundary})`), 0);
    const subBoundR = evaluateMathExpr(item.rhs.replace(varRe, `(${solvedIneq.boundary})`), 0);
    if (subBoundL !== null && subBoundR !== null && Math.abs(subBoundL - subBoundR) > 0.08) {
      issues.push({
        severity: "error",
        message: `الحد النهائي (${solvedIneq.varName} ≈ ${roundShort(solvedIneq.boundary)}) لا يحقق تساوي طرفي "${item.raw.trim()}" عند الحد الفاصل.`,
      });
      continue;
    }

    const strictMatch = (item.op === "<=" || item.op === ">=") === solvedIneq.inclusive;
    if (!strictMatch) {
      issues.push({
        severity: "error",
        message: `تعارض في إشارة التباين المفتوحة/المغلقة (≤/≥ مقابل </>) في "${item.raw.trim()}".`,
      });
      continue;
    }

    const testL = evaluateMathExpr(item.lhs.replace(varRe, `(${testPoint})`), 0);
    const testR = evaluateMathExpr(item.rhs.replace(varRe, `(${testPoint})`), 0);
    if (testL !== null && testR !== null && !compareIneq(testL, item.op, testR)) {
      issues.push({
        severity: "error",
        message: `خطأ في اتجاه إشارة المتراجحة في "${item.raw.trim()}" بالنسبة للحل النهائي (تحقّق من قلب الإشارة عند الضرب أو القسمة على عدد سالب).`,
      });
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
  } else {
    if (slide.narration.trim().length > 1750) {
      issues.push({
        severity: "warn",
        message: "النص المنطوق يتجاوز ١٧٥٠ حرفاً؛ يُفضّل اختصاره قليلاً لضمان جودة الصوت.",
      });
    }
    if (/\$|\\(?:frac|lim|sqrt|times|div|cdot|to\b|rightarrow|left|right)/.test(slide.narration)) {
      issues.push({
        severity: "warn",
        message: "التعليق الصوتي يحتوي رموز لاتكس خام ($) أو شرطات مائلة تُشوّه النص المعروض.",
        fixable: true,
      });
    }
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
      const stageExprs = stages.map((st) => st.expr);
      issues.push(...validateEquationChain(stageExprs));
      issues.push(...validateInequalityChain(stageExprs));
    }
  }

  if (slide.layout === "steps_list" && slide.steps && slide.steps.length > 0) {
    const stepExprs = slide.steps.map((st) => st.expr);
    issues.push(...validateEquationChain(stepExprs));
    issues.push(...validateInequalityChain(stepExprs));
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
      const liveExprs = [
        ...(vd.liveSolveQuestion?.trim() ? [vd.liveSolveQuestion] : []),
        ...liveSteps.map((st) => st.expr),
      ];
      issues.push(...validateEquationChain(liveExprs));
      issues.push(...validateInequalityChain(liveExprs));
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
    const tA = vd.topLabelA?.trim() || "";
    const tB = vd.topLabelB?.trim() || "";
    const sA = vd.sideLabelA?.trim() || tA;
    const sB = vd.sideLabelB?.trim() || "";
    if (!tA || !sA) {
      issues.push({
        severity: "warn",
        message: "أبعاد نموذج المساحة الأساسية (الطول والعرض) غير مكتملة.",
        fixable: true,
      });
    } else {
      const nTA = parsePlainNumber(tA);
      const nTB = tB ? parsePlainNumber(tB) : null;
      const nSA = parsePlainNumber(sA);
      const nSB = sB ? parsePlainNumber(sB) : null;
      const checks: { cur: number | null; want: number; name: string }[] = [];
      if (nTA !== null && nSA !== null) {
        checks.push({ cur: parsePlainNumber(vd.topLeft), want: roundShort(nSA * nTA), name: "المساحة الأولى" });
      }
      if (tB && nTB !== null && nSA !== null) {
        checks.push({ cur: parsePlainNumber(vd.topRight), want: roundShort(nSA * nTB), name: "أعلى اليمين" });
      }
      if (sB && nTA !== null && nSB !== null) {
        checks.push({ cur: parsePlainNumber(vd.bottomLeft), want: roundShort(nSB * nTA), name: "أسفل اليسار" });
      }
      if (tB && sB && nTB !== null && nSB !== null) {
        checks.push({ cur: parsePlainNumber(vd.bottomRight), want: roundShort(nSB * nTB), name: "أسفل اليمين" });
      }
      const bad = checks.find((cell) => cell.cur === null || Math.abs(cell.cur - cell.want) > 0.05);
      if (bad) {
        issues.push({
          severity: "error",
          message: `ناتج خانة (${bad.name}) في نموذج المساحة لا يطابق حاصل الضرب (${bad.want}).`,
          fixable: true,
        });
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
    const mismatch = detectAnimatedDiagramContextMismatch({
      title: slide.title,
      kicker: slide.kicker,
      mainExpression: slide.mainExpression,
      secondaryExpression: slide.secondaryExpression,
      narration: slide.narration,
      steps: slide.steps,
      animatedDiagram: diag,
    });
    if (mismatch.mismatch) {
      issues.push({
        severity: "error",
        message: `${mismatch.reason || "الرسم البياني لا يطابق موضوع المشهد."} اضغط «إصلاح» لتحويله للتخطيط المناسب.`,
        fixable: true,
      });
    } else if (!diag) {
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
      const xMinSample = Number.isFinite(diag.xMin) ? Number(diag.xMin) : -4;
      const xMaxSample =
        Number.isFinite(diag.xMax) && Number(diag.xMax) > xMinSample ? Number(diag.xMax) : xMinSample + 8;
      const spanSample = xMaxSample - xMinSample;
      const testPts = [
        xMinSample + spanSample * 0.15,
        xMinSample + spanSample * 0.35,
        xMinSample + spanSample * 0.55,
        xMinSample + spanSample * 0.78,
        1,
        2,
      ];
      const sampleParams: Record<string, number> = {};
      for (const p of diag.parameters || []) {
        if (p?.name) {
          sampleParams[p.name] = Number.isFinite(p.from) ? Number(p.from) : 1;
        }
      }
      for (const fn of diag.functions || []) {
        const ok = testPts.some((x) => evaluateMathExpr(fn.expr, x, sampleParams) !== null);
        if (!ok) {
          issues.push({
            severity: "error",
            message: `تعذّر قراءة معادلة المنحنى "${fn.expr}" — استخدم صيغة مثل x^2 أو sin(x).`,
          });
        }
        if (fn.fillUnderCurve && fn.areaToExpr?.trim()) {
          const okLow = testPts.some((x) => evaluateMathExpr(fn.areaToExpr!, x, sampleParams) !== null);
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
    const gaCtx = `${slide.title || ""} ${slide.mainExpression || ""} ${slide.narration || ""}`;
    const isQuadOrPolygonSlide =
      /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|مضلع|square|rectangle|rhombus|trapezoid|parallelogram|polygon/i.test(
        gaCtx
      ) && !/مثلث|توازي\s*وقاطع|دائر[هة]/i.test(gaCtx);

    if (isQuadOrPolygonSlide) {
      issues.push({
        severity: "error",
        message: "تخطيط geometry_angles مخصص للمثلث والدائرة والقاطع فقط — استخدم animated_diagram لرسم المربع أو المستطيل أو المضلع.",
        fixable: true,
      });
    } else if (!ga) {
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

  if (slide.layout === "visual_proof") {
    const vpMode = vd.visualProof?.mode;
    const vpCtx = `${slide.title || ""} ${slide.mainExpression || ""} ${slide.narration || ""}`;
    const inferredProof = inferVisualProofModeFromContext(vpCtx);
    const isNonProof2DShape =
      /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|square|rectangle|rhombus|trapezoid|parallelogram/i.test(
        vpCtx
      ) && !inferredProof;
    if (isNonProof2DShape || (vpMode === "pythagoras_squares" && inferredProof && inferredProof !== "pythagoras_squares")) {
      issues.push({
        severity: "error",
        message: "وضع البرهان البصري (visual_proof) لا يطابق موضوع الشكل الهندسي في هذا المشهد.",
        fixable: true,
      });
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

  if (slide.layout === "term_breakdown") {
    const tb = vd.termBreakdown;
    if (!tb || !tb.leftTerm?.trim() || !tb.rightTerm?.trim() || !tb.factoredExpr?.trim()) {
      issues.push({
        severity: "error",
        message: "تخطيط تفكيك الحدود يحتاج إلى الحدين الأيسر والأيمن وصيغة التحليل.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "quadratic_cross") {
    const qc = vd.quadraticCross;
    if (
      !qc ||
      !qc.expression?.trim() ||
      !qc.topLeft?.trim() ||
      !qc.bottomLeft?.trim() ||
      !qc.topRight?.trim() ||
      !qc.bottomRight?.trim() ||
      !qc.factoredExpr?.trim()
    ) {
      issues.push({
        severity: "error",
        message: "تخطيط المقص التربيعي يحتاج إلى العبارة وأطراف التحليل الأربعة والقوسين النهائيين.",
        fixable: true,
      });
    }
  }

  if (slide.layout === "geometry_construction") {
    const gc = vd.geometryConstruction;
    if (!gc || !Array.isArray(gc.nodes) || gc.nodes.length === 0) {
      issues.push({
        severity: "error",
        message: "بيانات الإنشاء الهندسي (geometryConstruction) مفقودة أو فارغة.",
        fixable: false,
      });
    } else {
      const schemaCheck = validateGeometrySchemaIntegrity(gc);
      for (const err of schemaCheck.errors) {
        issues.push({
          severity: "error",
          message: err,
          fixable: true,
        });
      }
      for (const warn of schemaCheck.warnings) {
        issues.push({
          severity: "warn",
          message: warn,
          fixable: true,
        });
      }
      const sol = solveGeometryConstruction(gc);
      for (const err of sol.errors) {
        issues.push({
          severity: "error",
          message: err,
          fixable: false,
        });
      }
      for (const relErr of verifyAdditionalGeometryRelationships(sol)) {
        issues.push({
          severity: "error",
          message: relErr,
          fixable: false,
        });
      }
    }
  }

  return issues;
}

export function getSlideErrorMessages(slide: MathSlide): string[] {
  return validateSlide(slide)
    .filter((issue) => issue.severity === "error")
    .map((issue) => issue.message);
}

export function autoFixSlide(rawSlide: MathSlide): MathSlide {
  const slide: MathSlide = {
    ...rawSlide,
    narration: sanitizeDisplayNarration(rawSlide.narration || ""),
  };
  const vd = { ...(slide.visualData || {}) };

  if (slide.layout === "fraction_circle") {
    const parsed =
      parseSimpleFraction(slide.mainExpression || "") ||
      parseSimpleFraction(slide.secondaryExpression || "");
    if (parsed) {
      vd.numerator = Math.max(0, Math.min(24, parsed.n));
      vd.denominator = Math.max(1, Math.min(24, parsed.d));
    } else if (Number.isFinite(vd.denominator) && Number(vd.denominator) >= 1) {
      const den = Math.max(1, Math.min(24, Math.round(vd.denominator!)));
      const num = Math.max(0, Math.min(den, Math.round(vd.numerator ?? 1)));
      vd.denominator = den;
      vd.numerator = num;
    } else {
      delete vd.numerator;
      delete vd.denominator;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
  }

  if (slide.layout === "right_triangle") {
    const sideA = vd.sideA?.trim() || "";
    const sideB = vd.sideB?.trim() || "";
    let sideC = vd.sideC?.trim() || "";
    if (!sideA && !sideB && !sideC) {
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    const a = parsePlainNumber(sideA);
    const b = parsePlainNumber(sideB);
    if (a !== null && b !== null && a > 0 && b > 0) {
      const c = parsePlainNumber(sideC);
      if (c === null || Math.abs(a * a + b * b - c * c) > 0.15) {
        sideC = String(Math.round(Math.hypot(a, b) * 100) / 100);
      }
    }
    vd.sideA = sideA || "a";
    vd.sideB = sideB || "b";
    vd.sideC = sideC || "c";
  }

  if (slide.layout === "equation_morph") {
    if (!vd.morphStages || vd.morphStages.length < 2) {
      if (slide.mainExpression && slide.secondaryExpression && slide.secondaryExpression !== slide.mainExpression) {
        vd.morphStages = [
          {
            expr: slide.mainExpression,
            movingToken: slide.accentPart || "",
            toToken: "",
            motionType: "cross_equals",
            note: slide.title || "نطبّق الخطوة التالية",
          },
          {
            expr: slide.secondaryExpression,
            note: slide.badgeText || "النتيجة النهائية",
          },
        ];
      } else {
        delete vd.morphStages;
        return {
          ...slide,
          layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
          visualData: vd,
        };
      }
    }
  }

  if (slide.layout === "live_solve") {
    if (!vd.liveSolveQuestion?.trim()) {
      vd.liveSolveQuestion = slide.mainExpression || slide.title || "";
    }
    if (!vd.liveSolveSteps || vd.liveSolveSteps.length < 2) {
      if (slide.steps && slide.steps.length >= 2) {
        vd.liveSolveSteps = slide.steps.map((st, idx, arr) => ({
          expr: st.expr,
          propertyLabel: st.note,
          note: st.note,
          isFinalAnswer: idx === arr.length - 1,
        }));
      } else if (
        slide.mainExpression &&
        slide.secondaryExpression &&
        slide.secondaryExpression !== slide.mainExpression
      ) {
        vd.liveSolveSteps = [
          {
            expr: slide.mainExpression,
            propertyLabel: slide.title || "المعطى",
            accentPart: slide.accentPart || "",
            crossOutPart: slide.crossOutPart || "",
          },
          {
            expr: slide.secondaryExpression,
            propertyLabel: slide.badgeText || "الناتج النهائي",
            isFinalAnswer: true,
          },
        ];
      } else {
        delete vd.liveSolveQuestion;
        delete vd.liveSolveSteps;
        return { ...slide, layout: "step_equation", visualData: vd };
      }
    }
  }

  if (slide.layout === "long_division") {
    const fromExpr =
      extractDivisionOperandsFromExpr(slide.mainExpression || "") ||
      extractDivisionOperandsFromExpr(slide.secondaryExpression || "") ||
      extractDivisionOperandsFromExpr(slide.narration || "");
    const dividend = vd.longDivision?.dividend?.trim() || fromExpr?.dividend || "";
    const divisor = vd.longDivision?.divisor?.trim() || fromExpr?.divisor || "";
    if (!dividend || !divisor || Number(divisor) === 0) {
      delete vd.longDivision;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.longDivision = buildLongDivisionDataObject(dividend, divisor);
  }

  if (slide.layout === "vertical_arithmetic") {
    const fromExpr =
      extractVerticalOperands(slide.mainExpression || "") ||
      extractVerticalOperands(slide.secondaryExpression || "");
    const op = vd.verticalArithmetic?.op || fromExpr?.op;
    const opA = vd.verticalArithmetic?.operandA?.trim() || fromExpr?.operandA || "";
    const opB = vd.verticalArithmetic?.operandB?.trim() || fromExpr?.operandB || "";
    if (!op || !opA || !opB) {
      delete vd.verticalArithmetic;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.verticalArithmetic = buildVerticalArithmeticDataObject(op, opA, opB);
  }

  if (slide.layout === "sticks_math") {
    const fromExpr =
      extractSticksOperandsFromExpr(slide.mainExpression || "") ||
      extractSticksOperandsFromExpr(slide.secondaryExpression || "");
    const op = vd.sticksMath?.op || fromExpr?.op || "mul";
    const mode = vd.sticksMath?.mode || (op === "add" || op === "sub" ? "counting_ops" : "japanese_multiply");
    const opA = vd.sticksMath?.operandA?.trim() || fromExpr?.operandA || "";
    const opB = vd.sticksMath?.operandB?.trim() || fromExpr?.operandB || "";
    if (!opA || !opB) {
      delete vd.sticksMath;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.sticksMath = buildSticksMathDataObject(mode, opA, opB, op);
  }

  if (slide.layout === "area_model") {
    const tA = vd.topLabelA?.trim() || "";
    const tB = vd.topLabelB?.trim() || "";
    const sA = vd.sideLabelA?.trim() || tA;
    const sB = vd.sideLabelB?.trim() || "";
    if (!tA || !sA) {
      delete vd.topLabelA;
      delete vd.topLabelB;
      delete vd.sideLabelA;
      delete vd.sideLabelB;
      delete vd.topLeft;
      delete vd.topRight;
      delete vd.bottomLeft;
      delete vd.bottomRight;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    const nTA = parsePlainNumber(tA);
    const nTB = tB ? parsePlainNumber(tB) : null;
    const nSA = parsePlainNumber(sA);
    const nSB = sB ? parsePlainNumber(sB) : null;
    vd.topLabelA = tA;
    vd.topLabelB = tB;
    vd.sideLabelA = sA;
    vd.sideLabelB = sB;
    vd.topLeft =
      nTA !== null && nSA !== null
        ? String(roundShort(nTA * nSA))
        : vd.topLeft?.trim() || `${sA}×${tA}`;
    vd.topRight = tB
      ? nTB !== null && nSA !== null
        ? String(roundShort(nTB * nSA))
        : vd.topRight?.trim() || `${sA}×${tB}`
      : "";
    vd.bottomLeft = sB
      ? nTA !== null && nSB !== null
        ? String(roundShort(nTA * nSB))
        : vd.bottomLeft?.trim() || `${sB}×${tA}`
      : "";
    vd.bottomRight =
      tB && sB
        ? nTB !== null && nSB !== null
          ? String(roundShort(nTB * nSB))
          : vd.bottomRight?.trim() || `${sB}×${tB}`
        : "";
  }

  if (slide.layout === "number_line") {
    const hasBounds = Number.isFinite(vd.lineMin) && Number.isFinite(vd.lineMax);
    const marker = Number.isFinite(vd.markerValue) ? Number(vd.markerValue) : undefined;
    if (!hasBounds && marker === undefined) {
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    let minV = Number.isFinite(vd.lineMin) ? Number(vd.lineMin) : 0;
    let maxV = Number.isFinite(vd.lineMax) ? Number(vd.lineMax) : 10;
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
    const shortcut = vd.shortcutLine?.trim() || slide.secondaryExpression?.trim() || "";
    const hasLines = Boolean(vd.traditionalLines && vd.traditionalLines.length > 0);
    if (!hasLines && !shortcut) {
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.traditionalLabel = vd.traditionalLabel?.trim() || "الطريقة التقليدية";
    vd.shortcutLabel = vd.shortcutLabel?.trim() || "الطريقة المختصرة";
    vd.traditionalLines = hasLines
      ? vd.traditionalLines
      : [slide.mainExpression || "الخطوات التفصيلية"];
    vd.shortcutLine = shortcut || slide.mainExpression || "الحل السريع";
  }

  if (slide.layout === "find_mistake") {
    if (!slide.steps || slide.steps.length < 2) {
      if (
        slide.mainExpression &&
        slide.secondaryExpression &&
        slide.secondaryExpression !== slide.mainExpression
      ) {
        const steps = [
          { expr: slide.mainExpression, note: "المعطى" },
          { expr: slide.secondaryExpression, note: "الخطوة موضع المراجعة" },
        ];
        vd.mistakeLineIndex = 1;
        vd.correctionText = vd.correctionText?.trim() || "راجع هذه الخطوة بدقة";
        return { ...slide, steps, visualData: vd };
      }
      return { ...slide, layout: "step_equation", visualData: vd };
    }
    const safeIdx = Math.max(0, Math.min(slide.steps.length - 1, vd.mistakeLineIndex ?? 1));
    vd.mistakeLineIndex = safeIdx;
    vd.correctionText = vd.correctionText?.trim() || "يجب تطبيق العملية على جميع الحدود";
    return { ...slide, visualData: vd };
  }

  if (slide.layout === "animated_diagram") {
    const mismatch = detectAnimatedDiagramContextMismatch({
      title: slide.title,
      kicker: slide.kicker,
      mainExpression: slide.mainExpression,
      secondaryExpression: slide.secondaryExpression,
      narration: slide.narration,
      steps: slide.steps,
      animatedDiagram: vd.animatedDiagram,
    });
    if (mismatch.mismatch) {
      delete vd.animatedDiagram;
      if (mismatch.recovery === "long_division") {
        const fromExpr =
          extractDivisionOperandsFromExpr(slide.mainExpression) ||
          extractDivisionOperandsFromExpr(slide.secondaryExpression) ||
          extractDivisionOperandsFromExpr(slide.narration);
        if (fromExpr) {
          vd.longDivision = buildLongDivisionDataObject(fromExpr.dividend, fromExpr.divisor);
          return { ...slide, layout: "long_division", visualData: vd };
        }
        return {
          ...slide,
          layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
          visualData: vd,
        };
      }
      if (mismatch.recovery === "vertical_arithmetic") {
        const fromExpr =
          extractVerticalOperands(slide.mainExpression) ||
          extractVerticalOperands(slide.secondaryExpression);
        if (fromExpr) {
          vd.verticalArithmetic = buildVerticalArithmeticDataObject(
            fromExpr.op,
            fromExpr.operandA,
            fromExpr.operandB
          );
          return { ...slide, layout: "vertical_arithmetic", visualData: vd };
        }
        return {
          ...slide,
          layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
          visualData: vd,
        };
      }
      if (mismatch.recovery === "division_four_steps") {
        const nextSteps =
          slide.steps && slide.steps.length >= 2
            ? slide.steps
            : [
                { expr: "1.\\; \\div", note: "اقسم" },
                { expr: "2.\\; \\times", note: "اضرب" },
                { expr: "3.\\; -", note: "اطرح" },
                { expr: "4.\\; \\downarrow", note: "أنزل الرقم التالي" },
              ];
        return { ...slide, layout: "steps_list", steps: nextSteps, visualData: vd };
      }
      if (mismatch.recovery === "triangle_angles_180") {
        vd.visualProof = {
          mode: "triangle_angles_180",
          aVal: "α",
          bVal: "β",
          cVal: "γ",
          formulaMain: slide.mainExpression || "\\alpha + \\beta + \\gamma = 180^\\circ",
          note: slide.secondaryExpression || "بالتبادل الداخلي مع المستقيم الموازي تتكوّن زاوية مستقيمة (180°)",
        };
        return { ...slide, layout: "visual_proof", visualData: vd };
      }
      if (mismatch.recovery === "steps_list") {
        return { ...slide, layout: "steps_list", visualData: vd };
      }
      return { ...slide, layout: "step_equation", visualData: vd };
    }

    const base = vd.animatedDiagram ? { ...vd.animatedDiagram } : null;
    const hasFunctions = Boolean(base?.functions && base.functions.length > 0);
    const hasElements = Boolean(base?.elements && base.elements.length > 0);
    if (!base || (!hasFunctions && !hasElements)) {
      const synthesized = synthesizeFallbackGeometryDiagram({
        title: slide.title,
        mainExpression: slide.mainExpression,
        secondaryExpression: slide.secondaryExpression,
        narration: slide.narration,
      });
      if (synthesized) {
        vd.animatedDiagram = synthesized;
        return { ...slide, visualData: vd };
      }
      delete vd.animatedDiagram;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    if (!isValidBoundPair(base.xMin, base.xMax)) {
      base.xMin = -4;
      base.xMax = 4;
    }
    if (!isValidBoundPair(base.yMin, base.yMax)) {
      base.yMin = -4;
      base.yMax = 4;
    }
    vd.animatedDiagram = calibrateAnimatedDiagramBounds(base);
  }

  if (slide.layout === "geometry_angles") {
    const gaCtx = `${slide.title || ""} ${slide.mainExpression || ""} ${slide.narration || ""}`;
    const isQuadOrPolygon =
      /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|مضلع|square|rectangle|rhombus|trapezoid|parallelogram|polygon/i.test(
        gaCtx
      ) && !/مثلث|توازي\s*وقاطع|دائر[هة]/i.test(gaCtx);

    if (isQuadOrPolygon) {
      const synth = synthesizeFallbackGeometryDiagram({
        title: slide.title,
        mainExpression: slide.mainExpression,
        secondaryExpression: slide.secondaryExpression,
        narration: slide.narration,
      });
      if (synth) {
        delete vd.geometryAngles;
        vd.animatedDiagram = synth;
        return { ...slide, layout: "animated_diagram", visualData: vd };
      }
    }

    const ga = vd.geometryAngles ? { ...vd.geometryAngles } : null;
    if (
      !ga ||
      (!ga.angleA?.trim() &&
        !ga.angleB?.trim() &&
        !ga.angleC?.trim() &&
        !ga.labelA?.trim() &&
        !ga.labelB?.trim() &&
        !ga.labelC?.trim() &&
        !ga.radiusLabel?.trim())
    ) {
      const synth = synthesizeFallbackGeometryDiagram({
        title: slide.title,
        mainExpression: slide.mainExpression,
        secondaryExpression: slide.secondaryExpression,
        narration: slide.narration,
      });
      delete vd.geometryAngles;
      if (synth) {
        vd.animatedDiagram = synth;
        return { ...slide, layout: "animated_diagram", visualData: vd };
      }
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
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
    const vs = vd.vennSets;
    if (!vs || (!vs.onlyA?.trim() && !vs.intersection?.trim() && !vs.onlyB?.trim())) {
      delete vd.vennSets;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.vennSets = {
      labelA: vs.labelA?.trim() || "A",
      labelB: vs.labelB?.trim() || "B",
      onlyA: vs.onlyA?.trim() || "0",
      intersection: vs.intersection?.trim() || "0",
      onlyB: vs.onlyB?.trim() || "0",
      outside: vs.outside?.trim() || "",
      universalLabel: vs.universalLabel?.trim() || "U",
      highlightZone: vs.highlightZone || "intersection",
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
          : [];
    if (terms.length < 3) {
      delete vd.sequencePattern;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.sequencePattern = {
      terms,
      stepRules:
        vd.sequencePattern?.stepRules && vd.sequencePattern.stepRules.length > 0
          ? vd.sequencePattern.stepRules
          : [],
      revealedLast: vd.sequencePattern?.revealedLast?.trim() || slide.secondaryExpression || "",
      ruleSummary: vd.sequencePattern?.ruleSummary?.trim() || slide.title || "",
    };
  }

  if (slide.layout === "term_breakdown") {
    const cur = vd.termBreakdown;
    let leftTerm = cur?.leftTerm?.trim() || "";
    let operator = cur?.operator?.trim() || "−";
    let rightTerm = cur?.rightTerm?.trim() || "";
    if ((!leftTerm || !rightTerm) && slide.mainExpression) {
      const m = slide.mainExpression.match(/^(.+?)\s*([−\-+])\s*(.+)$/);
      if (m) {
        leftTerm = leftTerm || m[1].trim();
        operator = m[2] === "-" ? "−" : m[2];
        rightTerm = rightTerm || m[3].trim();
      }
    }
    const factoredExpr = cur?.factoredExpr?.trim() || slide.secondaryExpression?.trim() || "";
    if (!leftTerm || !rightTerm || !factoredExpr) {
      delete vd.termBreakdown;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.termBreakdown = {
      leftTerm,
      operator,
      rightTerm,
      leftRootLabel: cur?.leftRootLabel?.trim() || leftTerm,
      rightRootLabel: cur?.rightRootLabel?.trim() || rightTerm,
      leftSubNote: cur?.leftSubNote?.trim() || "",
      rightSubNote: cur?.rightSubNote?.trim() || "",
      factoredExpr,
      finalValue: cur?.finalValue?.trim() || "",
      mnemonicNote: cur?.mnemonicNote?.trim() || "",
    };
  }

  if (slide.layout === "quadratic_cross") {
    const cur = vd.quadraticCross;
    if (
      !cur ||
      !cur.expression?.trim() ||
      !cur.topLeft?.trim() ||
      !cur.bottomLeft?.trim() ||
      !cur.topRight?.trim() ||
      !cur.bottomRight?.trim() ||
      !cur.factoredExpr?.trim()
    ) {
      delete vd.quadraticCross;
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.quadraticCross = {
      mode: cur.mode === "slide_divide" ? "slide_divide" : "scissors",
      expression: cur.expression.trim(),
      topLeft: cur.topLeft.trim(),
      bottomLeft: cur.bottomLeft.trim(),
      topRight: cur.topRight.trim(),
      bottomRight: cur.bottomRight.trim(),
      middleCheck: cur.middleCheck?.trim() || "",
      factoredExpr: cur.factoredExpr.trim(),
      ...(cur.mnemonicSteps && cur.mnemonicSteps.length > 0
        ? { mnemonicSteps: cur.mnemonicSteps }
        : cur.mode === "slide_divide"
          ? { mnemonicSteps: ["علّق", "اضرب", "حلّل", "اقسم"] }
          : {}),
    };
  }

  if (slide.layout === "visual_3d_solid") {
    vd.visual3dSolid = resolveVisual3DSolidData({ ...slide, visualData: vd });
  }

  if (slide.layout === "visual_proof") {
    const vpCtx = `${slide.title || ""} ${slide.kicker || ""} ${slide.mainExpression || ""} ${slide.secondaryExpression || ""} ${slide.narration || ""}`;
    const inferredProof = inferVisualProofModeFromContext(vpCtx);
    const isNonProof2DShape =
      /(?:ال)?مربع(?!\s*كامل|\s*مجموع)|(?:ال)?مستطيل|(?:ال)?معيّ?ن|شبه\s*(?:ال)?منحرف|متوازي\s*(?:ال)?أضلاع|square|rectangle|rhombus|trapezoid|parallelogram/i.test(
        vpCtx
      ) && !inferredProof;
    if (isNonProof2DShape) {
      const synth = synthesizeFallbackGeometryDiagram({
        title: slide.title,
        mainExpression: slide.mainExpression,
        secondaryExpression: slide.secondaryExpression,
        narration: slide.narration,
      });
      delete vd.visualProof;
      if (synth) {
        vd.animatedDiagram = synth;
        return { ...slide, layout: "animated_diagram", visualData: vd };
      }
      return {
        ...slide,
        layout: slide.steps && slide.steps.length >= 2 ? "steps_list" : "step_equation",
        visualData: vd,
      };
    }
    vd.visualProof = resolveVisualProofData({ ...slide, visualData: vd });
  }

  if (slide.layout === "stats_chart") {
    vd.statsChart = resolveStatsChartData({ ...slide, visualData: vd });
  }

  if (slide.layout === "viral_puzzle") {
    vd.viralPuzzle = resolveViralPuzzleData({ ...slide, visualData: vd });
  }

  if (slide.layout === "pause_challenge") {
    vd.pauseChallenge = resolvePauseChallengeData({ ...slide, visualData: vd });
  }

  if (slide.layout === "geometry_construction" && vd.geometryConstruction) {
    const cleaned = sanitizeGeometryConstructionFromAI(vd.geometryConstruction);
    if (cleaned) {
      vd.geometryConstruction = cleaned;
    }
  }

  return { ...slide, visualData: vd };
}

export function autoFixAllSlides(slides: MathSlide[]): MathSlide[] {
  return slides.map((s) => autoFixSlide(s));
}

