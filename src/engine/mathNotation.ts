import type { NotationMode } from "../types";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const VAR_MAP: Record<string, string> = {
  x: "س",
  X: "س",
  y: "ص",
  Y: "ص",
  z: "ع",
  Z: "ع",
  a: "أ",
  b: "ب",
  c: "ج",
  n: "ن",
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
};

export function localizeMathString(expr: string, mode: NotationMode): string {
  if (!expr) return "";
  // Normalize unicode superscripts to ^digit so parser handles them uniformly
  let normalized = expr.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => {
    const digits = m
      .split("")
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
      .join("");
    return `^${digits}`;
  });

  if (mode === "latin") return normalized;

  // Convert Latin digits & standard algebra variables to Arabic equivalents
  normalized = normalized.replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
  normalized = normalized.replace(/\b([xXyYzZabcn])\b|(?<=[0-9٠-٩)])([xXyYzZabcn])|([xXyYzZabcn])(?=[\^²³0-9٠-٩+\-*/=()])/g, (m) => {
    return VAR_MAP[m] ?? m;
  });
  return normalized;
}

export type MathNode =
  | { type: "text"; value: string; highlight?: boolean; crossOut?: boolean }
  | { type: "frac"; num: MathNode[]; den: MathNode[]; highlight?: boolean; crossOut?: boolean }
  | { type: "sqrt"; inner: MathNode[]; highlight?: boolean; crossOut?: boolean }
  | { type: "sup"; base: MathNode[]; exp: MathNode[]; highlight?: boolean; crossOut?: boolean };

function readBalanced(str: string, start: number): { content: string; end: number } {
  if (str[start] !== "(" && str[start] !== "{") {
    return { content: "", end: start };
  }
  const open = str[start];
  const close = open === "(" ? ")" : "}";
  let depth = 0;
  for (let i = start; i < str.length; i++) {
    if (str[i] === open) depth++;
    else if (str[i] === close) {
      depth--;
      if (depth === 0) {
        return { content: str.slice(start + 1, i), end: i + 1 };
      }
    }
  }
  return { content: str.slice(start + 1), end: str.length };
}

function readSimpleAtomBackward(nodes: MathNode[]): { atom: MathNode[]; rest: MathNode[] } {
  if (nodes.length === 0) return { atom: [], rest: [] };
  const last = nodes[nodes.length - 1];
  if (last.type !== "text") {
    return { atom: [last], rest: nodes.slice(0, -1) };
  }
  const val = last.value;
  // Take trailing contiguous non-operator characters (or parenthesized trailing group)
  const m = val.match(/^(.*?)([A-Za-z0-9\u0600-\u06FF.]+|\([^()]+\))$/);
  if (m && m[2]) {
    const prefix = m[1];
    const token = m[2];
    const rest = prefix ? [...nodes.slice(0, -1), { ...last, value: prefix }] : nodes.slice(0, -1);
    const cleaned = token.startsWith("(") && token.endsWith(")") ? token.slice(1, -1) : token;
    return { atom: [{ type: "text", value: cleaned, highlight: last.highlight, crossOut: last.crossOut }], rest };
  }
  return { atom: [last], rest: nodes.slice(0, -1) };
}

function readSimpleAtomForward(str: string, start: number): { content: string; end: number } {
  if (start >= str.length) return { content: "", end: start };
  if (str[start] === "(" || str[start] === "{") {
    return readBalanced(str, start);
  }
  const m = str.slice(start).match(/^([A-Za-z0-9\u0600-\u06FF.]+|\?+)/);
  if (m) {
    return { content: m[1], end: start + m[1].length };
  }
  return { content: str[start], end: start + 1 };
}

function normalizeLatexForCanvas(expr: string): string {
  return (expr || "")
    .replace(/\\placeholder(?:\[[^\]]*\])?\{([^}]*)\}/g, (_, inner) => (inner && inner.trim() ? inner : "?"))
    .replace(/\\left([(\[{|.])/g, "$1")
    .replace(/\\right([)\]}|.])/g, "$1")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\mathrm\{([^}]*)\}/g, "$1")
    .replace(/\\boxed\{([^}]*)\}/g, "[$1]")
    .replace(/\\overline\{([^}]*)\}/g, "$1")
    .replace(/\\underline\{([^}]*)\}/g, "$1")
    .replace(/\\cancel\{([^}]*)\}/g, "$1")
    .replace(/\\sqrt\[([^\]]*)\]\{/g, "\\sqrt{")
    .replace(/\^\{\\circ\}|\\circ|\\degree/g, "°")
    .replace(/\\cdot/g, "·")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\pm/g, "±")
    .replace(/\\mp/g, "∓")
    .replace(/\\neq/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\equiv/g, "≡")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\pi/g, "π")
    .replace(/\\infty/g, "∞")
    .replace(/\\theta/g, "θ")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\rightarrow|\\to/g, "→")
    .replace(/\\leftarrow/g, "←")
    .replace(/\\Rightarrow/g, "⇒")
    .replace(/\\checkmark/g, "✓")
    .replace(/\\(log|ln|sin|cos|tan|lim)\b/g, "$1")
    .replace(/\\sum/g, "Σ")
    .replace(/\\int/g, "∫")
    .replace(/\\%/g, "%")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseMathNodes(
  rawExprInput: string,
  accentPart?: string,
  crossOutPart?: string
): MathNode[] {
  const rawExpr = normalizeLatexForCanvas(rawExprInput);
  const nodes: MathNode[] = [];
  let i = 0;

  const pushText = (txt: string, highlight = false, crossOut = false) => {
    if (!txt) return;
    nodes.push({ type: "text", value: txt, highlight, crossOut });
  };

  while (i < rawExpr.length) {
    // Handle \frac{a}{b}
    if (rawExpr.startsWith("\\frac", i)) {
      let cursor = i + 5;
      while (rawExpr[cursor] === " ") cursor++;
      const numGrp = readBalanced(rawExpr, cursor);
      cursor = numGrp.end;
      while (rawExpr[cursor] === " ") cursor++;
      const denGrp = readBalanced(rawExpr, cursor);
      if (numGrp.content && denGrp.content) {
        nodes.push({
          type: "frac",
          num: parseMathNodes(numGrp.content, accentPart, crossOutPart),
          den: parseMathNodes(denGrp.content, accentPart, crossOutPart),
        });
        i = denGrp.end;
        continue;
      }
    }

    // Handle \sqrt{...}
    if (rawExpr.startsWith("\\sqrt", i)) {
      let cursor = i + 5;
      while (rawExpr[cursor] === " ") cursor++;
      const innerGrp = readBalanced(rawExpr, cursor);
      if (innerGrp.end > cursor) {
        nodes.push({
          type: "sqrt",
          inner: parseMathNodes(innerGrp.content || "?", accentPart, crossOutPart),
        });
        i = innerGrp.end;
        continue;
      }
    }

    // Handle square root √
    if (rawExpr[i] === "√") {
      const next = readSimpleAtomForward(rawExpr, i + 1);
      nodes.push({
        type: "sqrt",
        inner: parseMathNodes(next.content || "?", accentPart, crossOutPart),
      });
      i = next.end;
      continue;
    }

    // Handle superscript ^
    if (rawExpr[i] === "^" && nodes.length > 0) {
      const { atom, rest } = readSimpleAtomBackward(nodes);
      const next = readSimpleAtomForward(rawExpr, i + 1);
      nodes.length = 0;
      nodes.push(...rest);
      nodes.push({
        type: "sup",
        base: atom.length > 0 ? atom : [{ type: "text", value: "" }],
        exp: parseMathNodes(next.content, accentPart, crossOutPart),
      });
      i = next.end;
      continue;
    }

    // Handle inline fraction A/B when '/' has no surrounding spaces (or is a clear math division)
    if (rawExpr[i] === "/" && nodes.length > 0) {
      const prevChar = rawExpr[i - 1];
      const nextChar = rawExpr[i + 1];
      const isDateOrLabel = prevChar === " " && nextChar === " " && /\d{2}\s\/\s\d{2}/.test(rawExpr);
      if (!isDateOrLabel) {
        const { atom, rest } = readSimpleAtomBackward(nodes);
        let cursor = i + 1;
        while (rawExpr[cursor] === " ") cursor++;
        const next = readSimpleAtomForward(rawExpr, cursor);
        if (atom.length > 0 && next.content) {
          nodes.length = 0;
          nodes.push(...rest);
          nodes.push({
            type: "frac",
            num: atom,
            den: parseMathNodes(next.content, accentPart, crossOutPart),
          });
          i = next.end;
          continue;
        }
      }
    }

    // Read plain text until next special token (^, /, √, \frac, \sqrt)
    let j = i + 1;
    while (
      j < rawExpr.length &&
      rawExpr[j] !== "^" &&
      rawExpr[j] !== "/" &&
      rawExpr[j] !== "√" &&
      !rawExpr.startsWith("\\frac", j) &&
      !rawExpr.startsWith("\\sqrt", j)
    ) {
      j++;
    }
    const chunk = rawExpr.slice(i, j);
    applyInlineAnnotations(chunk, accentPart, crossOutPart, pushText);
    i = j;
  }

  return nodes;
}

function applyInlineAnnotations(
  chunk: string,
  accentPart: string | undefined,
  crossOutPart: string | undefined,
  push: (txt: string, highlight: boolean, crossOut: boolean) => void
) {
  const accent = (accentPart || "").trim();
  const cross = (crossOutPart || "").trim();

  if (!accent && !cross) {
    push(chunk, false, false);
    return;
  }

  // Prefer crossOut splitting first, then accent splitting
  let segments: { txt: string; cross: boolean }[] = [{ txt: chunk, cross: false }];
  if (cross) {
    segments = [];
    let pos = 0;
    while (pos < chunk.length) {
      const idx = chunk.indexOf(cross, pos);
      if (idx === -1) {
        segments.push({ txt: chunk.slice(pos), cross: false });
        break;
      }
      if (idx > pos) segments.push({ txt: chunk.slice(pos, idx), cross: false });
      segments.push({ txt: cross, cross: true });
      pos = idx + cross.length;
    }
  }

  for (const seg of segments) {
    if (!accent || seg.cross) {
      push(seg.txt, false, seg.cross);
      continue;
    }
    let pos = 0;
    while (pos < seg.txt.length) {
      const idx = seg.txt.indexOf(accent, pos);
      if (idx === -1) {
        push(seg.txt.slice(pos), false, false);
        break;
      }
      if (idx > pos) push(seg.txt.slice(pos, idx), false, false);
      push(accent, true, false);
      pos = idx + accent.length;
    }
  }
}

interface BoxMetrics {
  width: number;
  height: number;
  ascent: number;
  descent: number;
}

function measureNodes(
  ctx: CanvasRenderingContext2D,
  nodes: MathNode[],
  fontSize: number
): BoxMetrics {
  let width = 0;
  let ascent = fontSize * 0.55;
  let descent = fontSize * 0.45;

  for (const node of nodes) {
    if (node.type === "text") {
      ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      width += ctx.measureText(node.value).width;
    } else if (node.type === "sup") {
      const baseM = measureNodes(ctx, node.base, fontSize);
      const expM = measureNodes(ctx, node.exp, Math.round(fontSize * 0.56));
      width += baseM.width + expM.width + fontSize * 0.04;
      ascent = Math.max(ascent, baseM.ascent + expM.height * 0.55);
      descent = Math.max(descent, baseM.descent);
    } else if (node.type === "frac") {
      const subSize = Math.round(fontSize * 0.72);
      const numM = measureNodes(ctx, node.num, subSize);
      const denM = measureNodes(ctx, node.den, subSize);
      const barW = Math.max(numM.width, denM.width) + fontSize * 0.36;
      width += barW + fontSize * 0.14;
      ascent = Math.max(ascent, numM.height + fontSize * 0.18);
      descent = Math.max(descent, denM.height + fontSize * 0.18);
    } else if (node.type === "sqrt") {
      const innerM = measureNodes(ctx, node.inner, fontSize);
      const hookW = fontSize * 0.62;
      width += hookW + innerM.width + fontSize * 0.22;
      ascent = Math.max(ascent, innerM.ascent + fontSize * 0.24);
      descent = Math.max(descent, innerM.descent);
    }
  }

  return { width, height: ascent + descent, ascent, descent };
}

function drawNodes(
  ctx: CanvasRenderingContext2D,
  nodes: MathNode[],
  startX: number,
  baselineY: number,
  fontSize: number,
  inkColor: string,
  accentColor: string,
  crossProgress: number
): number {
  let cursorX = startX;

  for (const node of nodes) {
    if (node.type === "text") {
      ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const w = ctx.measureText(node.value).width;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = node.crossOut ? accentColor : node.highlight ? accentColor : inkColor;
      ctx.fillText(node.value, cursorX, baselineY);

      if (node.crossOut && crossProgress > 0) {
        drawAnimatedCrossOut(ctx, cursorX, baselineY, w, fontSize, accentColor, crossProgress);
      }
      cursorX += w;
    } else if (node.type === "sup") {
      const baseW = drawNodes(
        ctx,
        node.base,
        cursorX,
        baselineY,
        fontSize,
        inkColor,
        accentColor,
        crossProgress
      );
      const expSize = Math.round(fontSize * 0.56);
      const expW = drawNodes(
        ctx,
        node.exp,
        cursorX + baseW + fontSize * 0.03,
        baselineY - fontSize * 0.42,
        expSize,
        node.highlight ? accentColor : accentColor,
        accentColor,
        crossProgress
      );
      cursorX += baseW + expW + fontSize * 0.06;
    } else if (node.type === "frac") {
      const subSize = Math.round(fontSize * 0.72);
      const numM = measureNodes(ctx, node.num, subSize);
      const denM = measureNodes(ctx, node.den, subSize);
      const barW = Math.max(numM.width, denM.width) + fontSize * 0.36;
      const centerX = cursorX + fontSize * 0.07 + barW / 2;

      // Numerator above bar
      drawNodes(
        ctx,
        node.num,
        centerX - numM.width / 2,
        baselineY - fontSize * 0.56,
        subSize,
        inkColor,
        accentColor,
        crossProgress
      );

      // Fraction bar
      ctx.save();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.065));
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(centerX - barW / 2, baselineY);
      ctx.lineTo(centerX + barW / 2, baselineY);
      ctx.stroke();
      ctx.restore();

      // Denominator below bar
      drawNodes(
        ctx,
        node.den,
        centerX - denM.width / 2,
        baselineY + fontSize * 0.58,
        subSize,
        accentColor,
        accentColor,
        crossProgress
      );

      cursorX += barW + fontSize * 0.14;
    } else if (node.type === "sqrt") {
      const innerM = measureNodes(ctx, node.inner, fontSize);
      const hookW = fontSize * 0.58;
      const padR = fontSize * 0.14;
      const topY = baselineY - innerM.ascent - fontSize * 0.08;
      const botY = baselineY + innerM.descent * 0.72;

      // Vector radical symbol + extended overbar
      ctx.save();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.075));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(cursorX + hookW * 0.08, baselineY + fontSize * 0.06);
      ctx.lineTo(cursorX + hookW * 0.34, baselineY + fontSize * 0.06);
      ctx.lineTo(cursorX + hookW * 0.56, botY);
      ctx.lineTo(cursorX + hookW * 0.94, topY);
      ctx.lineTo(cursorX + hookW + innerM.width + padR, topY);
      ctx.stroke();
      ctx.restore();

      drawNodes(
        ctx,
        node.inner,
        cursorX + hookW + fontSize * 0.04,
        baselineY,
        fontSize,
        inkColor,
        accentColor,
        crossProgress
      );

      cursorX += hookW + innerM.width + padR + fontSize * 0.08;
    }
  }

  return cursorX - startX;
}

function drawAnimatedCrossOut(
  ctx: CanvasRenderingContext2D,
  x: number,
  cy: number,
  w: number,
  fontSize: number,
  color: string,
  progress: number
) {
  const p = Math.max(0, Math.min(1, progress));
  const x1 = x - 8;
  const y1 = cy + fontSize * 0.36;
  const x2 = x + w + 8;
  const y2 = cy - fontSize * 0.36;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(5, fontSize * 0.085);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p);
  ctx.stroke();
  ctx.restore();
}

export interface RichMathOptions {
  cx: number;
  cy: number;
  baseSize: number;
  maxWidth?: number;
  inkColor: string;
  accentColor: string;
  accentPart?: string;
  crossOutPart?: string;
  crossProgress?: number;
  alpha?: number;
  notationMode?: NotationMode;
}

export function drawRichMath(
  ctx: CanvasRenderingContext2D,
  rawExpr: string,
  opts: RichMathOptions
) {
  if (!rawExpr) return;
  const mode = opts.notationMode || "latin";
  const expr = localizeMathString(rawExpr, mode);
  const accent = opts.accentPart ? localizeMathString(opts.accentPart, mode) : undefined;
  const crossOut = opts.crossOutPart ? localizeMathString(opts.crossOutPart, mode) : undefined;

  const isPureArabic = /[\u0600-\u06FF]/.test(expr) && !/[0-9٠-٩=+\-×÷√^/\\<>≈≠≤≥±()%]/.test(expr);
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;

  if (isPureArabic) {
    let sz = opts.baseSize;
    const maxW = opts.maxWidth ?? 900;
    ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    while (ctx.measureText(expr).width > maxW && sz > 30) {
      sz -= 4;
      ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillStyle = opts.inkColor;
    ctx.fillText(expr, opts.cx, opts.cy);
    ctx.restore();
    return;
  }

  // Handle mixed Arabic prose + inline math formulas seamlessly on Canvas
  const arabicWords = expr.match(/[\u0600-\u06FF]{2,}/g) || [];
  if (arabicWords.length > 0) {
    const segments: { type: "arabic" | "math"; value: string }[] = [];
    const tokenRegex = /([\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,})*)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(expr)) !== null) {
      if (match.index > lastIndex) {
        const mPart = expr.slice(lastIndex, match.index).trim();
        if (mPart) segments.push({ type: "math", value: mPart });
      }
      const aPart = match[1].trim();
      if (aPart) segments.push({ type: "arabic", value: aPart });
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < expr.length) {
      const mPart = expr.slice(lastIndex).trim();
      if (mPart) segments.push({ type: "math", value: mPart });
    }

    if (segments.length > 1 || (segments.length === 1 && segments[0].type === "arabic")) {
      const maxW = opts.maxWidth ?? 900;
      let fontSize = Math.round(opts.baseSize * 0.88);
      const measureMixed = (sz: number) => {
        const gap = Math.max(10, sz * 0.25);
        let total = 0;
        const measured = segments.map((seg) => {
          if (seg.type === "arabic") {
            ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
            const w = ctx.measureText(seg.value).width;
            total += w;
            return { seg, w, nodes: [] as MathNode[] };
          }
          const nodes = parseMathNodes(seg.value, accent, crossOut);
          const m = measureNodes(ctx, nodes, sz);
          total += m.width;
          return { seg, w: m.width, nodes };
        });
        total += gap * Math.max(0, segments.length - 1);
        return { total, gap, measured };
      };

      let layout = measureMixed(fontSize);
      while (layout.total > maxW && fontSize > 28) {
        fontSize -= 4;
        layout = measureMixed(fontSize);
      }

      // RTL layout: first segment starts on the right edge
      let rightCursor = opts.cx + layout.total / 2;
      for (const item of layout.measured) {
        if (item.seg.type === "arabic") {
          ctx.font = `700 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = "rtl";
          ctx.fillStyle = opts.inkColor;
          ctx.fillText(item.seg.value, rightCursor - item.w / 2, opts.cy);
        } else {
          ctx.direction = "ltr";
          drawNodes(
            ctx,
            item.nodes,
            rightCursor - item.w,
            opts.cy,
            fontSize,
            opts.inkColor,
            opts.accentColor,
            opts.crossProgress ?? 1
          );
        }
        rightCursor -= item.w + layout.gap;
      }

      ctx.restore();
      return;
    }
  }

  ctx.direction = "ltr";
  const nodes = parseMathNodes(expr, accent, crossOut);
  let fontSize = opts.baseSize;
  const maxW = opts.maxWidth ?? 900;
  let metrics = measureNodes(ctx, nodes, fontSize);
  while (metrics.width > maxW && fontSize > 34) {
    fontSize -= 4;
    metrics = measureNodes(ctx, nodes, fontSize);
  }

  drawNodes(
    ctx,
    nodes,
    opts.cx - metrics.width / 2,
    opts.cy,
    fontSize,
    opts.inkColor,
    opts.accentColor,
    opts.crossProgress ?? 1
  );

  ctx.restore();
}
