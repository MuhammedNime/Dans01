import katex from "katex";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { exprToLatex, isPureArabicText, splitMixedArabicAndMath } from "../engine/katexLatex";
import type { NotationMode } from "../types";

export const SemanticMathContext = createContext<{ semanticColors: boolean; isDarkStage: boolean }>({
  semanticColors: false,
  isDarkStage: true,
});

interface KatexMathProps {
  expr: string;
  notationMode?: NotationMode;
  accentPart?: string;
  crossOutPart?: string;
  accentColor?: string;
  crossActive?: boolean;
  semanticColors?: boolean;
  isDarkStage?: boolean;
  displayMode?: boolean;
  fontSizePx?: number;
  maxWidthPx?: number;
  maxHeightPx?: number;
  noWrap?: boolean;
  color?: string;
  className?: string;
}

function KatexSpan({
  expr,
  notationMode = "latin",
  accentPart,
  crossOutPart,
  accentColor = "#E63928",
  crossActive = true,
  semanticColors,
  isDarkStage,
  displayMode = true,
}: Omit<KatexMathProps, "fontSizePx" | "maxWidthPx" | "color" | "className">) {
  const ctxSem = useContext(SemanticMathContext);
  const useSemantic = semanticColors ?? ctxSem.semanticColors;
  const darkStage = isDarkStage ?? ctxSem.isDarkStage;

  const html = useMemo(() => {
    const latex = exprToLatex(expr, {
      notationMode,
      accentPart,
      crossOutPart,
      accentColor,
      crossActive,
      semanticColors: useSemantic,
      isDarkStage: darkStage,
    });
    try {
      return katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        strict: false,
        output: "html",
      });
    } catch {
      return "";
    }
  }, [expr, notationMode, accentPart, crossOutPart, accentColor, crossActive, useSemantic, darkStage, displayMode]);

  if (!html) {
    return (
      <span dir="ltr" className="font-mono font-bold whitespace-nowrap">
        {expr}
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className="katex-stage inline-block align-middle whitespace-nowrap"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function KatexMath({
  expr,
  notationMode = "latin",
  accentPart,
  crossOutPart,
  accentColor = "#E63928",
  crossActive = true,
  displayMode = true,
  fontSizePx = 48,
  maxWidthPx,
  maxHeightPx,
  noWrap = false,
  color,
  className = "",
}: KatexMathProps) {
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const [fitScale, setFitScale] = useState(1);

  const trimmed = (expr || "").trim();

  useLayoutEffect(() => {
    if ((!maxWidthPx && !maxHeightPx) || !innerRef.current) {
      setFitScale(1);
      return;
    }
    const naturalW = innerRef.current.scrollWidth;
    const naturalH = innerRef.current.scrollHeight;
    const scaleW = maxWidthPx && naturalW > maxWidthPx && naturalW > 0 ? maxWidthPx / naturalW : 1;
    const scaleH = maxHeightPx && naturalH > maxHeightPx && naturalH > 0 ? maxHeightPx / naturalH : 1;
    const nextScale = Math.min(scaleW, scaleH);
    if (nextScale < 1) {
      setFitScale(Math.max(0.32, nextScale));
    } else {
      setFitScale(1);
    }
  }, [trimmed, notationMode, accentPart, crossOutPart, crossActive, fontSizePx, maxWidthPx, maxHeightPx, displayMode]);

  if (!trimmed) return null;

  if (isPureArabicText(trimmed)) {
    return (
      <span
        ref={innerRef}
        dir="rtl"
        style={{
          fontSize: `${fontSizePx}px`,
          color,
          fontFamily: "var(--font-display)",
          transform: fitScale < 1 ? `scale(${fitScale})` : undefined,
          transformOrigin: "center center",
        }}
        className={`font-bold leading-snug text-center inline-block ${className}`}
      >
        {trimmed}
      </span>
    );
  }

  const segments = splitMixedArabicAndMath(trimmed, notationMode);
  if (segments.length === 1 && segments[0].type === "math") {
    return (
      <span
        ref={innerRef}
        style={{
          fontSize: `${Math.round(fontSizePx * 0.86)}px`,
          color,
          transform: fitScale < 1 ? `scale(${fitScale})` : undefined,
          transformOrigin: "center center",
        }}
        className={`inline-flex items-center justify-center ${className}`}
      >
        <KatexSpan
          expr={segments[0].value}
          notationMode={notationMode}
          accentPart={accentPart}
          crossOutPart={crossOutPart}
          accentColor={accentColor}
          crossActive={crossActive}
          displayMode={displayMode}
        />
      </span>
    );
  }

  return (
    <span
      ref={innerRef}
      dir="rtl"
      style={{
        fontSize: `${Math.round(fontSizePx * 0.84)}px`,
        color,
        fontFamily: "var(--font-display)",
        transform: fitScale < 1 ? `scale(${fitScale})` : undefined,
        transformOrigin: "center center",
      }}
      className={`inline-flex ${noWrap ? "flex-nowrap whitespace-nowrap" : "flex-wrap"} items-center justify-center gap-x-2.5 gap-y-1 font-bold ${className}`}
    >
      {segments.map((seg, idx) =>
        seg.type === "arabic" ? (
          <span key={idx} dir="rtl">
            {seg.value}
          </span>
        ) : (
          <KatexSpan
            key={idx}
            expr={seg.value}
            notationMode={notationMode}
            accentPart={accentPart}
            crossOutPart={crossOutPart}
            accentColor={accentColor}
            crossActive={crossActive}
            displayMode={false}
          />
        )
      )}
    </span>
  );
}
