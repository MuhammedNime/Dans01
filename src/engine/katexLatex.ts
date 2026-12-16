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

function normalizeUnicodeSuperscripts(expr: string): string {
  return expr.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => {
    const digits = m
      .split("")
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
      .join("");
    return digits.length > 1 ? `^(${digits})` : `^${digits}`;
  });
}

function localizeProtected(expr: string, mode: NotationMode): string {
  const normalized = normalizeUnicodeSuperscripts(expr);
  if (mode === "latin") return normalized;

  // Protect existing LaTeX commands & environments (\frac, \begin{pmatrix}, etc.) before replacing letters
  const placeholders: string[] = [];
  const shielded = normalized.replace(/\\(?:begin|end)\{[^}]+\}|\\[a-zA-Z]+/g, (cmd) => {
    const idx = placeholders.length;
    placeholders.push(cmd);
    return `@@CMD${idx}@@`;
  });

  let localized = shielded.replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
  localized = localized.replace(
    /\b([xXyYzZabcn])\b|(?<=[0-9٠-٩)])([xXyYzZabcn])|([xXyYzZabcn])(?=[\^_²³0-9٠-٩+\-*/=()])/g,
    (m) => VAR_MAP[m] ?? m
  );

  return localized.replace(/@@CMD(\d+)@@/g, (_, idxStr) => placeholders[Number(idxStr)] || "");
}

type AstNode =
  | { type: "text"; value: string }
  | { type: "frac"; num: AstNode[]; den: AstNode[] }
  | { type: "sqrt"; inner: AstNode[]; root?: AstNode[] }
  | { type: "sup"; base: AstNode[]; exp: AstNode[]; wrapParens: boolean }
  | { type: "sub"; base: AstNode[]; sub: AstNode[] };

function readBalanced(str: string, start: number): { content: string; end: number } {
  const open = str[start];
  if (open !== "(" && open !== "{") return { content: "", end: start };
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

function readForwardAtom(
  str: string,
  start: number
): { content: string; end: number; wasGrouped: boolean } {
  if (start >= str.length) return { content: "", end: start, wasGrouped: false };
  if (str[start] === "(" || str[start] === "{") {
    const grp = readBalanced(str, start);
    return { content: grp.content, end: grp.end, wasGrouped: true };
  }
  const m = str.slice(start).match(/^([+-]?(?:\\[A-Za-z]+|[A-Za-z0-9\u0600-\u06FF.]+)|\?+)/);
  if (m) {
    return { content: m[1], end: start + m[1].length, wasGrouped: false };
  }
  return { content: str[start], end: start + 1, wasGrouped: false };
}

function popBackwardAtom(
  nodes: AstNode[],
  keepGroupParens: boolean
): { atom: AstNode[]; rest: AstNode[]; hadParens: boolean } {
  if (nodes.length === 0) return { atom: [], rest: [], hadParens: false };
  const last = nodes[nodes.length - 1];
  if (last.type !== "text") {
    return {
      atom: [last],
      rest: nodes.slice(0, -1),
      hadParens: keepGroupParens && last.type === "frac",
    };
  }

  const trimmedEnd = last.value.replace(/\s+$/, "");
  // Check trailing balanced (...) or \left(...\right) across one or more AST nodes
  if (trimmedEnd.endsWith(")")) {
    let depth = 0;
    for (let nodeIdx = nodes.length - 1; nodeIdx >= 0; nodeIdx--) {
      const n = nodes[nodeIdx];
      if (n.type !== "text") continue;
      const str = nodeIdx === nodes.length - 1 ? trimmedEnd : n.value;
      for (let k = str.length - 1; k >= 0; k--) {
        if (str[k] === ")") depth++;
        else if (str[k] === "(") {
          depth--;
          if (depth === 0) {
            const hasLeftCmd = k >= 5 && str.slice(k - 5, k) === "\\left";
            const hasRightCmd =
              nodeIdx === nodes.length - 1
                ? trimmedEnd.endsWith("\\right)")
                : trimmedEnd.endsWith("\\right)");
            const prefix = str.slice(0, hasLeftCmd ? k - 5 : k);
            const rest: AstNode[] = [
              ...nodes.slice(0, nodeIdx),
              ...(prefix ? [{ type: "text" as const, value: prefix }] : []),
            ];

            if (nodeIdx === nodes.length - 1) {
              const inner = str.slice(k + 1, hasRightCmd ? -7 : -1);
              return {
                atom: parseAst(inner),
                rest,
                hadParens: keepGroupParens,
              };
            }

            const atom: AstNode[] = [];
            const firstAfterOpen = str.slice(k + 1);
            if (firstAfterOpen) {
              atom.push(...parseAst(firstAfterOpen));
            }
            for (let mid = nodeIdx + 1; mid < nodes.length - 1; mid++) {
              atom.push(nodes[mid]);
            }
            const lastBeforeClose = trimmedEnd.slice(0, hasRightCmd ? -7 : -1);
            if (lastBeforeClose) {
              atom.push(...parseAst(lastBeforeClose));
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
  const m = val.match(/^(.*?)(\\[A-Za-z]+|[A-Za-z0-9\u0600-\u06FF.]+'+|[A-Za-z0-9\u0600-\u06FF.]+)\s*$/);
  if (m && m[2]) {
    const prefix = m[1];
    const token = m[2];
    const rest = prefix ? [...nodes.slice(0, -1), { type: "text" as const, value: prefix }] : nodes.slice(0, -1);
    return {
      atom: [{ type: "text", value: token }],
      rest,
      hadParens: false,
    };
  }

  return { atom: [last], rest: nodes.slice(0, -1), hadParens: false };
}

function parseAst(raw: string): AstNode[] {
  const nodes: AstNode[] = [];
  let i = 0;

  while (i < raw.length) {
    if (raw.startsWith("\\frac", i)) {
      let c = i + 5;
      while (raw[c] === " ") c++;
      const numGrp = readBalanced(raw, c);
      c = numGrp.end;
      while (raw[c] === " ") c++;
      const denGrp = readBalanced(raw, c);
      if (numGrp.end > i + 5 && denGrp.end > numGrp.end) {
        nodes.push({
          type: "frac",
          num: parseAst(numGrp.content),
          den: parseAst(denGrp.content),
        });
        i = denGrp.end;
        continue;
      }
    }

    if (raw.startsWith("\\sqrt", i)) {
      let c = i + 5;
      while (raw[c] === " ") c++;
      let rootNodes: AstNode[] | undefined;
      if (raw[c] === "[") {
        const closeBr = raw.indexOf("]", c + 1);
        if (closeBr > c) {
          rootNodes = parseAst(raw.slice(c + 1, closeBr));
          c = closeBr + 1;
          while (raw[c] === " ") c++;
        }
      }
      const innerGrp = readBalanced(raw, c);
      if (innerGrp.end > c) {
        nodes.push({ type: "sqrt", inner: parseAst(innerGrp.content), root: rootNodes });
        i = innerGrp.end;
        continue;
      }
    }

    if (raw[i] === "√") {
      const next = readForwardAtom(raw, i + 1);
      nodes.push({
        type: "sqrt",
        inner: parseAst(next.content || "?"),
      });
      i = next.end;
      continue;
    }

    if (raw[i] === "^" && nodes.length > 0) {
      const { atom, rest, hadParens } = popBackwardAtom(nodes, true);
      const next = readForwardAtom(raw, i + 1);
      nodes.length = 0;
      nodes.push(...rest);
      const isCompoundFrac = atom.length === 1 && atom[0].type === "frac";
      nodes.push({
        type: "sup",
        base: atom.length > 0 ? atom : [{ type: "text", value: "" }],
        exp: parseAst(next.content),
        wrapParens: hadParens || isCompoundFrac,
      });
      i = next.end;
      continue;
    }

    if (raw[i] === "_" && nodes.length > 0 && raw[i - 1] !== " " && raw[i + 1] !== " ") {
      const { atom, rest } = popBackwardAtom(nodes, false);
      const next = readForwardAtom(raw, i + 1);
      nodes.length = 0;
      nodes.push(...rest);
      nodes.push({
        type: "sub",
        base: atom.length > 0 ? atom : [{ type: "text", value: "" }],
        sub: parseAst(next.content),
      });
      i = next.end;
      continue;
    }

    if (raw[i] === "/" && nodes.length > 0) {
      const prevChar = raw[i - 1];
      const nextChar = raw[i + 1];
      const isSpacedLabel = prevChar === " " && nextChar === " " && /\d{2}\s\/\s\d{2}/.test(raw);
      if (!isSpacedLabel) {
        const { atom, rest } = popBackwardAtom(nodes, false);
        let c = i + 1;
        while (raw[c] === " ") c++;
        const next = readForwardAtom(raw, c);
        if (atom.length > 0 && next.content) {
          nodes.length = 0;
          nodes.push(...rest);
          nodes.push({
            type: "frac",
            num: atom,
            den: parseAst(next.content),
          });
          i = next.end;
          continue;
        }
      }
    }

    // Preserve LaTeX environments (\begin{cases}...\end{cases}, etc.) intact without splitting internal symbols
    if (raw.startsWith("\\begin{", i)) {
      const envGrp = readBalanced(raw, i + 6);
      const envName = envGrp.content.trim();
      const endTag = `\\end{${envName}}`;
      const endIdx = envName ? raw.indexOf(endTag, envGrp.end) : -1;
      if (endIdx !== -1) {
        const fullEnd = endIdx + endTag.length;
        nodes.push({ type: "text", value: raw.slice(i, fullEnd) });
        i = fullEnd;
        continue;
      }
    }

    // Preserve braced text-like commands (\text{...}, \mathrm{...}, etc.) so '/' or '_' inside text stay literal
    const textCmdMatch = raw
      .slice(i)
      .match(/^\\(text|textbf|textit|textrm|mathrm|mathbf|operatorname|mathbb)(?=\s*\{)/);
    if (textCmdMatch) {
      let c = i + textCmdMatch[0].length;
      while (raw[c] === " ") c++;
      const grp = readBalanced(raw, c);
      if (grp.end > c) {
        nodes.push({ type: "text", value: raw.slice(i, grp.end) });
        i = grp.end;
        continue;
      }
    }

    let j = i + 1;
    while (
      j < raw.length &&
      raw[j] !== "^" &&
      raw[j] !== "_" &&
      raw[j] !== "/" &&
      raw[j] !== "√" &&
      !raw.startsWith("\\frac", j) &&
      !raw.startsWith("\\sqrt", j) &&
      !raw.startsWith("\\begin{", j) &&
      !/^\\(text|textbf|textit|textrm|mathrm|mathbf|operatorname|mathbb)(?=\s*\{)/.test(raw.slice(j))
    ) {
      j++;
    }
    nodes.push({ type: "text", value: raw.slice(i, j) });
    i = j;
  }

  return nodes;
}

function escapePlainTextChunk(text: string): string {
  // Clean MathLive placeholders before escaping
  const cleaned = text.replace(/\\placeholder(?:\[[^\]]*\])?\{([^}]*)\}/g, (_, inner) =>
    inner && inner.trim() ? inner : "\\square"
  );

  // Preserve explicit LaTeX commands & environments while formatting operators and Arabic runs
  const cmdPlaceholders: string[] = [];
  let s = cleaned.replace(
    /\\(?:begin|end)\{[^}]+\}|\\\\|\\(?:left|right)[(\[{|.\])}]|\\[a-zA-Z]+(?:\{[^}]*\})?/g,
    (cmd) => {
      const idx = cmdPlaceholders.length;
      cmdPlaceholders.push(cmd);
      return `@@LCMD${idx}@@`;
    }
  );

  s = s
    .replace(/·/g, " \\cdot ")
    .replace(/×/g, " \\times ")
    .replace(/÷/g, " \\div ")
    .replace(/≈/g, " \\approx ")
    .replace(/≠/g, " \\neq ")
    .replace(/≤/g, " \\le ")
    .replace(/≥/g, " \\ge ")
    .replace(/±/g, " \\pm ")
    .replace(/->/g, " \\to ")
    .replace(/→/g, " \\rightarrow ")
    .replace(/←/g, " \\leftarrow ")
    .replace(/⇒/g, " \\Rightarrow ")
    .replace(/∞/g, " \\infty ")
    .replace(/Δ/g, " \\Delta ")
    .replace(/θ/g, " \\theta ")
    .replace(/α/g, " \\alpha ")
    .replace(/β/g, " \\beta ")
    .replace(/γ/g, " \\gamma ")
    .replace(/∫/g, " \\int ")
    .replace(/Σ/g, " \\sum ")
    .replace(/∈/g, " \\in ")
    .replace(/π/g, " \\pi ")
    .replace(/°|\\degree\b/g, "^{\\circ}")
    .replace(/✓/g, " \\checkmark ")
    .replace(/…/g, " \\dots ")
    .replace(/(?<!\\)\b(arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|sin|cos|tan|sec|csc|cot|exp|lim)\b/g, "\\$1 ")
    .replace(/(?<!\\)%/g, "\\%")
    .replace(/\|/g, " \\;\\big|\\; ")
    .replace(/(?<=^|\s)_(?=\s|$)/g, "\\underline{\\phantom{0}}");

  // Wrap Arabic glyphs/digits/words inside \text{...} so KaTeX renders them cleanly
  s = s.replace(/[\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)*/g, (ar) => `\\text{${ar}}`);

  return s.replace(/@@LCMD(\d+)@@/g, (_, idxStr) => cmdPlaceholders[Number(idxStr)] || "");
}

function astToLatex(nodes: AstNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") {
        return escapePlainTextChunk(node.value);
      }
      if (node.type === "frac") {
        return `\\frac{${astToLatex(node.num)}}{${astToLatex(node.den)}}`;
      }
      if (node.type === "sqrt") {
        const rootPart = node.root ? `[${astToLatex(node.root)}]` : "";
        return `\\sqrt${rootPart}{${astToLatex(node.inner)}}`;
      }
      if (node.type === "sub") {
        return `${astToLatex(node.base)}_{${astToLatex(node.sub)}}`;
      }
      const baseLatex = astToLatex(node.base);
      const expLatex = astToLatex(node.exp);
      if (node.wrapParens) {
        return `\\left(${baseLatex}\\right)^{${expLatex}}`;
      }
      return `${baseLatex}^{${expLatex}}`;
    })
    .join("");
}

function isInsideLatexCommandOrColor(str: string, idx: number): boolean {
  // Scan backward to check if idx sits inside \command or #HEX
  let k = idx - 1;
  while (k >= 0 && /[a-zA-Z]/.test(str[k])) {
    k--;
  }
  if (k >= 0 && str[k] === "\\") return true;

  let h = idx - 1;
  while (h >= 0 && /[0-9a-fA-F]/.test(str[h])) {
    h--;
  }
  if (h >= 0 && str[h] === "#") return true;

  return false;
}

function replaceSafeSubstring(haystack: string, needle: string, wrapFn: (s: string) => string): string {
  if (!needle) return haystack;
  let searchFrom = 0;

  while (searchFrom < haystack.length) {
    const idx = haystack.indexOf(needle, searchFrom);
    if (idx === -1) return haystack;

    if (isInsideLatexCommandOrColor(haystack, idx)) {
      searchFrom = idx + needle.length;
      continue;
    }

    let depth = 0;
    for (let i = 0; i < idx; i++) {
      if (haystack[i] === "{") depth++;
      else if (haystack[i] === "}") depth--;
    }
    if (depth < 0) {
      searchFrom = idx + 1;
      continue;
    }

    return haystack.slice(0, idx) + wrapFn(needle) + haystack.slice(idx + needle.length);
  }

  return haystack;
}

export interface ExprToLatexOptions {
  notationMode?: NotationMode;
  accentPart?: string;
  crossOutPart?: string;
  accentColor?: string;
  crossActive?: boolean;
  semanticColors?: boolean;
  isDarkStage?: boolean;
}

export function getSemanticVariableColor(token: string, isDarkStage = true): string | null {
  switch (token) {
    case "x":
    case "X":
    case "س":
      return isDarkStage ? "#38BDF8" : "#0284C7";
    case "y":
    case "Y":
    case "ص":
      return isDarkStage ? "#34D399" : "#059669";
    case "z":
    case "Z":
    case "ع":
    case "t":
      return isDarkStage ? "#A78BFA" : "#7C3AED";
    case "θ":
    case "π":
    case "α":
    case "β":
    case "φ":
    case "\\theta":
    case "\\pi":
    case "\\alpha":
    case "\\beta":
    case "\\phi":
      return isDarkStage ? "#FBBF24" : "#D97706";
    default:
      return null;
  }
}

function applySemanticColorsToLatex(latex: string, isDarkStage: boolean): string {
  // Shield commands with braced args (\text{...}, \textcolor{...}{...}) and bare \cmds before tinting variables
  const shielded: string[] = [];
  const protect = (chunk: string) => {
    const idx = shielded.length;
    shielded.push(chunk);
    return `@@SEM${idx}@@`;
  };

  let safe = latex.replace(
    /\\textcolor\{[^}]+\}\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\\(?:text|textbf|textit|mathrm|mathbf|operatorname|mathbb|cancel|boxed|underline)\{[^}]*\}/g,
    (m) => protect(m)
  );

  // Shield LaTeX commands we shouldn't break, EXCEPT semantic greek commands (\theta, \pi, \alpha, \beta, \phi)
  safe = safe.replace(/\\(?:begin|end)\{[^}]+\}|\\[a-zA-Z]+/g, (cmd) => {
    const col = getSemanticVariableColor(cmd, isDarkStage);
    if (col) {
      return protect(`\\textcolor{${col}}{${cmd}}`);
    }
    return protect(cmd);
  });

  // Color standalone Latin math variables (x, y, z, t) and standalone Arabic variables (س, ص, ع)
  safe = safe.replace(
    /(?<![A-Za-z@\\])([xyzXYZt])(?![A-Za-z0-9@])|(?<![\u0600-\u06FF])([سصع])(?![\u0600-\u06FF])/g,
    (match, latinCh, arCh) => {
      const ch = latinCh || arCh || match;
      const col = getSemanticVariableColor(ch, isDarkStage);
      return col ? `\\textcolor{${col}}{${ch}}` : match;
    }
  );

  return safe.replace(/@@SEM(\d+)@@/g, (_, idxStr) => shielded[Number(idxStr)] || "");
}

export function isPureArabicText(raw: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return false;
  if (!/[\u0600-\u06FF]/.test(trimmed)) return false;
  if (!/[0-9٠-٩=+\-×÷√^/\\<>≈≠≤≥±()%]/.test(trimmed)) return true;

  // Numbered Arabic instruction labels like "1. اقسم (÷)" or "اقسم (÷) أولاً" without algebraic equations
  if (!/[=^\\/<>≈≠≤≥]/.test(trimmed) && !/[A-Za-z]/.test(trimmed)) {
    const stripped = trimmed
      .replace(/^\d+[.)\-:]\s*/, "")
      .replace(/\([+\-×÷↓↑→←=?]+\)/g, "")
      .trim();
    if (stripped && !/[0-9٠-٩=+\-×÷√^/\\<>≈≠≤≥±()%]/.test(stripped)) {
      return true;
    }
  }

  return false;
}

export interface MixedSegment {
  type: "arabic" | "math";
  value: string;
}

export function shouldRenderUnifiedMath(raw: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed || isPureArabicText(trimmed)) return false;

  // Explicit LaTeX commands or calculus arrows should always stay inside unified LaTeX/Canvas math parser
  if (
    /\\(?:frac|sqrt|lim|to|rightarrow|leftarrow|Rightarrow|leftrightarrow|Leftrightarrow|implies|iff|infty|Delta|int|sum|prod|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|text|textbf|mathbf|operatorname|mathbb|cancel|boxed|underline|overline|vec|hat|cdot|times|div|dots|cdots|ldots|vdots|ddots|theta|alpha|beta|gamma|sigma|mu|lambda|phi|omega|Omega|pi|approx|equiv|propto|neq|le|ge|pm|mp|left|right|in|notin|cup|cap|subset|subseteq|emptyset|angle|triangle|perp|parallel|cong|sim|forall|exists|therefore|because|lfloor|rfloor|lceil|rceil)\b/.test(
      trimmed
    ) ||
    /(?:->|[∞∫Σ…⋯])/.test(trimmed)
  ) {
    return true;
  }

  // Equations or formulas starting with Latin math, digits, radical, or grouping (e.g. "sin(θ) = المقابل / الوتر")
  if (/^[A-Za-z0-9√(\[]/.test(trimmed) && /[=+\-×÷*/^<>≈≠≤≥']/.test(trimmed)) {
    return true;
  }

  // Compact Arabic/math fraction equation without long prose (e.g. "المقابل / الوتر = ثابت")
  if (/[\u0600-\u06FF0-9]+\s*\/\s*[\u0600-\u06FF0-9]+/.test(trimmed) && /=|≈|≠/.test(trimmed)) {
    const wordsOutsideOps = trimmed.replace(/[=+\-×÷*/^()<>≈≠≤≥]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (wordsOutsideOps.length <= 5) return true;
  }

  return false;
}

/**
 * Splits mixed Arabic prose + math formulas (e.g. "بينما 2^2 + 9 = 13 ≠ 25" or "الأس (x - 4) متطابق")
 * into RTL Arabic spans and KaTeX math spans. Pure formulas & mixed equations return a single "math" segment.
 */
export function splitMixedArabicAndMath(raw: string, mode: NotationMode = "latin"): MixedSegment[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];

  if (isPureArabicText(trimmed)) {
    return [{ type: "arabic", value: trimmed }];
  }

  if (shouldRenderUnifiedMath(trimmed)) {
    return [{ type: "math", value: trimmed }];
  }

  // If there are no multi-character Arabic words (only Arabic math vars/digits in arabic notation mode), treat as unified math
  const arabicWords = trimmed.match(/[\u0600-\u06FF]{2,}/g) || [];
  if (arabicWords.length === 0) {
    return [{ type: "math", value: trimmed }];
  }

  // Keep inline A/B fractions intact as math segments and keep parenthesized pure-Arabic notes like "(المقابل)" together
  const segments: MixedSegment[] = [];
  const tokenRegex =
    /([\u0600-\u06FF0-9]+\s*\/\s*[\u0600-\u06FF0-9]+)|(\([\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,})*\))|([\u0600-\u06FF]{2,}(?:\s+[\u0600-\u06FF]{2,})*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(trimmed)) !== null) {
    if (match.index > lastIndex) {
      const mathPart = trimmed.slice(lastIndex, match.index).trim();
      if (mathPart) segments.push({ type: "math", value: mathPart });
    }
    if (match[1]) {
      segments.push({ type: "math", value: match[1].trim() });
    } else if (match[2]) {
      const arParen = match[2].trim();
      if (arParen) segments.push({ type: "arabic", value: arParen });
    } else if (match[3]) {
      const arPart = match[3].trim();
      if (arPart) segments.push({ type: "arabic", value: arPart });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < trimmed.length) {
    const mathPart = trimmed.slice(lastIndex).trim();
    if (mathPart) segments.push({ type: "math", value: mathPart });
  }

  if (mode === "arabic" && segments.length === 1 && segments[0].type === "math") {
    return segments;
  }
  return segments;
}

export function exprToLatex(rawExpr: string, opts: ExprToLatexOptions = {}): string {
  const mode = opts.notationMode || "latin";
  const accentColor = opts.accentColor || "#E63928";
  const localized = localizeProtected(rawExpr.trim(), mode);
  if (!localized) return "";

  let latex = astToLatex(parseAst(localized));

  const crossRaw = opts.crossOutPart?.trim();
  if (crossRaw && opts.crossActive !== false) {
    const crossLoc = localizeProtected(crossRaw, mode);
    if (crossLoc === localized) {
      return `\\textcolor{${accentColor}}{\\cancel{${latex}}}`;
    }
    const crossLatex = astToLatex(parseAst(crossLoc));
    latex = replaceSafeSubstring(latex, crossLatex, (s) => `\\textcolor{${accentColor}}{\\cancel{${s}}}`);
  }

  const accentRaw = opts.accentPart?.trim();
  if (accentRaw) {
    const accentLoc = localizeProtected(accentRaw, mode);
    if (accentLoc === localized) {
      return `\\textcolor{${accentColor}}{${latex}}`;
    }
    if (accentLoc.startsWith("^") && accentLoc.length > 1) {
      const expInner = astToLatex(parseAst(accentLoc.slice(1)));
      if (expInner) {
        latex = replaceSafeSubstring(
          latex,
          `^{${expInner}}`,
          () => `^{\\textcolor{${accentColor}}{${expInner}}}`
        );
      }
    } else {
      const accentLatex = astToLatex(parseAst(accentLoc));
      if (accentLatex && !latex.includes(`\\cancel{${accentLatex}}`)) {
        latex = replaceSafeSubstring(latex, accentLatex, (s) => `\\textcolor{${accentColor}}{${s}}`);
      }
    }
  }

  if (opts.semanticColors) {
    latex = applySemanticColorsToLatex(latex, opts.isDarkStage !== false);
  }

  return latex;
}
