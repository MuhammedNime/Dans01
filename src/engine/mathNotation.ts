import type { NotationMode } from "../types";
import { getSemanticVariableColor, isPureArabicText, splitMixedArabicAndMath } from "./katexLatex";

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
  const normalized = expr.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => {
    const digits = m
      .split("")
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
      .join("");
    return digits.length > 1 ? `^(${digits})` : `^${digits}`;
  });

  if (mode === "latin") return normalized;

  // Protect LaTeX commands & environments (\frac, \begin{pmatrix}, \\, etc.) before replacing digits/letters
  const placeholders: string[] = [];
  const shielded = normalized.replace(/\\(?:begin|end)\{[^}]+\}|\\\\|\\[a-zA-Z]+/g, (cmd) => {
    const idx = placeholders.length;
    placeholders.push(cmd);
    return `@@MCMD${idx}@@`;
  });

  let localized = shielded.replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
  localized = localized.replace(
    /\b([xXyYzZabcn])\b|(?<=[0-9٠-٩)_])([xXyYzZabcn])|([xXyYzZabcn])(?=[\^_²³0-9٠-٩+\-*/=()])/g,
    (m) => VAR_MAP[m] ?? m
  );
  return localized.replace(/@@MCMD(\d+)@@/g, (_, idxStr) => placeholders[Number(idxStr)] || "");
}

export type MathNode =
  | { type: "text"; value: string; highlight?: boolean; crossOut?: boolean }
  | { type: "frac"; num: MathNode[]; den: MathNode[]; highlight?: boolean; crossOut?: boolean }
  | { type: "sqrt"; inner: MathNode[]; root?: MathNode[]; highlight?: boolean; crossOut?: boolean }
  | {
      type: "sup";
      base: MathNode[];
      exp: MathNode[];
      wrapParens?: boolean;
      highlight?: boolean;
      crossOut?: boolean;
    }
  | { type: "sub"; base: MathNode[]; sub: MathNode[]; highlight?: boolean; crossOut?: boolean }
  | {
      type: "bigop";
      symbol: string;
      lower?: MathNode[];
      upper?: MathNode[];
      highlight?: boolean;
      crossOut?: boolean;
    }
  | {
      type: "accent";
      kind: "vec" | "overline" | "hat";
      inner: MathNode[];
      highlight?: boolean;
      crossOut?: boolean;
    }
  | {
      type: "matrix";
      delim: "pmatrix" | "bmatrix" | "vmatrix";
      rows: MathNode[][][];
      highlight?: boolean;
      crossOut?: boolean;
    };

function readBalanced(str: string, start: number): { content: string; end: number } {
  if (str[start] !== "(" && str[start] !== "{" && str[start] !== "[") {
    return { content: "", end: start };
  }
  const open = str[start];
  const close = open === "(" ? ")" : open === "{" ? "}" : "]";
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

function readSimpleAtomBackward(
  nodes: MathNode[],
  keepGroupParens = false
): { atom: MathNode[]; rest: MathNode[]; hadParens: boolean } {
  if (nodes.length === 0) return { atom: [], rest: [], hadParens: false };
  const last = nodes[nodes.length - 1];
  if (last.type !== "text") {
    return {
      atom: [last],
      rest: nodes.slice(0, -1),
      hadParens: keepGroupParens && last.type === "frac",
    };
  }

  // Handle trailing balanced (...) across one or multiple MathNodes (e.g. "(x+3)^2" or "(8/9)^2")
  const trimmedEnd = last.value.replace(/\s+$/, "");
  if (trimmedEnd.endsWith(")")) {
    let depth = 0;
    for (let nodeIdx = nodes.length - 1; nodeIdx >= 0; nodeIdx--) {
      const n = nodes[nodeIdx];
      if (n.type !== "text") continue;
      const str = nodeIdx === nodes.length - 1 ? trimmedEnd : n.value;
      for (let k = str.length - 1; k >= 0; k--) {
        if (str[k] === ")") {
          depth++;
        } else if (str[k] === "(") {
          depth--;
          if (depth === 0) {
            const prefix = str.slice(0, k);
            const rest: MathNode[] = [
              ...nodes.slice(0, nodeIdx),
              ...(prefix ? [{ ...n, value: prefix }] : []),
            ];

            if (nodeIdx === nodes.length - 1) {
              const innerText = str.slice(k + 1, -1);
              return {
                atom: [{ type: "text", value: innerText, highlight: n.highlight, crossOut: n.crossOut }],
                rest,
                hadParens: keepGroupParens,
              };
            }

            const atom: MathNode[] = [];
            const firstAfterOpen = str.slice(k + 1);
            if (firstAfterOpen) {
              atom.push({ ...n, value: firstAfterOpen });
            }
            for (let mid = nodeIdx + 1; mid < nodes.length - 1; mid++) {
              atom.push(nodes[mid]);
            }
            const lastBeforeClose = trimmedEnd.slice(0, -1);
            if (lastBeforeClose) {
              atom.push({ ...last, value: lastBeforeClose });
            }
            return {
              atom: atom.length > 0 ? atom : [{ type: "text", value: "" }],
              rest,
              hadParens: keepGroupParens,
            };
          }
        }
      }
    }
  }

  const val = last.value;
  // Take trailing contiguous LaTeX command, primed symbol, or alphanumeric/Arabic/dot characters
  const m = val.match(/^(.*?)(\\[A-Za-z]+|[A-Za-z0-9\u0600-\u06FF.]+'+|[A-Za-z0-9\u0600-\u06FF.]+)\s*$/);
  if (m && m[2]) {
    const prefix = m[1];
    const token = m[2];
    const rest = prefix ? [...nodes.slice(0, -1), { ...last, value: prefix }] : nodes.slice(0, -1);
    return {
      atom: [{ type: "text", value: token, highlight: last.highlight, crossOut: last.crossOut }],
      rest,
      hadParens: false,
    };
  }
  return { atom: [last], rest: nodes.slice(0, -1), hadParens: false };
}

function readSimpleAtomForward(str: string, start: number): { content: string; end: number } {
  if (start >= str.length) return { content: "", end: start };
  if (str[start] === "(" || str[start] === "{") {
    return readBalanced(str, start);
  }
  const m = str.slice(start).match(/^([+-]?(?:\\[A-Za-z]+|[A-Za-z0-9\u0600-\u06FF.]+)|\?+)/);
  if (m) {
    return { content: m[1], end: start + m[1].length };
  }
  return { content: str[start], end: start + 1 };
}

function normalizeLatexForCanvas(expr: string): string {
  return (expr || "")
    .replace(/\\\\(?=(?:frac|sqrt|cdot|times|div|dots|cdots|ldots|vdots|ddots|pi|theta|alpha|beta|gamma|Delta|infty|approx|neq|ne|le|leq|ge|geq|pm|mp|to|rightarrow|leftarrow|Rightarrow|leftrightarrow|Leftrightarrow|implies|iff|text|textbf|textit|mathrm|mathbf|operatorname|mathbb|boxed|underline|left|right|in|notin|cup|cap|subset|subseteq|emptyset|angle|triangle|perp|parallel|equiv|cong|sim|forall|exists|therefore|because|circ|degree|prime|quad|qquad|cancel)\b)/g, "\\")
    .replace(/\\placeholder(?:\[[^\]]*\])?\{([^}]*)\}/g, (_, inner) => (inner && inner.trim() ? inner : "?"))
    .replace(/\\frac\s*([0-9A-Za-z])\s*([0-9A-Za-z])(?![A-Za-z0-9{])/g, "\\frac{$1}{$2}")
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)(?:l|r)?\./g, "")
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)(?:l|r)?([()[\]|{}])/g, "$1")
    .replace(/\\([{}])/g, "$1")
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\textbf\{([^}]*)\}/g, "$1")
    .replace(/\\textit\{([^}]*)\}/g, "$1")
    .replace(/\\mathrm\{([^}]*)\}/g, "$1")
    .replace(/\\mathbf\{([^}]*)\}/g, "$1")
    .replace(/\\operatorname\{([^}]*)\}/g, "$1")
    .replace(/\\mathbb\{R\}/g, "ℝ")
    .replace(/\\mathbb\{N\}/g, "ℕ")
    .replace(/\\mathbb\{Z\}/g, "ℤ")
    .replace(/\\mathbb\{Q\}/g, "ℚ")
    .replace(/\\mathbb\{C\}/g, "ℂ")
    .replace(/\\boxed\{([^}]*)\}/g, "[$1]")
    .replace(/\\underline\{([^}]*)\}/g, "$1")
    .replace(/\\(?:cdots|ldots|dots)(?![A-Za-z])/g, "…")
    .replace(/\\vdots(?![A-Za-z])/g, "⋮")
    .replace(/\\ddots(?![A-Za-z])/g, "⋱")
    .replace(/\\qquad/g, "  ")
    .replace(/\\quad/g, " ")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\^\{\\circ\}|\\circ|\\degree/g, "°")
    .replace(/\\prime\b/g, "′")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\times\b/g, "×")
    .replace(/\\div\b/g, "÷")
    .replace(/\\pm\b/g, "±")
    .replace(/\\mp\b/g, "∓")
    .replace(/\\neq\b|\\ne\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\equiv\b/g, "≡")
    .replace(/\\leq\b|\\le\b/g, "≤")
    .replace(/\\geq\b|\\ge\b/g, "≥")
    .replace(/\\propto\b/g, "∝")
    .replace(/\\pi\b/g, "π")
    .replace(/\\infty\b/g, "∞")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\Delta\b/g, "Δ")
    .replace(/\\sigma\b/g, "σ")
    .replace(/\\mu\b/g, "μ")
    .replace(/\\lambda\b/g, "λ")
    .replace(/\\phi\b/g, "φ")
    .replace(/\\omega\b/g, "ω")
    .replace(/\\Omega\b/g, "Ω")
    .replace(/\\in\b/g, "∈")
    .replace(/\\notin\b/g, "∉")
    .replace(/\\subseteq\b/g, "⊆")
    .replace(/\\subset\b/g, "⊂")
    .replace(/\\supseteq\b/g, "⊇")
    .replace(/\\supset\b/g, "⊃")
    .replace(/\\cup\b/g, "∪")
    .replace(/\\cap\b/g, "∩")
    .replace(/\\emptyset\b|\\varnothing\b/g, "∅")
    .replace(/\\setminus\b/g, "∖")
    .replace(/\\forall\b/g, "∀")
    .replace(/\\exists\b/g, "∃")
    .replace(/\\therefore\b/g, "∴")
    .replace(/\\because\b/g, "∵")
    .replace(/\\angle\b/g, "∠")
    .replace(/\\triangle\b/g, "△")
    .replace(/\\perp\b/g, "⊥")
    .replace(/\\parallel\b/g, "∥")
    .replace(/\\cong\b/g, "≅")
    .replace(/\\sim\b/g, "∼")
    .replace(/\\lfloor\b/g, "⌊")
    .replace(/\\rfloor\b/g, "⌋")
    .replace(/\\lceil\b/g, "⌈")
    .replace(/\\rceil\b/g, "⌉")
    .replace(/\\mid\b/g, "|")
    .replace(/\\\|/g, "‖")
    .replace(/\\leftrightarrow\b/g, "↔")
    .replace(/\\Leftrightarrow\b|\\iff\b/g, "⇔")
    .replace(/\\Rightarrow\b|\\implies\b/g, "⇒")
    .replace(/\\rightarrow\b|\\to\b|->/g, "→")
    .replace(/\\leftarrow\b/g, "←")
    .replace(/\\bullet\b/g, "•")
    .replace(/\\ast\b/g, "∗")
    .replace(/\\checkmark\b/g, "✓")
    .replace(/\\(arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|sin|cos|tan|sec|csc|cot|exp)\b/g, "$1")
    .replace(/\\%/g, "%")
    .replace(/\s+/g, " ")
    .trim();
}

function readBigOpLimits(
  str: string,
  cursorStart: number,
  accentPart?: string,
  crossOutPart?: string
): { lower?: MathNode[]; upper?: MathNode[]; end: number } {
  let cursor = cursorStart;
  let lower: MathNode[] | undefined;
  let upper: MathNode[] | undefined;

  for (let pass = 0; pass < 2; pass++) {
    while (str[cursor] === " ") cursor++;
    if (str[cursor] === "_" && !lower) {
      const grp = readSimpleAtomForward(str, cursor + 1);
      lower = parseMathNodes(grp.content, accentPart, crossOutPart);
      cursor = grp.end;
      continue;
    }
    if (str[cursor] === "^" && !upper) {
      const grp = readSimpleAtomForward(str, cursor + 1);
      upper = parseMathNodes(grp.content, accentPart, crossOutPart);
      cursor = grp.end;
      continue;
    }
    break;
  }

  return { lower, upper, end: cursor };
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
    // Handle \begin{pmatrix|bmatrix|vmatrix} ... \end{...}
    const matMatch = rawExpr.slice(i).match(/^\\begin\{(pmatrix|bmatrix|vmatrix)\}/);
    if (matMatch) {
      const delim = matMatch[1] as "pmatrix" | "bmatrix" | "vmatrix";
      const endTag = `\\end{${delim}}`;
      const bodyStart = i + matMatch[0].length;
      const bodyEnd = rawExpr.indexOf(endTag, bodyStart);
      if (bodyEnd !== -1) {
        const body = rawExpr.slice(bodyStart, bodyEnd).trim();
        const rowStrs = body.split(/\\\\/).map((r) => r.trim());
        const rows = rowStrs
          .filter((r) => r.length > 0)
          .map((r) =>
            r.split("&").map((cell) => parseMathNodes(cell.trim() || " ", accentPart, crossOutPart))
          );
        if (rows.length > 0) {
          nodes.push({ type: "matrix", delim, rows });
          i = bodyEnd + endTag.length;
          continue;
        }
      }
    }

    // Handle \frac{a}{b}
    if (rawExpr.startsWith("\\frac", i)) {
      let cursor = i + 5;
      while (rawExpr[cursor] === " ") cursor++;
      const numGrp = readBalanced(rawExpr, cursor);
      cursor = numGrp.end;
      while (rawExpr[cursor] === " ") cursor++;
      const denGrp = readBalanced(rawExpr, cursor);
      if (numGrp.end > i + 5 && denGrp.end > numGrp.end) {
        nodes.push({
          type: "frac",
          num: parseMathNodes(numGrp.content || " ", accentPart, crossOutPart),
          den: parseMathNodes(denGrp.content || " ", accentPart, crossOutPart),
        });
        i = denGrp.end;
        continue;
      }
    }

    // Handle \sqrt[n]{...} and \sqrt{...}
    if (rawExpr.startsWith("\\sqrt", i)) {
      let cursor = i + 5;
      while (rawExpr[cursor] === " ") cursor++;
      let rootNodes: MathNode[] | undefined;
      if (rawExpr[cursor] === "[") {
        const rootGrp = readBalanced(rawExpr, cursor);
        if (rootGrp.end > cursor) {
          rootNodes = parseMathNodes(rootGrp.content || " ", accentPart, crossOutPart);
          cursor = rootGrp.end;
          while (rawExpr[cursor] === " ") cursor++;
        }
      }
      const innerGrp = readBalanced(rawExpr, cursor);
      if (innerGrp.end > cursor) {
        nodes.push({
          type: "sqrt",
          inner: parseMathNodes(innerGrp.content || "?", accentPart, crossOutPart),
          root: rootNodes,
        });
        i = innerGrp.end;
        continue;
      }
    }

    // Handle \cancel{...}
    if (rawExpr.startsWith("\\cancel", i)) {
      let cursor = i + 7;
      while (rawExpr[cursor] === " ") cursor++;
      const grp = readBalanced(rawExpr, cursor);
      if (grp.end > cursor) {
        const markCross = (list: MathNode[]): MathNode[] =>
          list.map((n) => ({ ...n, crossOut: true }));
        nodes.push(...markCross(parseMathNodes(grp.content || " ", accentPart, crossOutPart)));
        i = grp.end;
        continue;
      }
    }

    // Handle \vec{...}, \overline{...}, \hat{...}
    const accentMatch = rawExpr.slice(i).match(/^\\(vec|overline|hat)\b/);
    if (accentMatch) {
      const kind = accentMatch[1] as "vec" | "overline" | "hat";
      let cursor = i + accentMatch[0].length;
      while (rawExpr[cursor] === " ") cursor++;
      const grp = readBalanced(rawExpr, cursor);
      if (grp.end > cursor) {
        nodes.push({
          type: "accent",
          kind,
          inner: parseMathNodes(grp.content || " ", accentPart, crossOutPart),
        });
        i = grp.end;
        continue;
      }
    }

    // Handle big operators: \int, \sum, \prod, \lim, bare lim_{...}, or unicode ∫, Σ
    const bigOpMatch = rawExpr.slice(i).match(/^(\\(?:int|sum|prod|lim)\b|lim(?=\s*_)|[∫Σ])/);
    if (bigOpMatch) {
      const rawSym = bigOpMatch[1];
      const sym =
        rawSym === "\\int" || rawSym === "∫"
          ? "∫"
          : rawSym === "\\sum" || rawSym === "Σ"
            ? "Σ"
            : rawSym === "\\prod"
              ? "Π"
              : "lim";
      const limits = readBigOpLimits(rawExpr, i + rawSym.length, accentPart, crossOutPart);
      if (limits.lower || limits.upper || sym === "∫" || sym === "Σ" || sym === "Π") {
        nodes.push({
          type: "bigop",
          symbol: sym,
          lower: limits.lower,
          upper: limits.upper,
        });
        i = limits.end;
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
      const { atom, rest, hadParens } = readSimpleAtomBackward(nodes, true);
      const next = readSimpleAtomForward(rawExpr, i + 1);
      nodes.length = 0;
      nodes.push(...rest);
      nodes.push({
        type: "sup",
        base: atom.length > 0 ? atom : [{ type: "text", value: "" }],
        exp: parseMathNodes(next.content, accentPart, crossOutPart),
        wrapParens: hadParens,
      });
      i = next.end;
      continue;
    }

    // Handle subscript _ (when attached to variable/term without surrounding blank placeholder)
    if (rawExpr[i] === "_" && nodes.length > 0 && rawExpr[i - 1] !== " " && rawExpr[i + 1] !== " ") {
      const { atom, rest } = readSimpleAtomBackward(nodes, false);
      const next = readSimpleAtomForward(rawExpr, i + 1);
      nodes.length = 0;
      nodes.push(...rest);
      nodes.push({
        type: "sub",
        base: atom.length > 0 ? atom : [{ type: "text", value: "" }],
        sub: parseMathNodes(next.content, accentPart, crossOutPart),
      });
      i = next.end;
      continue;
    }

    // Handle inline fraction A/B when '/' has no surrounding date format
    if (rawExpr[i] === "/" && nodes.length > 0) {
      const prevChar = rawExpr[i - 1];
      const nextChar = rawExpr[i + 1];
      const isDateOrLabel = prevChar === " " && nextChar === " " && /\d{2}\s\/\s\d{2}/.test(rawExpr);
      if (!isDateOrLabel) {
        const { atom, rest } = readSimpleAtomBackward(nodes, false);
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

    // Read plain text until next special token
    let j = i + 1;
    while (
      j < rawExpr.length &&
      rawExpr[j] !== "^" &&
      rawExpr[j] !== "_" &&
      rawExpr[j] !== "/" &&
      rawExpr[j] !== "√" &&
      rawExpr[j] !== "∫" &&
      rawExpr[j] !== "Σ" &&
      !rawExpr.startsWith("\\frac", j) &&
      !rawExpr.startsWith("\\sqrt", j) &&
      !rawExpr.startsWith("\\cancel", j) &&
      !rawExpr.startsWith("\\vec", j) &&
      !rawExpr.startsWith("\\overline", j) &&
      !rawExpr.startsWith("\\hat", j) &&
      !rawExpr.startsWith("\\int", j) &&
      !rawExpr.startsWith("\\sum", j) &&
      !rawExpr.startsWith("\\prod", j) &&
      !rawExpr.startsWith("\\lim", j) &&
      !rawExpr.startsWith("\\begin{", j)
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

function measureMatrixLayout(
  ctx: CanvasRenderingContext2D,
  rows: MathNode[][][],
  fontSize: number
) {
  const cellSize = Math.round(fontSize * 0.78);
  const colCount = Math.max(...rows.map((r) => r.length), 1);
  const colWidths = new Array(colCount).fill(cellSize * 0.7);
  const rowHeights = rows.map(() => cellSize * 1.15);

  const cellMetrics = rows.map((row, rIdx) =>
    row.map((cellNodes, cIdx) => {
      const m = measureNodes(ctx, cellNodes, cellSize);
      colWidths[cIdx] = Math.max(colWidths[cIdx], m.width + cellSize * 0.2);
      rowHeights[rIdx] = Math.max(rowHeights[rIdx], m.height + cellSize * 0.14);
      return m;
    })
  );

  const colGap = cellSize * 0.45;
  const rowGap = cellSize * 0.28;
  const bracketW = Math.max(10, fontSize * 0.26);
  const innerW = colWidths.reduce((a, b) => a + b, 0) + Math.max(0, colCount - 1) * colGap;
  const totalH = rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, rows.length - 1) * rowGap + cellSize * 0.2;

  return {
    cellSize,
    colWidths,
    rowHeights,
    cellMetrics,
    colGap,
    rowGap,
    bracketW,
    innerW,
    totalW: innerW + bracketW * 2 + fontSize * 0.14,
    totalH,
  };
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
      let parenW = 0;
      if (node.wrapParens) {
        ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
        parenW = ctx.measureText("(").width + ctx.measureText(")").width + fontSize * 0.06;
      }
      width += parenW + baseM.width + expM.width + fontSize * 0.06;
      ascent = Math.max(ascent, baseM.ascent + expM.height * 0.55);
      descent = Math.max(descent, baseM.descent);
    } else if (node.type === "sub") {
      const baseM = measureNodes(ctx, node.base, fontSize);
      const subM = measureNodes(ctx, node.sub, Math.round(fontSize * 0.54));
      width += baseM.width + subM.width + fontSize * 0.04;
      ascent = Math.max(ascent, baseM.ascent);
      descent = Math.max(descent, baseM.descent + subM.height * 0.42);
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
      const rootW = node.root
        ? Math.max(fontSize * 0.24, measureNodes(ctx, node.root, Math.round(fontSize * 0.44)).width + fontSize * 0.06)
        : 0;
      const hookW = fontSize * 0.62 + rootW * 0.45;
      width += hookW + innerM.width + fontSize * 0.22;
      ascent = Math.max(ascent, innerM.ascent + fontSize * 0.28);
      descent = Math.max(descent, innerM.descent);
    } else if (node.type === "accent") {
      const innerM = measureNodes(ctx, node.inner, fontSize);
      width += innerM.width + fontSize * 0.06;
      ascent = Math.max(ascent, innerM.ascent + fontSize * 0.28);
      descent = Math.max(descent, innerM.descent);
    } else if (node.type === "bigop") {
      const opSize = node.symbol === "lim" ? Math.round(fontSize * 0.86) : Math.round(fontSize * 1.24);
      const limSize = Math.round(fontSize * 0.46);
      ctx.font = `800 ${opSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const symW = ctx.measureText(node.symbol).width;
      const lowM = node.lower ? measureNodes(ctx, node.lower, limSize) : null;
      const upM = node.upper ? measureNodes(ctx, node.upper, limSize) : null;
      const colW = Math.max(symW, lowM?.width || 0, upM?.width || 0) + fontSize * 0.18;
      width += colW;
      ascent = Math.max(ascent, opSize * 0.55 + (upM ? upM.height + fontSize * 0.08 : 0));
      descent = Math.max(descent, opSize * 0.48 + (lowM ? lowM.height + fontSize * 0.08 : 0));
    } else if (node.type === "matrix") {
      const mat = measureMatrixLayout(ctx, node.rows, fontSize);
      width += mat.totalW;
      ascent = Math.max(ascent, mat.totalH / 2 + fontSize * 0.1);
      descent = Math.max(descent, mat.totalH / 2 + fontSize * 0.1);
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
  crossProgress: number,
  semanticCfg?: { enabled: boolean; isDarkStage: boolean }
): number {
  let cursorX = startX;

  for (const node of nodes) {
    if (node.type === "text") {
      ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const w = ctx.measureText(node.value).width;
      const hasAr = /[\u0600-\u06FF]/.test(node.value);
      ctx.save();
      ctx.textBaseline = "middle";
      if (node.crossOut || node.highlight) {
        ctx.fillStyle = accentColor;
        if (hasAr) {
          ctx.direction = "rtl";
          ctx.textAlign = "right";
          ctx.fillText(node.value, cursorX + w, baselineY);
        } else {
          ctx.direction = "ltr";
          ctx.textAlign = "left";
          ctx.fillText(node.value, cursorX, baselineY);
        }
      } else if (semanticCfg?.enabled && !hasAr) {
        // Split into sub-runs so standalone variables (x, y, z, t, θ, π, ...) receive consistent 3B1B colors without shifting glyph width
        const parts = node.value.split(/((?<![A-Za-z])[xyzXYZtθπαβφ](?![A-Za-z0-9]))/g);
        let subX = cursorX;
        ctx.direction = "ltr";
        ctx.textAlign = "left";
        for (const part of parts) {
          if (!part) continue;
          const semCol = getSemanticVariableColor(part, semanticCfg.isDarkStage);
          ctx.fillStyle = semCol || inkColor;
          ctx.fillText(part, subX, baselineY);
          subX += ctx.measureText(part).width;
        }
      } else if (semanticCfg?.enabled && hasAr && /^[سصع]$/.test(node.value.trim())) {
        const semCol = getSemanticVariableColor(node.value.trim(), semanticCfg.isDarkStage);
        ctx.fillStyle = semCol || inkColor;
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillText(node.value, cursorX + w, baselineY);
      } else {
        ctx.fillStyle = inkColor;
        if (hasAr) {
          ctx.direction = "rtl";
          ctx.textAlign = "right";
          ctx.fillText(node.value, cursorX + w, baselineY);
        } else {
          ctx.direction = "ltr";
          ctx.textAlign = "left";
          ctx.fillText(node.value, cursorX, baselineY);
        }
      }
      ctx.restore();

      if (node.crossOut && crossProgress > 0) {
        drawAnimatedCrossOut(ctx, cursorX, baselineY, w, fontSize, accentColor, crossProgress);
      }
      cursorX += w;
    } else if (node.type === "sup") {
      let openW = 0;
      let closeW = 0;
      if (node.wrapParens) {
        ctx.save();
        ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.direction = "ltr";
        ctx.fillStyle = node.highlight ? accentColor : inkColor;
        openW = ctx.measureText("(").width + fontSize * 0.03;
        ctx.fillText("(", cursorX, baselineY);
        ctx.restore();
      }
      const baseW = drawNodes(
        ctx,
        node.base,
        cursorX + openW,
        baselineY,
        fontSize,
        inkColor,
        accentColor,
        crossProgress,
        semanticCfg
      );
      if (node.wrapParens) {
        ctx.save();
        ctx.font = `800 ${fontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.direction = "ltr";
        ctx.fillStyle = node.highlight ? accentColor : inkColor;
        closeW = ctx.measureText(")").width + fontSize * 0.03;
        ctx.fillText(")", cursorX + openW + baseW + fontSize * 0.03, baselineY);
        ctx.restore();
      }
      const totalBaseW = openW + baseW + closeW;
      const expSize = Math.round(fontSize * 0.56);
      const expW = drawNodes(
        ctx,
        node.exp,
        cursorX + totalBaseW + fontSize * 0.03,
        baselineY - fontSize * 0.42,
        expSize,
        accentColor,
        accentColor,
        crossProgress
      );
      cursorX += totalBaseW + expW + fontSize * 0.06;
    } else if (node.type === "sub") {
      const baseW = drawNodes(
        ctx,
        node.base,
        cursorX,
        baselineY,
        fontSize,
        inkColor,
        accentColor,
        crossProgress,
        semanticCfg
      );
      const subSize = Math.round(fontSize * 0.54);
      const subW = drawNodes(
        ctx,
        node.sub,
        cursorX + baseW + fontSize * 0.02,
        baselineY + fontSize * 0.34,
        subSize,
        inkColor,
        accentColor,
        crossProgress,
        semanticCfg
      );
      cursorX += baseW + subW + fontSize * 0.05;
    } else if (node.type === "frac") {
      const subSize = Math.round(fontSize * 0.72);
      const numM = measureNodes(ctx, node.num, subSize);
      const denM = measureNodes(ctx, node.den, subSize);
      const barW = Math.max(numM.width, denM.width) + fontSize * 0.36;
      const centerX = cursorX + fontSize * 0.07 + barW / 2;

      drawNodes(
        ctx,
        node.num,
        centerX - numM.width / 2,
        baselineY - fontSize * 0.56,
        subSize,
        inkColor,
        accentColor,
        crossProgress,
        semanticCfg
      );

      ctx.save();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.065));
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(centerX - barW / 2, baselineY);
      ctx.lineTo(centerX + barW / 2, baselineY);
      ctx.stroke();
      ctx.restore();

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
      const rootSize = Math.round(fontSize * 0.44);
      const rootM = node.root ? measureNodes(ctx, node.root, rootSize) : null;
      const rootOffset = rootM ? Math.max(fontSize * 0.12, rootM.width * 0.45) : 0;
      const hookW = fontSize * 0.58 + rootOffset;
      const padR = fontSize * 0.14;
      const topY = baselineY - innerM.ascent - fontSize * 0.08;
      const botY = baselineY + innerM.descent * 0.72;

      if (node.root && rootM) {
        drawNodes(
          ctx,
          node.root,
          cursorX + Math.max(0, hookW * 0.44 - rootM.width),
          baselineY - fontSize * 0.24,
          rootSize,
          accentColor,
          accentColor,
          crossProgress
        );
      }

      ctx.save();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.075));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(cursorX + rootOffset + (hookW - rootOffset) * 0.08, baselineY + fontSize * 0.06);
      ctx.lineTo(cursorX + rootOffset + (hookW - rootOffset) * 0.34, baselineY + fontSize * 0.06);
      ctx.lineTo(cursorX + rootOffset + (hookW - rootOffset) * 0.56, botY);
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
        crossProgress,
        semanticCfg
      );

      cursorX += hookW + innerM.width + padR + fontSize * 0.08;
    } else if (node.type === "accent") {
      const innerM = measureNodes(ctx, node.inner, fontSize);
      const startNodeX = cursorX + fontSize * 0.03;
      const w = drawNodes(
        ctx,
        node.inner,
        startNodeX,
        baselineY,
        fontSize,
        inkColor,
        accentColor,
        crossProgress,
        semanticCfg
      );
      const topY = baselineY - innerM.ascent - fontSize * 0.12;
      const endNodeX = startNodeX + w;

      ctx.save();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(2.5, fontSize * 0.06);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      if (node.kind === "hat") {
        const midX = (startNodeX + endNodeX) / 2;
        ctx.moveTo(startNodeX, topY + fontSize * 0.08);
        ctx.lineTo(midX, topY - fontSize * 0.08);
        ctx.lineTo(endNodeX, topY + fontSize * 0.08);
      } else if (node.kind === "vec") {
        ctx.moveTo(startNodeX, topY);
        ctx.lineTo(endNodeX, topY);
        ctx.moveTo(endNodeX - fontSize * 0.12, topY - fontSize * 0.09);
        ctx.lineTo(endNodeX, topY);
        ctx.lineTo(endNodeX - fontSize * 0.12, topY + fontSize * 0.09);
      } else {
        ctx.moveTo(startNodeX, topY);
        ctx.lineTo(endNodeX, topY);
      }
      ctx.stroke();
      ctx.restore();

      cursorX += w + fontSize * 0.06;
    } else if (node.type === "bigop") {
      const opSize = node.symbol === "lim" ? Math.round(fontSize * 0.86) : Math.round(fontSize * 1.24);
      const limSize = Math.round(fontSize * 0.46);
      ctx.font = `800 ${opSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      const symW = ctx.measureText(node.symbol).width;
      const lowM = node.lower ? measureNodes(ctx, node.lower, limSize) : null;
      const upM = node.upper ? measureNodes(ctx, node.upper, limSize) : null;
      const colW = Math.max(symW, lowM?.width || 0, upM?.width || 0) + fontSize * 0.18;
      const centerX = cursorX + colW / 2;

      ctx.save();
      ctx.fillStyle = inkColor;
      ctx.font = `800 ${opSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(node.symbol, centerX, baselineY);
      ctx.restore();

      if (node.upper && upM) {
        drawNodes(
          ctx,
          node.upper,
          centerX - upM.width / 2,
          baselineY - opSize * 0.56 - upM.height * 0.25,
          limSize,
          accentColor,
          accentColor,
          crossProgress
        );
      }
      if (node.lower && lowM) {
        drawNodes(
          ctx,
          node.lower,
          centerX - lowM.width / 2,
          baselineY + opSize * 0.54 + lowM.height * 0.25,
          limSize,
          accentColor,
          accentColor,
          crossProgress
        );
      }

      cursorX += colW;
    } else if (node.type === "matrix") {
      const mat = measureMatrixLayout(ctx, node.rows, fontSize);
      const leftX = cursorX + fontSize * 0.07;
      const rightX = leftX + mat.bracketW * 2 + mat.innerW;
      const topY = baselineY - mat.totalH / 2;
      const botY = baselineY + mat.totalH / 2;

      // Draw enclosing brackets/parentheses/bars
      ctx.save();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = Math.max(3, fontSize * 0.065);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (node.delim === "vmatrix") {
        ctx.beginPath();
        ctx.moveTo(leftX + mat.bracketW * 0.5, topY);
        ctx.lineTo(leftX + mat.bracketW * 0.5, botY);
        ctx.moveTo(rightX - mat.bracketW * 0.5, topY);
        ctx.lineTo(rightX - mat.bracketW * 0.5, botY);
        ctx.stroke();
      } else if (node.delim === "bmatrix") {
        const cap = mat.bracketW * 0.72;
        ctx.beginPath();
        ctx.moveTo(leftX + cap, topY);
        ctx.lineTo(leftX + 2, topY);
        ctx.lineTo(leftX + 2, botY);
        ctx.lineTo(leftX + cap, botY);
        ctx.moveTo(rightX - cap, topY);
        ctx.lineTo(rightX - 2, topY);
        ctx.lineTo(rightX - 2, botY);
        ctx.lineTo(rightX - cap, botY);
        ctx.stroke();
      } else {
        const curve = mat.bracketW * 0.85;
        ctx.beginPath();
        ctx.moveTo(leftX + curve, topY);
        ctx.quadraticCurveTo(leftX - curve * 0.3, baselineY, leftX + curve, botY);
        ctx.moveTo(rightX - curve, topY);
        ctx.quadraticCurveTo(rightX + curve * 0.3, baselineY, rightX - curve, botY);
        ctx.stroke();
      }
      ctx.restore();

      let curRowY = topY + mat.cellSize * 0.1;
      node.rows.forEach((row, rIdx) => {
        const rh = mat.rowHeights[rIdx];
        const cellMidY = curRowY + rh / 2;
        let curColX = leftX + mat.bracketW;
        row.forEach((cellNodes, cIdx) => {
          const cw = mat.colWidths[cIdx];
          const cm = mat.cellMetrics[rIdx][cIdx];
          drawNodes(
            ctx,
            cellNodes,
            curColX + (cw - cm.width) / 2,
            cellMidY,
            mat.cellSize,
            inkColor,
            accentColor,
            crossProgress,
            semanticCfg
          );
          curColX += cw + mat.colGap;
        });
        curRowY += rh + mat.rowGap;
      });

      cursorX += mat.totalW;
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

let cachedMeasureCtx: CanvasRenderingContext2D | null = null;
function getOffscreenMeasureCtx(): CanvasRenderingContext2D | null {
  if (cachedMeasureCtx) return cachedMeasureCtx;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  cachedMeasureCtx = c.getContext("2d");
  return cachedMeasureCtx;
}

export function hasRichMathTokens(raw: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed || isPureArabicText(trimmed)) return false;
  if (
    /\\(?:frac|sqrt|cancel|vec|overline|hat|int|sum|prod|lim|to|rightarrow|leftarrow|Rightarrow|leftrightarrow|Leftrightarrow|implies|iff|infty|Delta|alpha|beta|gamma|sigma|mu|lambda|phi|omega|Omega|arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log|exp|begin|cdot|times|div|pi|theta|approx|neq|ne|le|leq|ge|geq|pm|dots|cdots|ldots|mathbb|subset|subseteq|cup|cap|angle|triangle|perp|parallel|in|notin)\b/.test(
      trimmed
    )
  ) {
    return true;
  }
  if (/[√^_∫Σ→←∞Δθπαβ]|->/.test(trimmed)) return true;
  if (/(?:^|[^0-9A-Za-z])[\da-zA-Z\u0600-\u06FF()]+\s*\/\s*[\da-zA-Z\u0600-\u06FF()]+/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Computes exact pixel X center of `token` within `rawExpr` when centered at `centerX`.
 * Returns null if token cannot be matched in rendered math nodes.
 */
export function measureRichMathTokenX(
  rawExpr: string,
  token: string | undefined,
  fontSizeBase: number,
  centerX = 540,
  maxWidth = 830,
  notationMode: NotationMode = "latin",
  ctxOverride?: CanvasRenderingContext2D | null
): number | null {
  if (!rawExpr || !token?.trim()) return null;
  const ctx = ctxOverride ?? getOffscreenMeasureCtx();
  if (!ctx) return null;

  const expr = localizeMathString(rawExpr, notationMode);
  const tok = localizeMathString(token.trim(), notationMode);
  const cleanTok = tok.replace(/^\^/, "").replace(/[{}()]/g, "");
  const expNorm = normalizeLatexForCanvas(token.replace(/^\^/, ""));

  const findHighlightCenter = (list: MathNode[], sx: number, sz: number): number | null => {
    let cx = sx;
    for (const n of list) {
      const m = measureNodes(ctx, [n], sz);
      if (n.type === "text") {
        if (n.highlight) return cx + m.width / 2;
      } else if (n.type === "sup") {
        const baseM = measureNodes(ctx, n.base, sz);
        let openW = 0;
        let closeW = 0;
        if (n.wrapParens) {
          ctx.font = `800 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
          openW = ctx.measureText("(").width + sz * 0.03;
          closeW = ctx.measureText(")").width + sz * 0.03;
        }
        const wrappedBaseW = openW + baseM.width + closeW;
        if (tok.startsWith("^") && (cleanTok || expNorm)) {
          return cx + wrappedBaseW + (m.width - wrappedBaseW) / 2;
        }
        const inBase = findHighlightCenter(n.base, cx + openW, sz);
        if (inBase !== null) return inBase;
        const inExp = findHighlightCenter(n.exp, cx + wrappedBaseW + sz * 0.03, Math.round(sz * 0.56));
        if (inExp !== null) return inExp;
      } else if (n.type === "sub") {
        const baseM = measureNodes(ctx, n.base, sz);
        const inBase = findHighlightCenter(n.base, cx, sz);
        if (inBase !== null) return inBase;
        const inSub = findHighlightCenter(n.sub, cx + baseM.width + sz * 0.02, Math.round(sz * 0.54));
        if (inSub !== null) return inSub;
      } else if (n.type === "frac") {
        const subSz = Math.round(sz * 0.72);
        const numM = measureNodes(ctx, n.num, subSz);
        const denM = measureNodes(ctx, n.den, subSz);
        const barW = Math.max(numM.width, denM.width) + sz * 0.36;
        const fracCenter = cx + sz * 0.07 + barW / 2;
        const inNum = findHighlightCenter(n.num, fracCenter - numM.width / 2, subSz);
        if (inNum !== null) return inNum;
        const inDen = findHighlightCenter(n.den, fracCenter - denM.width / 2, subSz);
        if (inDen !== null) return inDen;
      } else if (n.type === "sqrt") {
        const rootSize = Math.round(sz * 0.44);
        const rootM = n.root ? measureNodes(ctx, n.root, rootSize) : null;
        const rootOffset = rootM ? Math.max(sz * 0.12, rootM.width * 0.45) : 0;
        const hookW = sz * 0.58 + rootOffset;
        if (n.root && rootM) {
          const inRoot = findHighlightCenter(
            n.root,
            cx + Math.max(0, hookW * 0.44 - rootM.width),
            rootSize
          );
          if (inRoot !== null) return inRoot;
        }
        const inSqrt = findHighlightCenter(n.inner, cx + hookW + sz * 0.04, sz);
        if (inSqrt !== null) return inSqrt;
      } else if (n.type === "accent") {
        const inAccent = findHighlightCenter(n.inner, cx + sz * 0.03, sz);
        if (inAccent !== null) return inAccent;
      } else if (n.type === "bigop") {
        const opSize = n.symbol === "lim" ? Math.round(sz * 0.86) : Math.round(sz * 1.24);
        const limSize = Math.round(sz * 0.46);
        ctx.font = `800 ${opSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
        const symW = ctx.measureText(n.symbol).width;
        const lowM = n.lower ? measureNodes(ctx, n.lower, limSize) : null;
        const upM = n.upper ? measureNodes(ctx, n.upper, limSize) : null;
        const colW = Math.max(symW, lowM?.width || 0, upM?.width || 0) + sz * 0.18;
        const midX = cx + colW / 2;
        if (n.upper && upM) {
          const inUp = findHighlightCenter(n.upper, midX - upM.width / 2, limSize);
          if (inUp !== null) return inUp;
        }
        if (n.lower && lowM) {
          const inLow = findHighlightCenter(n.lower, midX - lowM.width / 2, limSize);
          if (inLow !== null) return inLow;
        }
      } else if (n.type === "matrix") {
        const mat = measureMatrixLayout(ctx, n.rows, sz);
        const leftX = cx + sz * 0.07;
        for (let rIdx = 0; rIdx < n.rows.length; rIdx++) {
          let curColX = leftX + mat.bracketW;
          for (let cIdx = 0; cIdx < n.rows[rIdx].length; cIdx++) {
            const cw = mat.colWidths[cIdx];
            const cm = mat.cellMetrics[rIdx][cIdx];
            const inCell = findHighlightCenter(
              n.rows[rIdx][cIdx],
              curColX + (cw - cm.width) / 2,
              mat.cellSize
            );
            if (inCell !== null) return inCell;
            curColX += cw + mat.colGap;
          }
        }
      }
      cx += m.width;
    }
    return null;
  };

  const segments = splitMixedArabicAndMath(expr, notationMode);

  // Unified math formula path
  if (segments.length <= 1 && (!segments[0] || segments[0].type === "math")) {
    const nodes = parseMathNodes(expr, tok, undefined);
    let fontSize = fontSizeBase;
    let metrics = measureNodes(ctx, nodes, fontSize);
    while (metrics.width > maxWidth && fontSize > 24) {
      fontSize -= 4;
      metrics = measureNodes(ctx, nodes, fontSize);
    }

    const startX = centerX - metrics.width / 2;
    const exact = findHighlightCenter(nodes, startX, fontSize);
    if (exact !== null) return exact;
    return null;
  }

  // Mixed Arabic + math RTL layout path
  let fontSize = Math.round(fontSizeBase * 0.88);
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
      const nodes = parseMathNodes(seg.value, tok, undefined);
      const m = measureNodes(ctx, nodes, sz);
      total += m.width;
      return { seg, w: m.width, nodes };
    });
    total += gap * Math.max(0, segments.length - 1);
    return { total, gap, measured };
  };

  let layout = measureMixed(fontSize);
  while (layout.total > maxWidth && fontSize > 24) {
    fontSize -= 4;
    layout = measureMixed(fontSize);
  }

  let rightCursor = centerX + layout.total / 2;
  for (const item of layout.measured) {
    if (item.seg.type === "math") {
      const exact = findHighlightCenter(item.nodes, rightCursor - item.w, fontSize);
      if (exact !== null) return exact;
    }
    rightCursor -= item.w + layout.gap;
  }

  return null;
}

export function measureRichMathBox(
  ctx: CanvasRenderingContext2D,
  rawExpr: string,
  opts: {
    baseSize: number;
    maxWidth?: number;
    maxHeight?: number;
    notationMode?: NotationMode;
  }
): { width: number; height: number; isRtl: boolean } {
  if (!rawExpr) return { width: 0, height: opts.baseSize, isRtl: false };
  const mode = opts.notationMode || "latin";
  const expr = localizeMathString(rawExpr, mode);
  const maxW = opts.maxWidth ?? 900;
  const maxH = opts.maxHeight ?? 9999;

  if (isPureArabicText(expr)) {
    let sz = opts.baseSize;
    ctx.save();
    ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    let w = ctx.measureText(expr).width;
    while ((w > maxW || sz * 1.3 > maxH) && sz > 26) {
      sz -= 4;
      ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
      w = ctx.measureText(expr).width;
    }
    ctx.restore();
    return { width: w, height: sz * 1.35, isRtl: true };
  }

  const segments = splitMixedArabicAndMath(expr, mode);
  if (segments.length > 1 || (segments.length === 1 && segments[0].type === "arabic")) {
    let fontSize = Math.round(opts.baseSize * 0.88);
    const measureMixed = (sz: number) => {
      const gap = Math.max(10, sz * 0.25);
      let total = 0;
      let maxSegH = sz * 1.25;
      for (const seg of segments) {
        if (seg.type === "arabic") {
          ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
          total += ctx.measureText(seg.value).width;
        } else {
          const m = measureNodes(ctx, parseMathNodes(seg.value), sz);
          total += m.width;
          maxSegH = Math.max(maxSegH, m.height);
        }
      }
      total += gap * Math.max(0, segments.length - 1);
      return { total, maxSegH };
    };
    ctx.save();
    let layout = measureMixed(fontSize);
    while ((layout.total > maxW || layout.maxSegH > maxH) && fontSize > 24) {
      fontSize -= 4;
      layout = measureMixed(fontSize);
    }
    ctx.restore();
    return {
      width: layout.total,
      height: layout.maxSegH,
      isRtl: segments.some((s) => s.type === "arabic"),
    };
  }

  ctx.save();
  const nodes = parseMathNodes(expr);
  let fontSize = opts.baseSize;
  let metrics = measureNodes(ctx, nodes, fontSize);
  while ((metrics.width > maxW || metrics.height > maxH) && fontSize > 24) {
    fontSize -= 4;
    metrics = measureNodes(ctx, nodes, fontSize);
  }
  ctx.restore();
  return { width: metrics.width, height: metrics.height, isRtl: false };
}

let activeCanvasSemanticState: { enabled: boolean; isDarkStage: boolean } = {
  enabled: false,
  isDarkStage: true,
};

export function setActiveCanvasSemanticMath(enabled: boolean, isDarkStage: boolean) {
  activeCanvasSemanticState = { enabled, isDarkStage };
}

export interface RichMathOptions {
  cx: number;
  cy: number;
  baseSize: number;
  maxWidth?: number;
  maxHeight?: number;
  inkColor: string;
  accentColor: string;
  accentPart?: string;
  crossOutPart?: string;
  crossProgress?: number;
  alpha?: number;
  notationMode?: NotationMode;
  semanticColors?: boolean;
  isDarkStage?: boolean;
}

export function drawRichMath(
  ctx: CanvasRenderingContext2D,
  rawExpr: string,
  opts: RichMathOptions
) {
  if (!rawExpr) return;
  const mode = opts.notationMode || "latin";
  const semEnabled = opts.semanticColors ?? activeCanvasSemanticState.enabled;
  const semDark = opts.isDarkStage ?? activeCanvasSemanticState.isDarkStage;
  const semCfg = semEnabled
    ? { enabled: true, isDarkStage: semDark }
    : undefined;
  const expr = localizeMathString(rawExpr, mode);
  const accent = opts.accentPart ? localizeMathString(opts.accentPart, mode) : undefined;
  const crossOut = opts.crossOutPart ? localizeMathString(opts.crossOutPart, mode) : undefined;

  const isPureArabic = isPureArabicText(expr);
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;

  if (isPureArabic) {
    let sz = opts.baseSize;
    const maxW = opts.maxWidth ?? 900;
    const maxH = opts.maxHeight ?? 9999;
    ctx.font = `700 ${sz}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
    while ((ctx.measureText(expr).width > maxW || sz * 1.3 > maxH) && sz > 26) {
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

  // Handle mixed Arabic prose vs unified math formulas consistently with KaTeX renderer
  const segments = splitMixedArabicAndMath(expr, mode);
  if (segments.length > 1 || (segments.length === 1 && segments[0].type === "arabic")) {
    const maxW = opts.maxWidth ?? 900;
    const maxH = opts.maxHeight ?? 9999;
    let fontSize = Math.round(opts.baseSize * 0.88);
    const measureMixed = (sz: number) => {
      const gap = Math.max(10, sz * 0.25);
      let total = 0;
      let maxSegH = sz * 1.25;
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
        maxSegH = Math.max(maxSegH, m.height);
        return { seg, w: m.width, nodes };
      });
      total += gap * Math.max(0, segments.length - 1);
      return { total, maxSegH, gap, measured };
    };

    let layout = measureMixed(fontSize);
    while ((layout.total > maxW || layout.maxSegH > maxH) && fontSize > 24) {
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
          opts.crossProgress ?? 1,
          semCfg
        );
      }
      rightCursor -= item.w + layout.gap;
    }

    ctx.restore();
    return;
  }

  ctx.direction = "ltr";
  const nodes = parseMathNodes(expr, accent, crossOut);
  let fontSize = opts.baseSize;
  const maxW = opts.maxWidth ?? 900;
  const maxH = opts.maxHeight ?? 9999;
  let metrics = measureNodes(ctx, nodes, fontSize);
  while ((metrics.width > maxW || metrics.height > maxH) && fontSize > 24) {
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
    opts.crossProgress ?? 1,
    semCfg
  );

  ctx.restore();
}

export function matchChallengeOptionIndex(options: string[], answer: string): number {
  const cleanList = options.map((o) => (o || "").trim()).filter(Boolean);
  const ansRaw = (answer || "").trim();
  if (cleanList.length === 0 || !ansRaw) return -1;

  const normalizeForCompare = (s: string) =>
    localizeMathString(s, "latin")
      .replace(/[\s${}]+/g, "")
      .replace(/\\(?:times|cdot)/g, "*")
      .replace(/×/g, "*")
      .replace(/−/g, "-")
      .replace(/÷|\\div/g, "/")
      .replace(/^[A-Da-dأبجدهـ][).:\-]/, "")
      .toLowerCase();

  const ansNorm = normalizeForCompare(ansRaw);
  const exactIdx = cleanList.findIndex((o) => normalizeForCompare(o) === ansNorm);
  if (exactIdx >= 0) return exactIdx;

  // Match if answer is formatted like "x = 5" and option is "5" (or vice versa)
  const ansTail = ansNorm.includes("=") ? ansNorm.split("=").pop() || ansNorm : ansNorm;
  const tailIdx = cleanList.findIndex((o) => {
    const on = normalizeForCompare(o);
    const oTail = on.includes("=") ? on.split("=").pop() || on : on;
    return on === ansTail || oTail === ansTail;
  });
  if (tailIdx >= 0) return tailIdx;

  // Match if teacher typed option letter (e.g. "أ", "ب", "ج", "د", "A", "B", "C", "D")
  const letterMap: Record<string, number> = {
    a: 0,
    "أ": 0,
    "ا": 0,
    b: 1,
    "ب": 1,
    c: 2,
    "ج": 2,
    d: 3,
    "د": 3,
  };
  const letterKey = ansRaw.replace(/[).:\s]+/g, "").toLowerCase();
  if (letterKey in letterMap && letterMap[letterKey] < cleanList.length) {
    return letterMap[letterKey];
  }

  return -1;
}

