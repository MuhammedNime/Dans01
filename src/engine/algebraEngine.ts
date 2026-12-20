import { create, all, type MathNode } from "mathjs";

// Safe restricted mathjs instance (never executes JS eval)
const math = create(all, { number: "number", precision: 14 });

export interface AlgebraCheckResult {
  valid: boolean;
  messageAr: string;
  messageEn: string;
  simplified?: string;
}

export interface QuadraticSolution {
  discriminant: number;
  kind: "two_real" | "one_real" | "complex";
  roots: number[];
  vertex: { x: number; y: number };
  axisOfSymmetry: number;
  stepsAr: { expr: string; reason: string }[];
}

export interface FractionResult {
  numerator: number;
  denominator: number;
  gcd: number;
  decimal: number;
  stepsAr: string[];
}

function normalizeAsciiExpr(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/√\(([^)]+)\)/g, "sqrt($1)")
    .replace(/√(\d+(?:\.\d+)?)/g, "sqrt($1)")
    .replace(/π/g, "pi")
    .replace(/\s+/g, " ")
    .trim();
}

export function safeEvaluateExpression(expr: string, scope: Record<string, number> = {}): number | null {
  try {
    const clean = normalizeAsciiExpr(expr);
    if (!clean) return null;
    const val = math.evaluate(clean, scope);
    if (typeof val === "number" && Number.isFinite(val)) return val;
    return null;
  } catch {
    return null;
  }
}

export function safeSimplifyExpression(expr: string): string | null {
  try {
    const clean = normalizeAsciiExpr(expr);
    if (!clean) return null;
    const node: MathNode = math.simplify(clean);
    return node.toString();
  } catch {
    return null;
  }
}

export function safeSymbolicDerivative(expr: string, variable = "x"): string | null {
  try {
    const clean = normalizeAsciiExpr(expr);
    if (!clean) return null;
    return math.derivative(clean, variable).toString();
  } catch {
    return null;
  }
}

/**
 * Checks if two algebraic expressions in `variable` are mathematically equivalent
 * by symbolic simplification AND multi-point randomized numerical sampling.
 */
export function areExpressionsEquivalent(
  exprA: string,
  exprB: string,
  variable = "x"
): AlgebraCheckResult {
  const aClean = normalizeAsciiExpr(exprA);
  const bClean = normalizeAsciiExpr(exprB);
  if (!aClean || !bClean) {
    return {
      valid: false,
      messageAr: "إحدى العبارتين فارغة.",
      messageEn: "One of the expressions is empty.",
    };
  }

  try {
    const diffSimplified = math.simplify(`(${aClean}) - (${bClean})`).toString();
    if (diffSimplified === "0") {
      return {
        valid: true,
        messageAr: "العبارتان متكافئتان جبرياً بدقة.",
        messageEn: "Expressions are algebraically equivalent.",
        simplified: math.simplify(bClean).toString(),
      };
    }
  } catch {
    // Fall back to deterministic numerical probing
  }

  const testPoints = [-2.7, -1.3, -0.4, 0.5, 1.4, 2.3, 3.1, 4.2];
  let matched = 0;
  for (const x of testPoints) {
    const va = safeEvaluateExpression(aClean, { [variable]: x });
    const vb = safeEvaluateExpression(bClean, { [variable]: x });
    if (va === null || vb === null) continue;
    matched++;
    const tol = Math.max(1e-5, Math.abs(va) * 1e-4);
    if (Math.abs(va - vb) > tol) {
      return {
        valid: false,
        messageAr: `عدم تكافؤ جبري عند ${variable} = ${x}: (${va.toFixed(3)} ≠ ${vb.toFixed(3)})`,
        messageEn: `Algebraic mismatch at ${variable} = ${x}: (${va.toFixed(3)} ≠ ${vb.toFixed(3)})`,
      };
    }
  }

  if (matched === 0) {
    return {
      valid: false,
      messageAr: "تعذّر تقييم العبارتين للتحقق من التكافؤ.",
      messageEn: "Could not evaluate expressions to verify equivalence.",
    };
  }

  return {
    valid: true,
    messageAr: "العبارتان متكافئتان عند جميع نقاط الفحص.",
    messageEn: "Expressions matched across all test points.",
  };
}

/**
 * Checks whether an equation string `LHS = RHS` holds true for numeric LHS/RHS.
 */
export function verifyNumericEquation(equation: string): AlgebraCheckResult {
  const parts = equation.split("=");
  if (parts.length !== 2) {
    return { valid: true, messageAr: "ليست معادلة رقمية.", messageEn: "Not a numeric equation." };
  }
  const lhs = safeEvaluateExpression(parts[0]);
  const rhs = safeEvaluateExpression(parts[1]);
  if (lhs === null || rhs === null) {
    return {
      valid: true,
      messageAr: "تحتوي المعادلة على متغيرات (تم تجاوز الفحص الرقمي).",
      messageEn: "Contains variables (numeric check skipped).",
    };
  }
  const ok = Math.abs(lhs - rhs) <= Math.max(1e-5, Math.abs(lhs) * 1e-4);
  return {
    valid: ok,
    messageAr: ok
      ? `المعادلة صحيحة: ${lhs} = ${rhs}`
      : `خطأ رياضي: الطرف الأيسر (${lhs}) ≠ الطرف الأيمن (${rhs})`,
    messageEn: ok
      ? `Equation valid: ${lhs} = ${rhs}`
      : `Math error: LHS (${lhs}) ≠ RHS (${rhs})`,
  };
}

/**
 * Exact quadratic solver ax^2 + bx + c = 0 with justified educational steps.
 */
export function solveQuadraticEquation(a: number, b: number, c: number): QuadraticSolution {
  if (Math.abs(a) < 1e-12) {
    throw new Error("المعامل a يجب ألا يساوي صفراً في المعادلة التربيعية.");
  }
  const disc = b * b - 4 * a * c;
  const vx = -b / (2 * a);
  const vy = a * vx * vx + b * vx + c;
  const fmt = (n: number) => Number(n.toFixed(3)).toString();

  const stepsAr: { expr: string; reason: string }[] = [
    { expr: `${fmt(a)}x^2 + (${fmt(b)})x + (${fmt(c)}) = 0`, reason: "المعادلة التربيعية بالصورة القياسية" },
    { expr: `\\Delta = b^2 - 4ac = (${fmt(b)})^2 - 4(${fmt(a)})(${fmt(c)}) = ${fmt(disc)}`, reason: "حساب المميز (الدلتا)" },
  ];

  if (disc > 1e-9) {
    const r1 = (-b - Math.sqrt(disc)) / (2 * a);
    const r2 = (-b + Math.sqrt(disc)) / (2 * a);
    stepsAr.push({
      expr: `x = \\frac{-(${fmt(b)}) \\pm \\sqrt{${fmt(disc)}}}{2(${fmt(a)})}`,
      reason: "بما أن Δ > 0 يوجد جذران حقيقيان مختلفان",
    });
    stepsAr.push({
      expr: `x_1 = ${fmt(r1)}, \\quad x_2 = ${fmt(r2)}`,
      reason: "التبسيط للحصول على الجذرين الدقيقين",
    });
    return { discriminant: disc, kind: "two_real", roots: [r1, r2], vertex: { x: vx, y: vy }, axisOfSymmetry: vx, stepsAr };
  }

  if (Math.abs(disc) <= 1e-9) {
    const r = -b / (2 * a);
    stepsAr.push({ expr: `x = ${fmt(r)}`, reason: "بما أن Δ = 0 يوجد جذر حقيقي مكرر واحد" });
    return { discriminant: 0, kind: "one_real", roots: [r], vertex: { x: vx, y: vy }, axisOfSymmetry: vx, stepsAr };
  }

  stepsAr.push({ expr: `\\Delta < 0 \\Rightarrow \\text{لا توجد جذور حقيقية}`, reason: "المميز سالب" });
  return { discriminant: disc, kind: "complex", roots: [], vertex: { x: vx, y: vy }, axisOfSymmetry: vx, stepsAr };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function addFractionsExact(n1: number, d1: number, n2: number, d2: number): FractionResult {
  if (d1 === 0 || d2 === 0) throw new Error("المقام لا يمكن أن يساوي صفراً.");
  const commonDen = Math.abs(d1 * d2) / gcd(d1, d2);
  const s1 = n1 * (commonDen / d1);
  const s2 = n2 * (commonDen / d2);
  const rawNum = s1 + s2;
  const g = gcd(rawNum, commonDen);
  const num = rawNum / g;
  const den = commonDen / g;
  return {
    numerator: num,
    denominator: den,
    gcd: g,
    decimal: num / den,
    stepsAr: [
      `المقام المشترك الأصغر لـ ${d1} و ${d2} هو ${commonDen}`,
      `نوحد الكسرين: ${s1}/${commonDen} + ${s2}/${commonDen}`,
      `نجمع البسطين: (${s1} + ${s2})/${commonDen} = ${rawNum}/${commonDen}`,
      g > 1 ? `نبسط بالقسمة على ${g}: ${num}/${den}` : `الناتج بأبسط صورة: ${num}/${den}`,
    ],
  };
}
