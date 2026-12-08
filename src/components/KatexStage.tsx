import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { computeAnimatedDiagramFrame } from "../engine/animatedDiagram";
import { getAspectRatioSpec } from "../engine/aspectRatio";
import { computeLogoPlacement } from "../engine/brandLogoLayout";
import { localizeMathString } from "../engine/mathNotation";
import { computeMorphFrame } from "../engine/morphTimeline";
import { getEffectiveSlideDuration } from "../engine/slideTiming";
import { resolveSlidePalette } from "../engine/themePalette";
import type { ChannelBrand, DiagramColorRole, MathSlide, VideoAspectRatio } from "../types";
import { KatexMath } from "./KatexMath";

function easeOutCubic(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeOutBack(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function RadialTicksSvg({
  cx,
  cy,
  innerR,
  outerR,
  count,
  rotationRad,
  color,
  opacity,
}: {
  cx: number;
  cy: number;
  innerR: number;
  outerR: number;
  count: number;
  rotationRad: number;
  color: string;
  opacity: number;
}) {
  return (
    <g opacity={opacity}>
      {Array.from({ length: count }).map((_, i) => {
        const angle = rotationRad + (i / count) * Math.PI * 2;
        const isMajor = i % 2 === 0;
        const r2 = isMajor ? outerR : outerR - 14;
        return (
          <line
            key={i}
            x1={cx + Math.cos(angle) * innerR}
            y1={cy + Math.sin(angle) * innerR}
            x2={cx + Math.cos(angle) * r2}
            y2={cy + Math.sin(angle) * r2}
            stroke={color}
            strokeWidth={isMajor ? 5 : 3}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

function StagePill({
  text,
  bgColor,
  textColor,
  borderColor,
  fontSize = 36,
  notationMode,
  accentColor,
}: {
  text: string;
  bgColor: string;
  textColor: string;
  borderColor?: string;
  fontSize?: number;
  notationMode: "latin" | "arabic";
  accentColor: string;
}) {
  if (!text.trim()) return null;
  const localized = localizeMathString(text, notationMode);
  return (
    <div
      style={{
        backgroundColor: bgColor,
        color: textColor,
        border: borderColor ? `3px solid ${borderColor}` : undefined,
        borderRadius: "9999px",
        padding: "18px 44px",
        maxWidth: "920px",
        fontSize: `${fontSize}px`,
      }}
      className="inline-flex items-center justify-center font-bold text-center shadow-sm"
    >
      <KatexMath
        expr={localized}
        notationMode={notationMode}
        accentColor={accentColor}
        displayMode={false}
        fontSizePx={fontSize}
        color={textColor}
      />
    </div>
  );
}

interface KatexStageProps {
  slide: MathSlide;
  slideIndex: number;
  totalSlides: number;
  brand: ChannelBrand;
  aspectRatio?: VideoAspectRatio;
  slideElapsedSec: number;
  globalElapsedSec?: number;
  onDragLogo?: (customX: number, customY: number) => void;
}

export function KatexStage({
  slide,
  slideIndex,
  totalSlides,
  brand,
  aspectRatio,
  slideElapsedSec,
  globalElapsedSec,
  onDragLogo,
}: KatexStageProps) {
  const spec = getAspectRatioSpec(aspectRatio);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingLogoRef = useRef(false);
  const [scale, setScale] = useState(320 / spec.width);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / spec.width);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spec.width]);

  const palette = resolveSlidePalette(slide.theme, brand.customTheme);
  const notationMode = brand.notationMode || "latin";
  const overlay = brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showCaptions: true,
    showProgressBar: true,
    transition: "none",
  };

  const duration = getEffectiveSlideDuration(slide, brand.audioSettings);
  const progress = Math.max(0, Math.min(1, slideElapsedSec / duration));
  const enter = easeOutCubic(Math.min(1, slideElapsedSec / 0.45));
  const pop = easeOutBack(Math.min(1, slideElapsedSec / 0.55));
  const crossActive = slideElapsedSec >= 0.55;
  const slideOffsetY = (1 - enter) * 44;

  const transType = overlay.transition || "none";
  const transP = easeOutCubic(Math.min(1, slideElapsedSec / 0.38));
  const transOpacity = transType === "none" ? 1 : transP;
  const transTranslateY = transType === "slide_up" ? (1 - transP) * 70 : 0;
  const transScale = transType === "zoom" ? 0.92 + 0.08 * transP : 1;

  // Captions logic matching 6-word karaoke window
  const words = slide.narration.trim().split(/\s+/).filter(Boolean);
  const activeWordIdx =
    words.length > 0
      ? Math.min(words.length - 1, Math.floor(Math.max(0, Math.min(0.999, progress)) * words.length))
      : 0;
  const windowSize = 6;
  const windowStart = Math.floor(activeWordIdx / windowSize) * windowSize;
  const visibleWords = words.slice(windowStart, windowStart + windowSize);
  const localActive = activeWordIdx - windowStart;

  const overallProgress = (slideIndex + progress) / Math.max(1, totalSlides);
  const stageCenterY = 860;

  const logoTime = globalElapsedSec ?? slideElapsedSec;
  const logoPlacement = computeLogoPlacement(brand, logoTime, spec.width, spec.height);
  const logoCfg = logoPlacement.settings;
  const showAnyLogo = overlay.showHeader && (logoCfg.showImage || logoCfg.showName);
  const logoBadgeColor = logoCfg.badgeColor || palette.accent;
  const isVerticalLogo = logoCfg.layoutDirection === "vertical";

  const handleLogoPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!onDragLogo) return;
    e.stopPropagation();
    draggingLogoRef.current = true;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handleLogoPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingLogoRef.current || !onDragLogo || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.round(Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.round(Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100)));
    onDragLogo(xPct, yPct);
  };

  const handleLogoPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingLogoRef.current) return;
    draggingLogoRef.current = false;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const logoTranslateX =
    logoPlacement.align === "left"
      ? "0%"
      : logoPlacement.align === "right"
        ? "-100%"
        : "-50%";

  const logoBorderRadius =
    logoCfg.shape === "circle"
      ? "9999px"
      : logoCfg.shape === "rounded"
        ? "18px"
        : logoCfg.shape === "square"
          ? "4px"
          : "0px";

  const isLightTheme = slide.theme === "light";
  const backdropStyle =
    logoCfg.backdrop === "glass"
      ? {
          backgroundColor: isLightTheme ? "rgba(255,255,255,0.72)" : "rgba(15,23,42,0.62)",
          border: `2px solid ${palette.cardBorder}`,
          backdropFilter: "blur(8px)",
          padding: "14px 24px",
          borderRadius: isVerticalLogo ? "28px" : "9999px",
        }
      : logoCfg.backdrop === "pill"
        ? {
            backgroundColor: logoBadgeColor,
            padding: "14px 26px",
            borderRadius: isVerticalLogo ? "28px" : "9999px",
          }
        : undefined;

  const logoTextColor = logoCfg.backdrop === "pill" ? "#FFFFFF" : palette.ink;
  const logoSubColor = logoCfg.backdrop === "pill" ? "rgba(255,255,255,0.85)" : palette.muted;

  return (
    <div ref={containerRef} dir="ltr" className="absolute inset-0 overflow-hidden select-none">
      <div
        dir="ltr"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${spec.width}px`,
          height: `${spec.height}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          backgroundColor: palette.bg,
          color: palette.ink,
          backgroundImage: `linear-gradient(to right, ${palette.gridLine} 1.5px, transparent 1.5px), linear-gradient(to bottom, ${palette.gridLine} 1.5px, transparent 1.5px), linear-gradient(180deg, ${palette.bg} 0%, ${palette.bgSecondary} 100%)`,
          backgroundSize: "72px 72px, 72px 72px, 100% 100%",
        }}
        className="overflow-hidden"
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: transOpacity,
            transform:
              transTranslateY !== 0 || transScale !== 1
                ? `translateY(${transTranslateY}px) scale(${transScale})`
                : undefined,
            transformOrigin: "center center",
          }}
        >
        {/* Top-Right Counter, Kicker & Title */}
        <div
          style={{
            position: "absolute",
            right: `${spec.headerRight}px`,
            top: `${spec.headerTop}px`,
            maxWidth: `${spec.headerMaxWidth}px`,
            transform: `scale(${spec.headerScale})`,
            transformOrigin: "top right",
          }}
          className="flex flex-col items-end text-right"
        >
          {overlay.showCounter && (
            <div
              style={{
                fontSize: "26px",
                color: palette.muted,
                fontFamily: "var(--font-mono)",
                marginBottom: "18px",
              }}
              className="font-semibold"
            >
              {String(slideIndex + 1).padStart(2, "0")} / {String(totalSlides).padStart(2, "0")}
            </div>
          )}
          {slide.kicker && (
            <div
              dir="rtl"
              style={{
                fontSize: "30px",
                color: palette.muted,
                fontFamily: "var(--font-sans)",
                marginBottom: "10px",
              }}
              className="font-semibold"
            >
              {slide.kicker}
            </div>
          )}
          {slide.title && (
            <div
              dir="rtl"
              style={{
                fontSize: "52px",
                color: palette.ink,
                fontFamily: "var(--font-display)",
                lineHeight: 1.2,
              }}
              className="font-extrabold"
            >
              {slide.title}
            </div>
          )}
        </div>

        {/* Central Motion Stage (scaled uniformly from 1080x1920 virtual layout) */}
        <div
          style={{
            position: "absolute",
            left: `${spec.stageOffsetX}px`,
            top: `${spec.stageOffsetY}px`,
            width: "1080px",
            height: "1920px",
            transform: `scale(${spec.stageScale}) translateY(${slideOffsetY}px)`,
            transformOrigin: "top left",
            opacity: enter,
          }}
          className="pointer-events-none"
        >
          {slide.layout === "hero_hook" && (
            <>
              <svg width="1080" height="1920" className="absolute inset-0">
                <RadialTicksSvg
                  cx={540}
                  cy={stageCenterY - 20}
                  innerR={235}
                  outerR={280}
                  count={24}
                  rotationRad={slideElapsedSec * 0.25}
                  color={palette.accent}
                  opacity={0.45 * enter}
                />
              </svg>
              <div
                style={{
                  position: "absolute",
                  left: "70px",
                  right: "70px",
                  top: `${stageCenterY - 190}px`,
                  height: "340px",
                  transform: `scale(${0.88 + 0.12 * pop})`,
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.mainExpression}
                  notationMode={notationMode}
                  accentPart={slide.accentPart}
                  crossOutPart={slide.crossOutPart}
                  accentColor={palette.accent}
                  crossActive={crossActive}
                  fontSizePx={116}
                  maxWidthPx={900}
                  color={palette.ink}
                />
              </div>
              {slide.secondaryExpression && (
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 150}px`,
                    height: "110px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.secondaryExpression}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={48}
                    maxWidthPx={880}
                    color={palette.muted}
                  />
                </div>
              )}
              {slide.badgeText && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY + 290}px`,
                  }}
                  className="flex justify-center"
                >
                  <StagePill
                    text={slide.badgeText}
                    bgColor={palette.cardBg}
                    textColor={palette.ink}
                    borderColor={palette.cardBorder}
                    fontSize={34}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>
              )}
            </>
          )}

          {slide.layout === "step_equation" && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "96px",
                  right: "96px",
                  top: `${stageCenterY - 310}px`,
                  minHeight: "210px",
                  backgroundColor: palette.cardBg,
                  border: `2.5px solid ${palette.cardBorder}`,
                  borderRadius: "32px",
                  padding: "24px 36px",
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.mainExpression}
                  notationMode={notationMode}
                  accentPart={slide.accentPart}
                  crossOutPart={slide.crossOutPart}
                  accentColor={palette.accent}
                  crossActive={crossActive}
                  fontSizePx={72}
                  maxWidthPx={810}
                  color={palette.ink}
                />
              </div>

              <svg width="1080" height="1920" className="absolute inset-0">
                <g opacity={enter * 0.8} stroke={palette.accent} strokeWidth={6} strokeLinecap="round" fill="none">
                  <line x1="540" y1={stageCenterY - 72} x2="540" y2={stageCenterY + 18} />
                  <polyline points={`518,${stageCenterY - 6} 540,${stageCenterY + 20} 562,${stageCenterY - 6}`} />
                </g>
                {slide.secondaryExpression && (
                  <RadialTicksSvg
                    cx={540}
                    cy={stageCenterY + 155}
                    innerR={155}
                    outerR={192}
                    count={20}
                    rotationRad={-slideElapsedSec * 0.2}
                    color={palette.accent}
                    opacity={0.3 * easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.25) / 0.45)))}
                  />
                )}
              </svg>

              {slide.secondaryExpression && (
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 60}px`,
                    height: "190px",
                    opacity: easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.25) / 0.45))),
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.secondaryExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={76}
                    maxWidthPx={880}
                    color={palette.ink}
                  />
                </div>
              )}

              {slide.badgeText && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY + 305}px`,
                    opacity: easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - 0.25) / 0.45))),
                  }}
                  className="flex justify-center"
                >
                  <StagePill
                    text={slide.badgeText}
                    bgColor={palette.accentSoft}
                    textColor={palette.accent}
                    borderColor={palette.accent}
                    fontSize={34}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>
              )}
            </>
          )}

          {slide.layout === "equation_morph" && (() => {
            const m = computeMorphFrame(slide, slideElapsedSec, duration, 540, stageCenterY);
            const arrowAngle = Math.atan2(m.endY - m.ctrlY, m.endX - m.ctrlX);
            const arrowSize = 18;
            const ax1 = m.endX - arrowSize * Math.cos(arrowAngle - Math.PI / 6);
            const ay1 = m.endY - arrowSize * Math.sin(arrowAngle - Math.PI / 6);
            const ax2 = m.endX - arrowSize * Math.cos(arrowAngle + Math.PI / 6);
            const ay2 = m.endY - arrowSize * Math.sin(arrowAngle + Math.PI / 6);

            return (
              <>
                {/* Top Within-Slide Stage Progress Segments */}
                <div
                  style={{
                    position: "absolute",
                    left: "96px",
                    right: "96px",
                    top: "420px",
                  }}
                  className="flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="rtl"
                      style={{
                        fontSize: "26px",
                        color: palette.muted,
                        fontFamily: "var(--font-sans)",
                      }}
                      className="font-bold"
                    >
                      الحل خطوة بخطوة ({m.transIdx + 1} / {m.stages.length - 1})
                    </span>
                    <span
                      style={{
                        fontSize: "24px",
                        color: palette.accent,
                        fontFamily: "var(--font-mono)",
                      }}
                      className="font-bold"
                    >
                      {m.motionType === "to_exponent"
                        ? "رفع للأس"
                        : m.motionType === "flip_sign" || m.motionType === "cross_equals"
                          ? "نقل عبر ="
                          : m.motionType === "cancel_merge"
                            ? "اختصار وتبسيط"
                            : "خطوة تالية"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {m.stages.map((_, stIdx) => {
                      const done = stIdx <= m.transIdx + (m.localP >= 0.68 ? 1 : 0);
                      const isCurrent = stIdx === m.transIdx + (m.localP >= 0.48 ? 1 : 0);
                      return (
                        <div
                          key={stIdx}
                          style={{
                            height: "8px",
                            backgroundColor: isCurrent
                              ? palette.accent
                              : done
                                ? palette.ink
                                : palette.cardBorder,
                            opacity: done || isCurrent ? 1 : 0.45,
                            borderRadius: "4px",
                          }}
                          className="flex-1 transition-colors"
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Downward Connector Arrows + Step Reasons Between Lines */}
                {m.connectors.map((conn) => {
                  if (conn.opacity <= 0.02) return null;
                  return (
                    <div
                      key={conn.index}
                      style={{
                        position: "absolute",
                        left: "100px",
                        right: "100px",
                        top: `${conn.fromY}px`,
                        height: `${Math.max(24, conn.toY - conn.fromY)}px`,
                        opacity: conn.opacity,
                      }}
                      className="flex items-center justify-center gap-4"
                    >
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "9999px",
                          backgroundColor: conn.isActive ? palette.accent : palette.accentSoft,
                          color: conn.isActive ? "#FFFFFF" : palette.accent,
                          fontSize: "24px",
                        }}
                        className="flex items-center justify-center font-extrabold shrink-0"
                      >
                        ↓
                      </div>
                      {conn.note && (
                        <div
                          dir="rtl"
                          style={{
                            fontSize: m.stages.length >= 4 ? "26px" : "29px",
                            color: conn.isActive ? palette.accent : palette.muted,
                            fontFamily: "var(--font-sans)",
                            backgroundColor: conn.isActive ? palette.accentSoft : palette.cardBg,
                            border: `1.5px solid ${conn.isActive ? palette.accent : palette.cardBorder}`,
                            borderRadius: "14px",
                            padding: "6px 20px",
                          }}
                          className="font-bold text-right truncate max-w-[760px]"
                        >
                          {conn.note}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Progressive Equation Lines Stacked Vertically */}
                {m.rows.map((row) => {
                  if (row.opacity <= 0.02) return null;
                  const scale = 0.94 + 0.06 * Math.min(1.08, row.revealP);
                  const borderColor = row.isFinalAnswer
                    ? palette.accent
                    : row.isActiveTarget
                      ? palette.accent
                      : row.isSource
                        ? palette.ink
                        : palette.cardBorder;
                  const bgColor = row.isFinalAnswer ? palette.accentSoft : palette.cardBg;

                  return (
                    <div
                      key={row.index}
                      style={{
                        position: "absolute",
                        left: "84px",
                        right: "84px",
                        top: `${row.topY}px`,
                        height: `${row.height}px`,
                        backgroundColor: bgColor,
                        border: `${row.isFinalAnswer || row.isActiveTarget ? 3.5 : 2}px solid ${borderColor}`,
                        borderRadius: "26px",
                        opacity: row.opacity * (row.isCompleted && !row.isSource && !row.isActiveTarget ? 0.86 : 1),
                        transform: `scale(${scale})`,
                        padding: "0 36px",
                        boxShadow: row.isFinalAnswer ? "0 14px 36px rgba(230, 57, 40, 0.16)" : undefined,
                      }}
                      className="flex items-center justify-center"
                    >
                      <KatexMath
                        expr={row.stage.expr}
                        notationMode={notationMode}
                        accentPart={row.highlightToken}
                        crossOutPart={row.crossToken}
                        accentColor={palette.accent}
                        crossActive={row.crossActive}
                        fontSizePx={m.rowFontSize}
                        maxWidthPx={820}
                        color={row.isFinalAnswer ? palette.accent : palette.ink}
                      />
                    </div>
                  );
                })}

                {/* Animated Bezier Curved Path & Landing Ring from Line k to Line k+1 */}
                <svg width="1080" height="1920" className="absolute inset-0">
                  {m.movingToken && m.arcDrawP > 0.02 && (
                    <>
                      <path
                        d={`M ${m.startX} ${m.startY} Q ${m.ctrlX} ${m.ctrlY} ${m.endX} ${m.endY}`}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={4}
                        strokeDasharray="12 10"
                        opacity={0.42 * m.arcDrawP * (m.phase === "settle" ? 0.3 : 1)}
                        strokeLinecap="round"
                      />
                      <path
                        d={`M ${m.startX} ${m.startY} Q ${m.ctrlX} ${m.ctrlY} ${m.endX} ${m.endY}`}
                        fill="none"
                        stroke={palette.accent}
                        strokeWidth={6}
                        pathLength={1}
                        strokeDasharray="1"
                        strokeDashoffset={1 - m.flightT}
                        opacity={m.phase === "settle" ? 0.35 : 0.92}
                        strokeLinecap="round"
                      />
                      {m.flightT > 0.72 && (
                        <polyline
                          points={`${ax1},${ay1} ${m.endX},${m.endY} ${ax2},${ay2}`}
                          fill="none"
                          stroke={palette.accent}
                          strokeWidth={6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={m.phase === "settle" ? 0.4 : 0.95}
                        />
                      )}
                    </>
                  )}

                  {m.landRingP > 0 && (
                    <circle
                      cx={m.endX}
                      cy={m.endY}
                      r={18 + 46 * m.landRingP}
                      fill="none"
                      stroke={palette.accent}
                      strokeWidth={5}
                      opacity={(1 - m.landRingP) * 0.85}
                    />
                  )}
                </svg>

                {/* Physically Flying KaTeX Token along Downward Bezier Arc */}
                {m.showFlight && m.displayFlyingToken && (
                  <div
                    style={{
                      position: "absolute",
                      left: `${m.flyX}px`,
                      top: `${m.flyY}px`,
                      transform: `translate(-50%, -50%) scale(${m.flyScale})`,
                      backgroundColor: palette.accent,
                      color: "#FFFFFF",
                      borderRadius: "18px",
                      padding: "8px 22px",
                      boxShadow: "0 14px 32px rgba(230, 57, 40, 0.36)",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={m.displayFlyingToken}
                      notationMode={notationMode}
                      displayMode={false}
                      fontSizePx={46}
                      color="#FFFFFF"
                    />
                  </div>
                )}

                {/* Bottom Active Summary / Answer Pill */}
                {m.activeNote && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${m.bottomNoteY}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={m.activeNote}
                      bgColor={m.phase === "settle" && m.transIdx === m.stages.length - 2 ? palette.badgeBg : palette.accentSoft}
                      textColor={m.phase === "settle" && m.transIdx === m.stages.length - 2 ? palette.badgeText : palette.accent}
                      borderColor={palette.accent}
                      fontSize={31}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "steps_list" && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "80px",
                  right: "80px",
                  top: `${stageCenterY - 395}px`,
                  height: "160px",
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.mainExpression}
                  notationMode={notationMode}
                  accentPart={slide.accentPart}
                  crossOutPart={slide.crossOutPart}
                  accentColor={palette.accent}
                  crossActive={crossActive}
                  fontSizePx={80}
                  maxWidthPx={900}
                  color={palette.ink}
                />
              </div>

              {(slide.steps || []).map((step, idx) => {
                const stepDelay = idx * 0.45;
                const stepEnter = easeOutCubic(Math.max(0, Math.min(1, (slideElapsedSec - stepDelay) / 0.45)));
                const ry = stageCenterY - 183 + idx * 165 + (1 - stepEnter) * 24;
                const isLast = idx === (slide.steps?.length || 1) - 1;
                return (
                  <div
                    key={idx}
                    style={{
                      position: "absolute",
                      left: "88px",
                      right: "88px",
                      top: `${ry}px`,
                      height: "136px",
                      backgroundColor: palette.cardBg,
                      border: `2px solid ${palette.cardBorder}`,
                      borderRadius: "28px",
                      opacity: stepEnter,
                      padding: "0 36px",
                    }}
                    className="flex items-center justify-between gap-6"
                  >
                    <div className="flex-1 flex items-center justify-center overflow-hidden">
                      <KatexMath
                        expr={step.expr}
                        notationMode={notationMode}
                        accentColor={palette.accent}
                        fontSizePx={42}
                        maxWidthPx={410}
                        color={isLast ? palette.accent : palette.ink}
                        displayMode={false}
                      />
                    </div>
                    <div
                      dir="rtl"
                      style={{
                        fontSize: "30px",
                        color: palette.muted,
                        fontFamily: "var(--font-sans)",
                        maxWidth: "410px",
                      }}
                      className="font-semibold text-right shrink-0"
                    >
                      {step.note}
                    </div>
                  </div>
                );
              })}

              {slide.badgeText && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY - 90 + Math.max(1, slide.steps?.length || 0) * 165}px`,
                  }}
                  className="flex justify-center"
                >
                  <StagePill
                    text={slide.badgeText}
                    bgColor={palette.badgeBg}
                    textColor={palette.badgeText}
                    fontSize={34}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>
              )}
            </>
          )}

          {slide.layout === "radial_answer" && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "80px",
                  right: "80px",
                  top: `${stageCenterY - 385}px`,
                  height: "140px",
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.mainExpression}
                  notationMode={notationMode}
                  accentColor={palette.accent}
                  fontSizePx={64}
                  maxWidthPx={880}
                  color={palette.muted}
                />
              </div>

              <svg width="1080" height="1920" className="absolute inset-0">
                <RadialTicksSvg
                  cx={540}
                  cy={stageCenterY - 20}
                  innerR={225}
                  outerR={275}
                  count={24}
                  rotationRad={slideElapsedSec * 0.35}
                  color={palette.accent}
                  opacity={0.85 * enter}
                />
              </svg>

              <div
                style={{
                  position: "absolute",
                  left: "80px",
                  right: "80px",
                  top: `${stageCenterY - 190}px`,
                  height: "340px",
                  transform: `scale(${0.82 + 0.18 * pop})`,
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.secondaryExpression || slide.accentPart || slide.mainExpression}
                  notationMode={notationMode}
                  accentPart={slide.accentPart || "."}
                  accentColor={palette.accent}
                  fontSizePx={136}
                  maxWidthPx={860}
                  color={palette.ink}
                />
              </div>

              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: `${stageCenterY + 230}px`,
                }}
                className="flex justify-center"
              >
                <StagePill
                  text={slide.badgeText || "الإجابة النهائية"}
                  bgColor={palette.badgeBg}
                  textColor={palette.badgeText}
                  fontSize={36}
                  notationMode={notationMode}
                  accentColor={palette.accent}
                />
              </div>
            </>
          )}

          {slide.layout === "number_strip" && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "80px",
                  right: "80px",
                  top: `${stageCenterY - 295}px`,
                  height: "170px",
                }}
                className="flex items-center justify-center"
              >
                <KatexMath
                  expr={slide.mainExpression}
                  notationMode={notationMode}
                  accentPart={slide.accentPart}
                  accentColor={palette.accent}
                  fontSizePx={98}
                  maxWidthPx={900}
                  color={palette.ink}
                />
              </div>

              {slide.secondaryExpression && (
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 100}px`,
                    height: "120px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.secondaryExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={44}
                    maxWidthPx={880}
                    color={palette.muted}
                  />
                </div>
              )}

              {(slide.stripItems || []).length > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 135}px`,
                  }}
                  className="flex items-center justify-between gap-3"
                >
                  {(slide.stripItems || []).map((item, idx) => {
                    const size = item.active ? 96 : 78;
                    return (
                      <div key={idx} className="flex flex-col items-center gap-[14px]">
                        <div
                          style={{
                            width: `${size}px`,
                            height: `${size}px`,
                            backgroundColor: item.active ? palette.accent : palette.cardBg,
                            border: item.active ? "none" : `2.5px solid ${palette.cardBorder}`,
                          }}
                          className="rounded-full flex items-center justify-center"
                        >
                          <KatexMath
                            expr={item.label}
                            notationMode={notationMode}
                            displayMode={false}
                            fontSizePx={item.active ? 34 : 28}
                            color={item.active ? "#FFFFFF" : palette.ink}
                          />
                        </div>
                        <KatexMath
                          expr={item.sub}
                          notationMode={notationMode}
                          displayMode={false}
                          fontSizePx={24}
                          color={item.active ? palette.accent : palette.muted}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {slide.layout === "fraction_circle" && (() => {
            const num = Math.max(0, slide.visualData?.numerator ?? 3);
            const den = Math.max(1, Math.min(24, slide.visualData?.denominator ?? 4));
            const fillRatio = Math.min(1, num / den);
            const animFill = fillRatio * easeOutCubic(Math.min(1, slideElapsedSec / 0.9));
            const pieX = 540;
            const pieY = stageCenterY - 120;
            const pieR = 205;
            const endAngle = -Math.PI / 2 + animFill * Math.PI * 2;
            const largeArc = animFill > 0.5 ? 1 : 0;
            const wedgeEndX = pieX + Math.cos(endAngle) * (pieR - 3);
            const wedgeEndY = pieY + Math.sin(endAngle) * (pieR - 3);

            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  <circle
                    cx={pieX}
                    cy={pieY}
                    r={pieR}
                    fill={palette.cardBg}
                    stroke={palette.cardBorder}
                    strokeWidth={4}
                  />
                  {animFill >= 0.999 ? (
                    <circle cx={pieX} cy={pieY} r={pieR - 3} fill={palette.accent} />
                  ) : animFill > 0.001 ? (
                    <path
                      d={`M ${pieX} ${pieY} L ${pieX} ${pieY - (pieR - 3)} A ${pieR - 3} ${pieR - 3} 0 ${largeArc} 1 ${wedgeEndX} ${wedgeEndY} Z`}
                      fill={palette.accent}
                    />
                  ) : null}
                  {Array.from({ length: den }).map((_, i) => {
                    const a = -Math.PI / 2 + (i / den) * Math.PI * 2;
                    return (
                      <line
                        key={i}
                        x1={pieX}
                        y1={pieY}
                        x2={pieX + Math.cos(a) * pieR}
                        y2={pieY + Math.sin(a) * pieR}
                        stroke={palette.bg}
                        strokeWidth={6}
                      />
                    );
                  })}
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 125}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={88}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 300}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "area_model" && (() => {
            const vd = slide.visualData || {};
            const gridW = 540;
            const gridH = 440;
            const gx = 540 - gridW / 2 + 28;
            const gy = stageCenterY - 210;
            const splitX = gridW * 0.56;
            const splitY = gridH * 0.56;

            const boxes = [
              {
                x: gx,
                y: gy,
                w: splitX - 6,
                h: splitY - 6,
                label: vd.topLeft || "a^2",
                fill: palette.cardBg,
                color: palette.ink,
                delay: 0.05,
              },
              {
                x: gx + splitX + 6,
                y: gy,
                w: gridW - splitX - 6,
                h: splitY - 6,
                label: vd.topRight || "ab",
                fill: palette.accentSoft,
                color: palette.accent,
                delay: 0.35,
              },
              {
                x: gx,
                y: gy + splitY + 6,
                w: splitX - 6,
                h: gridH - splitY - 6,
                label: vd.bottomLeft || "ab",
                fill: palette.accentSoft,
                color: palette.accent,
                delay: 0.65,
              },
              {
                x: gx + splitX + 6,
                y: gy + splitY + 6,
                w: gridW - splitX - 6,
                h: gridH - splitY - 6,
                label: vd.bottomRight || "b^2",
                fill: palette.badgeBg,
                color: palette.badgeText,
                delay: 0.95,
              },
            ];

            return (
              <>
                {/* Top Labels */}
                <div
                  style={{
                    position: "absolute",
                    left: `${gx}px`,
                    top: `${gy - 74}px`,
                    width: `${splitX}px`,
                    height: "60px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.topLabelA || "a"} notationMode={notationMode} fontSizePx={42} color={palette.ink} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: `${gx + splitX}px`,
                    top: `${gy - 74}px`,
                    width: `${gridW - splitX}px`,
                    height: "60px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.topLabelB || "b"} notationMode={notationMode} fontSizePx={42} color={palette.accent} />
                </div>

                {/* Side Labels */}
                <div
                  style={{
                    position: "absolute",
                    left: `${gx - 95}px`,
                    top: `${gy}px`,
                    width: "80px",
                    height: `${splitY}px`,
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.sideLabelA || "a"} notationMode={notationMode} fontSizePx={42} color={palette.ink} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: `${gx - 95}px`,
                    top: `${gy + splitY}px`,
                    width: "80px",
                    height: `${gridH - splitY}px`,
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.sideLabelB || "b"} notationMode={notationMode} fontSizePx={42} color={palette.accent} />
                </div>

                {/* 4 Area Quadrants */}
                {boxes.map((b, idx) => {
                  const boxEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - b.delay) / 0.45)));
                  return (
                    <div
                      key={idx}
                      style={{
                        position: "absolute",
                        left: `${b.x}px`,
                        top: `${b.y}px`,
                        width: `${b.w}px`,
                        height: `${b.h}px`,
                        backgroundColor: b.fill,
                        border: `3px solid ${palette.cardBorder}`,
                        borderRadius: "20px",
                        opacity: boxEnter,
                        transform: `scale(${0.86 + 0.14 * boxEnter})`,
                      }}
                      className="flex items-center justify-center px-2"
                    >
                      <KatexMath
                        expr={b.label}
                        notationMode={notationMode}
                        fontSizePx={48}
                        maxWidthPx={b.w - 24}
                        color={b.color}
                        displayMode={false}
                      />
                    </div>
                  );
                })}

                <div
                  style={{
                    position: "absolute",
                    left: "60px",
                    right: "60px",
                    top: `${gy + gridH + 38}px`,
                    height: "110px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={58}
                    maxWidthPx={920}
                    color={palette.ink}
                  />
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${gy + gridH + 155}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={32}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "number_line" && (() => {
            const vd = slide.visualData || {};
            const minV = vd.lineMin ?? 9;
            const maxV = vd.lineMax ?? 10;
            const span = Math.max(0.001, maxV - minV);
            const targetV = vd.markerValue ?? (minV + maxV) / 2;
            const ratio = Math.max(0, Math.min(1, (targetV - minV) / span));
            const slideRatio = ratio * easeOutCubic(Math.min(1, Math.max(0, (slideElapsedSec - 0.2) / 0.9)));

            const lineY = stageCenterY + 40;
            const leftX = 140;
            const rightX = 940;
            const lineW = rightX - leftX;
            const markerX = leftX + slideRatio * lineW;
            const mLabel = vd.markerLabel || String(targetV);

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 320}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={86}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                <svg width="1080" height="1920" className="absolute inset-0">
                  <line
                    x1={leftX}
                    y1={lineY}
                    x2={rightX}
                    y2={lineY}
                    stroke={palette.ink}
                    strokeWidth={8}
                    strokeLinecap="round"
                  />
                  {Array.from({ length: 11 }).map((_, i) => {
                    const tx = leftX + (i / 10) * lineW;
                    const isEnd = i === 0 || i === 10 || i === 5;
                    return (
                      <line
                        key={i}
                        x1={tx}
                        y1={lineY - (isEnd ? 26 : 14)}
                        x2={tx}
                        y2={lineY + (isEnd ? 26 : 14)}
                        stroke={isEnd ? palette.ink : palette.muted}
                        strokeWidth={isEnd ? 6 : 3}
                      />
                    );
                  })}
                  <circle
                    cx={markerX}
                    cy={lineY}
                    r={24}
                    fill={palette.accent}
                    stroke={palette.bg}
                    strokeWidth={6}
                  />
                </svg>

                {/* Marker Floating KaTeX Label */}
                <div
                  style={{
                    position: "absolute",
                    left: `${markerX}px`,
                    top: `${lineY - 125}px`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <StagePill
                    text={mLabel}
                    bgColor={palette.accent}
                    textColor="#FFFFFF"
                    fontSize={32}
                    notationMode={notationMode}
                    accentColor="#FFFFFF"
                  />
                </div>

                {/* Min & Max KaTeX Labels */}
                <div
                  style={{
                    position: "absolute",
                    left: `${leftX}px`,
                    top: `${lineY + 42}px`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <KatexMath expr={String(minV)} notationMode={notationMode} fontSizePx={40} color={palette.ink} displayMode={false} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: `${rightX}px`,
                    top: `${lineY + 42}px`,
                    transform: "translateX(-50%)",
                  }}
                >
                  <KatexMath expr={String(maxV)} notationMode={notationMode} fontSizePx={40} color={palette.ink} displayMode={false} />
                </div>

                {slide.secondaryExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 210}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.secondaryExpression}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={46}
                      maxWidthPx={880}
                      color={palette.muted}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "right_triangle" && (() => {
            const vd = slide.visualData || {};
            const ax = 330;
            const ay = stageCenterY - 220;
            const bx = 330;
            const by = stageCenterY + 130;
            const cxPt = 770;
            const cyPt = stageCenterY + 130;
            const drawP = easeOutCubic(Math.min(1, slideElapsedSec / 0.85));

            const p1y = ay + (by - ay) * Math.min(1, drawP * 2);
            const p2x = bx + (cxPt - bx) * Math.max(0, Math.min(1, (drawP - 0.35) / 0.4));
            const p3 = Math.max(0, Math.min(1, (drawP - 0.65) / 0.35));
            let polyPoints = `${ax},${ay} ${bx},${p1y}`;
            if (drawP > 0.35) polyPoints += ` ${p2x},${by}`;
            if (drawP > 0.65) polyPoints += ` ${cxPt + (ax - cxPt) * p3},${cyPt + (ay - cyPt) * p3}`;

            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  <polyline
                    points={polyPoints}
                    fill="none"
                    stroke={palette.ink}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect
                    x={bx}
                    y={by - 42}
                    width={42}
                    height={42}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth={5}
                  />
                </svg>

                {/* Side Labels in KaTeX */}
                <div
                  style={{
                    position: "absolute",
                    left: `${bx - 125}px`,
                    top: `${(ay + by) / 2 - 40}px`,
                    width: "90px",
                    height: "80px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.sideA || "a"} notationMode={notationMode} fontSizePx={54} color={palette.ink} displayMode={false} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: `${(bx + cxPt) / 2 - 60}px`,
                    top: `${by + 25}px`,
                    width: "120px",
                    height: "80px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.sideB || "b"} notationMode={notationMode} fontSizePx={54} color={palette.ink} displayMode={false} />
                </div>
                <div
                  style={{
                    position: "absolute",
                    left: `${(ax + cxPt) / 2 + 12}px`,
                    top: `${(ay + cyPt) / 2 - 80}px`,
                    width: "110px",
                    height: "80px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath expr={vd.sideC || "?"} notationMode={notationMode} fontSizePx={60} color={palette.accent} displayMode={false} />
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY + 215}px`,
                    height: "120px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart}
                    accentColor={palette.accent}
                    fontSizePx={66}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 345}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={32}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "balance_scale" && (() => {
            const vd = slide.visualData || {};
            const tiltRad = Math.sin(slideElapsedSec * 3.5) * Math.max(0, 0.08 - slideElapsedSec * 0.04);
            const pivotY = stageCenterY + 55;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 335}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    crossOutPart={slide.crossOutPart}
                    accentColor={palette.accent}
                    crossActive={crossActive}
                    fontSizePx={78}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {/* Fulcrum triangle */}
                <svg width="1080" height="1920" className="absolute inset-0">
                  <polygon
                    points={`540,${pivotY} 485,${pivotY + 120} 595,${pivotY + 120}`}
                    fill={palette.muted}
                  />
                </svg>

                {/* Rotating Beam + Two KaTeX Pans */}
                <div
                  style={{
                    position: "absolute",
                    left: "540px",
                    top: `${pivotY}px`,
                    width: "0px",
                    height: "0px",
                    transform: `rotate(${tiltRad}rad)`,
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: "-320px",
                      top: "-6px",
                      width: "640px",
                      height: "12px",
                      backgroundColor: palette.ink,
                      borderRadius: "9999px",
                    }}
                  />
                  {/* Left Pan */}
                  <div
                    style={{
                      position: "absolute",
                      left: "-435px",
                      top: "-135px",
                      width: "290px",
                      height: "115px",
                      backgroundColor: palette.cardBg,
                      border: `4px solid ${palette.ink}`,
                      borderRadius: "24px",
                    }}
                    className="flex items-center justify-center px-3"
                  >
                    <KatexMath
                      expr={vd.leftPan || "2x + 4"}
                      notationMode={notationMode}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={48}
                      maxWidthPx={250}
                      color={palette.ink}
                      displayMode={false}
                    />
                  </div>
                  {/* Right Pan */}
                  <div
                    style={{
                      position: "absolute",
                      left: "145px",
                      top: "-135px",
                      width: "290px",
                      height: "115px",
                      backgroundColor: palette.cardBg,
                      border: `4px solid ${palette.accent}`,
                      borderRadius: "24px",
                    }}
                    className="flex items-center justify-center px-3"
                  >
                    <KatexMath
                      expr={vd.rightPan || "14"}
                      notationMode={notationMode}
                      crossOutPart={slide.crossOutPart}
                      accentColor={palette.accent}
                      crossActive={crossActive}
                      fontSizePx={48}
                      maxWidthPx={250}
                      color={palette.accent}
                      displayMode={false}
                    />
                  </div>
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 255}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.badgeBg}
                      textColor={palette.badgeText}
                      fontSize={36}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "find_mistake" && (() => {
            const mistakeIdx = slide.visualData?.mistakeLineIndex ?? 1;
            const revealAt = Math.min(duration * 0.52, 1.75);
            const revealed = slideElapsedSec >= revealAt;
            const steps = slide.steps || [];
            const secLeft = Math.max(1, Math.ceil(revealAt - slideElapsedSec));

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 395}px`,
                    height: "150px",
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                    fontSizePx={74}
                    color={palette.ink}
                  />
                </div>

                {steps.map((st, idx) => {
                  const isMistake = idx === mistakeIdx;
                  const ry = stageCenterY - 191 + idx * 160;
                  return (
                    <div
                      key={idx}
                      style={{
                        position: "absolute",
                        left: "88px",
                        right: "88px",
                        top: `${ry}px`,
                        height: "132px",
                        backgroundColor: revealed && isMistake ? palette.accentSoft : palette.cardBg,
                        border: `${revealed && isMistake ? 4 : 2}px solid ${
                          revealed && isMistake ? palette.accent : palette.cardBorder
                        }`,
                        borderRadius: "26px",
                        padding: "0 34px",
                      }}
                      className="flex items-center justify-between gap-5"
                    >
                      <div className="flex-1 flex items-center justify-center overflow-hidden">
                        <KatexMath
                          expr={st.expr}
                          notationMode={notationMode}
                          accentColor={palette.accent}
                          crossOutPart={revealed && isMistake ? st.expr : undefined}
                          crossActive={revealed && isMistake}
                          fontSizePx={40}
                          maxWidthPx={450}
                          color={revealed && isMistake ? palette.accent : palette.ink}
                          displayMode={false}
                        />
                      </div>
                      <div
                        dir="rtl"
                        style={{
                          fontSize: "28px",
                          color: revealed && isMistake ? palette.accent : palette.muted,
                          fontFamily: "var(--font-sans)",
                          maxWidth: "350px",
                        }}
                        className="font-bold text-right shrink-0"
                      >
                        {revealed && isMistake ? "✗ هنا الخطأ!" : st.note}
                      </div>
                    </div>
                  );
                })}

                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY - 95 + Math.max(1, steps.length) * 160}px`,
                  }}
                  className="flex justify-center"
                >
                  {revealed && slide.visualData?.correctionText ? (
                    <StagePill
                      text={slide.visualData.correctionText}
                      bgColor={palette.accent}
                      textColor="#FFFFFF"
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor="#FFFFFF"
                    />
                  ) : !revealed ? (
                    <StagePill
                      text={`اكتشف الخطأ خلال ${secLeft}...`}
                      bgColor={palette.cardBg}
                      textColor={palette.ink}
                      borderColor={palette.cardBorder}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  ) : null}
                </div>
              </>
            );
          })()}

          {slide.layout === "split_compare" && (() => {
            const vd = slide.visualData || {};
            const tradLines = vd.traditionalLines || ["الخطوة 1...", "الخطوة 2...", "الخطوة 3..."];
            const shortcut = vd.shortcutLine || slide.mainExpression;
            const smartEnter = easeOutBack(Math.max(0, Math.min(1, (slideElapsedSec - 0.4) / 0.5)));

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    right: "88px",
                    top: `${stageCenterY - 350}px`,
                    height: "310px",
                    backgroundColor: palette.cardBg,
                    border: `2px solid ${palette.cardBorder}`,
                    borderRadius: "28px",
                    padding: "28px 40px",
                  }}
                  className="flex flex-col justify-between"
                >
                  <div
                    dir="rtl"
                    style={{
                      fontSize: "30px",
                      color: palette.muted,
                      fontFamily: "var(--font-display)",
                    }}
                    className="font-bold text-right"
                  >
                    {vd.traditionalLabel || "الطريقة التقليدية"}
                  </div>
                  <div className="flex-1 flex flex-col items-center justify-center gap-2">
                    {tradLines.slice(0, 4).map((ln, idx) => (
                      <KatexMath
                        key={idx}
                        expr={ln}
                        notationMode={notationMode}
                        fontSizePx={38}
                        maxWidthPx={780}
                        color={palette.muted}
                        displayMode={false}
                      />
                    ))}
                  </div>
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: "88px",
                    right: "88px",
                    top: `${stageCenterY + 10}px`,
                    height: "260px",
                    backgroundColor: palette.accentSoft,
                    border: `3.5px solid ${palette.accent}`,
                    borderRadius: "28px",
                    padding: "28px 40px",
                    opacity: smartEnter,
                    transform: `scale(${0.92 + 0.08 * smartEnter})`,
                  }}
                  className="flex flex-col justify-between"
                >
                  <div
                    dir="rtl"
                    style={{
                      fontSize: "34px",
                      color: palette.accent,
                      fontFamily: "var(--font-display)",
                    }}
                    className="font-extrabold text-right"
                  >
                    {vd.shortcutLabel || "الطريقة الذهنية السريعة"}
                  </div>
                  <div className="flex-1 flex items-center justify-center">
                    <KatexMath
                      expr={shortcut}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={54}
                      maxWidthPx={800}
                      color={palette.ink}
                    />
                  </div>
                </div>

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 315}px`,
                      opacity: smartEnter,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.badgeBg}
                      textColor={palette.badgeText}
                      fontSize={36}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}

          {slide.layout === "challenge_outro" && (() => {
            const countdownSec = 3;
            const rem = Math.max(0, countdownSec - slideElapsedSec);
            const arcFrac = Math.min(1, slideElapsedSec / countdownSec);
            const r = 56;
            const circ = 2 * Math.PI * r;
            const ringY = stageCenterY - 260;

            return (
              <>
                <svg width="1080" height="1920" className="absolute inset-0">
                  <circle
                    cx={540}
                    cy={ringY}
                    r={r}
                    fill="none"
                    stroke={palette.cardBorder}
                    strokeWidth={10}
                  />
                  <circle
                    cx={540}
                    cy={ringY}
                    r={r}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={circ * arcFrac}
                    transform={`rotate(-90 540 ${ringY})`}
                  />
                  <RadialTicksSvg
                    cx={540}
                    cy={stageCenterY - 20}
                    innerR={230}
                    outerR={280}
                    count={28}
                    rotationRad={slideElapsedSec * 0.4}
                    color={palette.accent}
                    opacity={0.5 * enter}
                  />
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: "484px",
                    top: `${ringY - 56}px`,
                    width: "112px",
                    height: "112px",
                    fontSize: "44px",
                    color: palette.ink,
                    fontFamily: "var(--font-mono)",
                  }}
                  className="flex items-center justify-center font-extrabold"
                >
                  {rem > 0.1 ? String(Math.ceil(rem)) : "!"}
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: "80px",
                    right: "80px",
                    top: `${stageCenterY - 190}px`,
                    height: "340px",
                    transform: `scale(${0.9 + 0.1 * pop})`,
                  }}
                  className="flex items-center justify-center"
                >
                  <KatexMath
                    expr={slide.mainExpression}
                    notationMode={notationMode}
                    accentPart={slide.accentPart || "?"}
                    accentColor={palette.accent}
                    fontSizePx={110}
                    maxWidthPx={900}
                    color={palette.ink}
                  />
                </div>

                {slide.secondaryExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 135}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.secondaryExpression}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                      fontSizePx={42}
                      maxWidthPx={880}
                      color={palette.muted}
                    />
                  </div>
                )}

                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: `${stageCenterY + 285}px`,
                  }}
                  className="flex justify-center"
                >
                  <StagePill
                    text={slide.badgeText || "اكتب الإجابة بالتعليقات"}
                    bgColor={palette.badgeBg}
                    textColor={palette.badgeText}
                    fontSize={36}
                    notationMode={notationMode}
                    accentColor={palette.accent}
                  />
                </div>
              </>
            );
          })()}

          {slide.layout === "animated_diagram" && (() => {
            const board = { x: 140, y: stageCenterY - 360, w: 800, h: 560 };
            const frame = computeAnimatedDiagramFrame(slide.visualData?.animatedDiagram, progress, board);
            const resolveDiagramColor = (role: DiagramColorRole) => {
              if (role === "secondary") return palette.secondaryAccent;
              if (role === "muted") return palette.muted;
              if (role === "ink") return palette.ink;
              return palette.accent;
            };
            const clipId = `diag-board-clip-${slide.id}`;

            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: `${board.x}px`,
                    top: `${board.y}px`,
                    width: `${board.w}px`,
                    height: `${board.h}px`,
                    backgroundColor: palette.cardBg,
                    border: `2.5px solid ${palette.cardBorder}`,
                    borderRadius: "28px",
                  }}
                />

                <svg width="1080" height="1920" className="absolute inset-0">
                  <defs>
                    <clipPath id={clipId}>
                      <rect x={board.x} y={board.y} width={board.w} height={board.h} rx={28} ry={28} />
                    </clipPath>
                  </defs>

                  <g clipPath={`url(#${clipId})`}>
                    {/* Grid */}
                    {frame.showGrid && (
                      <g opacity={0.14}>
                        {frame.gridX.map((gx, idx) => (
                          <line
                            key={`gx-${idx}`}
                            x1={gx}
                            y1={board.y}
                            x2={gx}
                            y2={board.y + board.h}
                            stroke={palette.muted}
                            strokeWidth={1.5}
                          />
                        ))}
                        {frame.gridY.map((gy, idx) => (
                          <line
                            key={`gy-${idx}`}
                            x1={board.x}
                            y1={gy}
                            x2={board.x + board.w}
                            y2={gy}
                            stroke={palette.muted}
                            strokeWidth={1.5}
                          />
                        ))}
                      </g>
                    )}

                    {/* Coordinate Axes + Ticks */}
                    {frame.showAxes && (
                      <g>
                        <line
                          x1={board.x}
                          y1={frame.originPx.y}
                          x2={board.x + board.w}
                          y2={frame.originPx.y}
                          stroke={palette.muted}
                          strokeWidth={2.5}
                        />
                        <line
                          x1={frame.originPx.x}
                          y1={board.y}
                          x2={frame.originPx.x}
                          y2={board.y + board.h}
                          stroke={palette.muted}
                          strokeWidth={2.5}
                        />
                        {frame.xTicks.map((t, i) => (
                          <g key={`xt-${i}`}>
                            <line
                              x1={t.px}
                              y1={frame.originPx.y - 6}
                              x2={t.px}
                              y2={frame.originPx.y + 6}
                              stroke={palette.muted}
                              strokeWidth={2}
                            />
                            <text
                              x={t.px}
                              y={Math.min(board.y + board.h - 14, frame.originPx.y + 24)}
                              textAnchor="middle"
                              fill={palette.muted}
                              fontSize="18"
                              fontFamily="var(--font-mono)"
                              fontWeight="600"
                            >
                              {t.label}
                            </text>
                          </g>
                        ))}
                        {frame.yTicks.map((t, i) => (
                          <g key={`yt-${i}`}>
                            <line
                              x1={frame.originPx.x - 6}
                              y1={t.py}
                              x2={frame.originPx.x + 6}
                              y2={t.py}
                              stroke={palette.muted}
                              strokeWidth={2}
                            />
                            <text
                              x={Math.max(board.x + 28, frame.originPx.x - 14)}
                              y={t.py + 6}
                              textAnchor="end"
                              fill={palette.muted}
                              fontSize="18"
                              fontFamily="var(--font-mono)"
                              fontWeight="600"
                            >
                              {t.label}
                            </text>
                          </g>
                        ))}
                      </g>
                    )}

                    {/* Animated Function Curves & Tracer Dots */}
                    {frame.curves.map((curve, cIdx) => {
                      const col = resolveDiagramColor(curve.color);
                      return (
                        <g key={`curve-${cIdx}`}>
                          {curve.segments.map((seg, sIdx) => {
                            const d = seg
                              .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                              .join(" ");
                            return (
                              <path
                                key={sIdx}
                                d={d}
                                fill="none"
                                stroke={col}
                                strokeWidth={5.5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            );
                          })}

                          {curve.label && curve.labelPos && (
                            <g>
                              <rect
                                x={curve.labelPos.x - 56}
                                y={curve.labelPos.y - 18}
                                width={112}
                                height={32}
                                rx={10}
                                fill={palette.cardBg}
                                fillOpacity={0.9}
                                stroke={col}
                                strokeWidth={2}
                              />
                              <text
                                x={curve.labelPos.x}
                                y={curve.labelPos.y + 5}
                                textAnchor="middle"
                                fill={col}
                                fontSize="22"
                                fontFamily="var(--font-mono)"
                                fontWeight="700"
                              >
                                {curve.label}
                              </text>
                            </g>
                          )}

                          {curve.dot && (() => {
                            const d = curve.dot;
                            const pillX = Math.max(board.x + 84, Math.min(board.x + board.w - 84, d.x));
                            const pillY = d.y - 34 < board.y + 24 ? d.y + 34 : d.y - 34;
                            return (
                              <g>
                                <line
                                  x1={d.x}
                                  y1={d.y}
                                  x2={d.x}
                                  y2={d.axisY}
                                  stroke={col}
                                  strokeWidth={2}
                                  strokeDasharray="8 6"
                                  opacity={0.6}
                                />
                                <line
                                  x1={d.x}
                                  y1={d.y}
                                  x2={d.axisX}
                                  y2={d.y}
                                  stroke={col}
                                  strokeWidth={2}
                                  strokeDasharray="8 6"
                                  opacity={0.6}
                                />
                                <circle cx={d.x} cy={d.y} r={16} fill={col} opacity={0.22} />
                                <circle cx={d.x} cy={d.y} r={8.5} fill={col} />
                                <circle cx={d.x} cy={d.y} r={3.5} fill="#FFFFFF" />
                                <rect
                                  x={pillX - 66}
                                  y={pillY - 17}
                                  width={132}
                                  height={34}
                                  rx={17}
                                  fill={col}
                                />
                                <text
                                  x={pillX}
                                  y={pillY + 6}
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="20"
                                  fontFamily="var(--font-mono)"
                                  fontWeight="700"
                                >
                                  ({d.mathX}, {d.mathY})
                                </text>
                              </g>
                            );
                          })()}
                        </g>
                      );
                    })}

                    {/* Animated Geometric Shapes */}
                    {frame.shapes.map((sh, idx) => {
                      if (sh.alpha <= 0.01) return null;
                      const col = resolveDiagramColor(sh.color);
                      const dashAttr = sh.dashed ? "10 8" : undefined;
                      let labelPos: { x: number; y: number } | null = null;

                      let shapeEl: React.ReactNode = null;
                      if (sh.kind === "line" || sh.kind === "arrow") {
                        const ex = sh.px + (sh.px2 - sh.px) * sh.drawFraction;
                        const ey = sh.py + (sh.py2 - sh.py) * sh.drawFraction;
                        const angle = Math.atan2(sh.py2 - sh.py, sh.px2 - sh.px);
                        const headLen = 18;
                        const ax1 = ex - headLen * Math.cos(angle - Math.PI / 6);
                        const ay1 = ey - headLen * Math.sin(angle - Math.PI / 6);
                        const ax2 = ex - headLen * Math.cos(angle + Math.PI / 6);
                        const ay2 = ey - headLen * Math.sin(angle + Math.PI / 6);
                        labelPos = { x: (sh.px + ex) / 2, y: (sh.py + ey) / 2 - 18 };
                        shapeEl = (
                          <g>
                            <line
                              x1={sh.px}
                              y1={sh.py}
                              x2={ex}
                              y2={ey}
                              stroke={col}
                              strokeWidth={5}
                              strokeLinecap="round"
                              strokeDasharray={dashAttr}
                            />
                            {sh.kind === "arrow" && sh.drawFraction > 0.12 && (
                              <path
                                d={`M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)} L ${ax2.toFixed(1)} ${ay2.toFixed(1)}`}
                                fill="none"
                                stroke={col}
                                strokeWidth={5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            )}
                          </g>
                        );
                      } else if (sh.kind === "circle") {
                        labelPos = { x: sh.px, y: sh.py - sh.ry - 16 };
                        shapeEl = (
                          <g>
                            {sh.fill && (
                              <ellipse
                                cx={sh.px}
                                cy={sh.py}
                                rx={sh.rx}
                                ry={sh.ry}
                                fill={col}
                                fillOpacity={sh.fillOpacity * sh.drawFraction}
                              />
                            )}
                            <ellipse
                              cx={sh.px}
                              cy={sh.py}
                              rx={sh.rx}
                              ry={sh.ry}
                              fill="none"
                              stroke={col}
                              strokeWidth={4.5}
                              strokeDasharray={sh.drawFraction < 0.999 ? "1" : dashAttr}
                              pathLength={sh.drawFraction < 0.999 ? 1 : undefined}
                              strokeDashoffset={sh.drawFraction < 0.999 ? 1 - sh.drawFraction : undefined}
                            />
                          </g>
                        );
                      } else if (sh.kind === "arc") {
                        const sx = sh.px + sh.rx * Math.cos(sh.startAngleRad);
                        const sy = sh.py + sh.ry * Math.sin(sh.startAngleRad);
                        const ex = sh.px + sh.rx * Math.cos(sh.endAngleRad);
                        const ey = sh.py + sh.ry * Math.sin(sh.endAngleRad);
                        const deltaRad = sh.startAngleRad - sh.endAngleRad;
                        const largeArc = Math.abs(deltaRad) > Math.PI ? 1 : 0;
                        const sweep = deltaRad >= 0 ? 0 : 1;
                        const midAngle = (sh.startAngleRad + sh.endAngleRad) / 2;
                        labelPos = {
                          x: sh.px + (sh.rx + 28) * Math.cos(midAngle),
                          y: sh.py + (sh.ry + 28) * Math.sin(midAngle),
                        };
                        const arcPath = `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${sh.rx.toFixed(1)} ${sh.ry.toFixed(1)} 0 ${largeArc} ${sweep} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
                        const sectorPath = `M ${sh.px.toFixed(1)} ${sh.py.toFixed(1)} L ${sx.toFixed(1)} ${sy.toFixed(1)} A ${sh.rx.toFixed(1)} ${sh.ry.toFixed(1)} 0 ${largeArc} ${sweep} ${ex.toFixed(1)} ${ey.toFixed(1)} Z`;
                        shapeEl = (
                          <g>
                            {sh.fill && (
                              <path
                                d={sectorPath}
                                fill={col}
                                fillOpacity={sh.fillOpacity}
                              />
                            )}
                            <path
                              d={arcPath}
                              fill="none"
                              stroke={col}
                              strokeWidth={4.5}
                              strokeLinecap="round"
                              strokeDasharray={dashAttr}
                            />
                          </g>
                        );
                      } else if (sh.kind === "rect") {
                        const rotDeg = (sh.rotationRad * 180) / Math.PI;
                        labelPos = { x: sh.px, y: sh.py };
                        shapeEl = (
                          <rect
                            x={sh.px - sh.widthPx / 2}
                            y={sh.py - sh.heightPx / 2}
                            width={sh.widthPx}
                            height={sh.heightPx}
                            rx={10}
                            fill={sh.fill ? col : "none"}
                            fillOpacity={sh.fill ? sh.fillOpacity : 0}
                            stroke={col}
                            strokeWidth={4.5}
                            strokeDasharray={dashAttr}
                            transform={`rotate(${rotDeg} ${sh.px} ${sh.py})`}
                          />
                        );
                      } else if (sh.kind === "polygon" && sh.pointsPx.length >= 2) {
                        const ptsAttr = sh.pointsPx.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
                        const cxPoly = sh.pointsPx.reduce((s, p) => s + p.x, 0) / sh.pointsPx.length;
                        const cyPoly = sh.pointsPx.reduce((s, p) => s + p.y, 0) / sh.pointsPx.length;
                        labelPos = { x: cxPoly, y: cyPoly };
                        shapeEl = (
                          <polygon
                            points={ptsAttr}
                            fill={sh.fill ? col : "none"}
                            fillOpacity={sh.fill ? sh.fillOpacity * sh.drawFraction : 0}
                            stroke={col}
                            strokeWidth={4.5}
                            strokeLinejoin="round"
                            strokeDasharray={sh.drawFraction < 0.999 ? "1" : dashAttr}
                            pathLength={sh.drawFraction < 0.999 ? 1 : undefined}
                            strokeDashoffset={sh.drawFraction < 0.999 ? 1 - sh.drawFraction : undefined}
                          />
                        );
                      } else if (sh.kind === "point") {
                        labelPos = { x: sh.px + 22, y: sh.py - 18 };
                        shapeEl = (
                          <g>
                            <circle cx={sh.px} cy={sh.py} r={16} fill={col} opacity={0.22} />
                            <circle cx={sh.px} cy={sh.py} r={8} fill={col} />
                            <circle cx={sh.px} cy={sh.py} r={3} fill="#FFFFFF" />
                          </g>
                        );
                      }

                      return (
                        <g key={`sh-${idx}`} opacity={sh.alpha}>
                          {shapeEl}
                          {sh.label && labelPos && (
                            <g>
                              <rect
                                x={labelPos.x - 24}
                                y={labelPos.y - 16}
                                width={48}
                                height={30}
                                rx={8}
                                fill={palette.cardBg}
                                fillOpacity={0.85}
                              />
                              <text
                                x={labelPos.x}
                                y={labelPos.y + 6}
                                textAnchor="middle"
                                fill={col}
                                fontSize="24"
                                fontFamily="var(--font-mono)"
                                fontWeight="700"
                              >
                                {sh.label}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </g>
                </svg>

                {slide.mainExpression && (
                  <div
                    style={{
                      position: "absolute",
                      left: "80px",
                      right: "80px",
                      top: `${stageCenterY + 215}px`,
                      height: "110px",
                    }}
                    className="flex items-center justify-center"
                  >
                    <KatexMath
                      expr={slide.mainExpression}
                      notationMode={notationMode}
                      accentPart={slide.accentPart}
                      accentColor={palette.accent}
                      fontSizePx={54}
                      maxWidthPx={860}
                      color={palette.ink}
                    />
                  </div>
                )}

                {slide.badgeText && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${stageCenterY + 330}px`,
                    }}
                    className="flex justify-center"
                  >
                    <StagePill
                      text={slide.badgeText}
                      bgColor={palette.accentSoft}
                      textColor={palette.accent}
                      borderColor={palette.accent}
                      fontSize={34}
                      notationMode={notationMode}
                      accentColor={palette.accent}
                    />
                  </div>
                )}
              </>
            );
          })()}
        </div>
        </div>

        {/* Floating Callout / Pointer Annotation */}
        {slide.callout?.enabled && (slide.callout.text.trim() || slide.callout.style === "ring") && (() => {
          const c = slide.callout;
          const cx = (Math.max(10, Math.min(90, c.xPct)) / 100) * spec.width;
          const cy = (Math.max(15, Math.min(85, c.yPct)) / 100) * spec.height;
          const callPop = easeOutBack(Math.min(1, Math.max(0, slideElapsedSec - 0.2) / 0.45));
          const bob = Math.sin(slideElapsedSec * 3.5) * 6;
          return (
            <div
              dir="rtl"
              style={{
                position: "absolute",
                left: `${cx}px`,
                top: `${cy + bob}px`,
                transform: `translate(-50%, -50%) scale(${0.65 + 0.35 * callPop})`,
                opacity: Math.min(1, callPop),
                zIndex: 22,
              }}
              className="pointer-events-none flex flex-col items-center gap-2"
            >
              {c.style === "arrow_up" && (
                <svg width="36" height="30" viewBox="0 0 36 30" className="shrink-0">
                  <path
                    d="M18 3 L31 18 L23 18 L23 28 L13 28 L13 18 L5 18 Z"
                    fill={palette.accent}
                  />
                </svg>
              )}

              {c.style === "ring" && (
                <div
                  style={{
                    width: "120px",
                    height: "120px",
                    borderRadius: "9999px",
                    border: `5px dashed ${palette.accent}`,
                    backgroundColor: palette.accentSoft,
                  }}
                />
              )}

              {c.text.trim() && (
                <div
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.badgeText,
                    fontFamily: "var(--font-display)",
                    fontSize: "28px",
                    padding: "10px 26px",
                    borderRadius: "9999px",
                    boxShadow: "0 10px 26px rgba(0,0,0,0.22)",
                    whiteSpace: "nowrap",
                  }}
                  className="font-extrabold"
                >
                  {c.text}
                </div>
              )}

              {c.style === "arrow_down" && (
                <svg width="36" height="30" viewBox="0 0 36 30" className="shrink-0">
                  <path
                    d="M18 27 L31 12 L23 12 L23 2 L13 2 L13 12 L5 12 Z"
                    fill={palette.accent}
                  />
                </svg>
              )}
            </div>
          );
        })()}

        {/* Synchronized Word-by-Word Arabic Captions (Optional) */}
        {overlay.showCaptions && !slide.hideCaption && visibleWords.length > 0 && (
          <div
            dir="rtl"
            style={{
              position: "absolute",
              left: `${spec.captionMarginX}px`,
              right: `${spec.captionMarginX}px`,
              top: `${spec.captionTopPx}px`,
              minHeight: "100px",
              fontSize: `${spec.captionFontSize}px`,
              fontFamily: "var(--font-sans)",
              lineHeight: 1.45,
            }}
            className="flex flex-wrap items-center justify-center gap-x-[18px] gap-y-[8px] font-bold text-center"
          >
            {visibleWords.map((w, i) => {
              const isCurrent = i === localActive;
              const isPast = i < localActive;
              return (
                <span
                  key={`${windowStart}-${i}`}
                  style={{
                    color: isCurrent ? "#FFFFFF" : palette.muted,
                    backgroundColor: isCurrent ? palette.accent : "transparent",
                    padding: isCurrent ? "4px 18px" : "4px 2px",
                    borderRadius: "14px",
                    opacity: isCurrent ? 1 : isPast ? 0.85 : 0.45,
                    transform: isCurrent ? "scale(1.06)" : "scale(1)",
                    transition: "transform 120ms ease-out",
                  }}
                >
                  {w}
                </span>
              );
            })}
          </div>
        )}

        {/* Thin Bottom Overall Progress Bar (Optional) */}
        {overlay.showProgressBar && (
          <div
            style={{
              position: "absolute",
              left: `${spec.progressMarginX}px`,
              right: `${spec.progressMarginX}px`,
              top: `${spec.progressY}px`,
              height: "6px",
              backgroundColor: palette.cardBorder,
            }}
          >
            <div
              style={{
                width: `${overallProgress * 100}%`,
                height: "100%",
                backgroundColor: palette.accent,
              }}
            />
          </div>
        )}

        {/* Customizable Animated & Draggable Brand Logo Overlay */}
        {showAnyLogo && (
          <div
            onPointerDown={handleLogoPointerDown}
            onPointerMove={handleLogoPointerMove}
            onPointerUp={handleLogoPointerUp}
            onPointerCancel={handleLogoPointerUp}
            title={onDragLogo ? "اسحب لتحريك الشعار في أي مكان على الفيديو" : undefined}
            style={{
              position: "absolute",
              left: `${logoPlacement.anchorX}px`,
              top: `${logoPlacement.anchorY}px`,
              transform: `translate(${logoTranslateX}, -50%) scale(${logoPlacement.scale}) rotate(${logoPlacement.rotationRad}rad)`,
              transformOrigin:
                logoPlacement.align === "left"
                  ? "left center"
                  : logoPlacement.align === "right"
                    ? "right center"
                    : "center center",
              opacity: logoPlacement.opacity,
              zIndex: 25,
              cursor: onDragLogo ? "grab" : "default",
              touchAction: onDragLogo ? "none" : "auto",
              ...backdropStyle,
            }}
            className={`flex items-center ${
              isVerticalLogo ? "flex-col gap-[10px] text-center" : "flex-row gap-[16px]"
            }`}
          >
            {logoCfg.showImage && (
              <div
                style={{
                  width: logoCfg.shape === "free" && brand.avatarDataUrl ? "auto" : "64px",
                  height: "64px",
                  maxWidth: "150px",
                  backgroundColor:
                    logoCfg.shape === "free" && brand.avatarDataUrl ? "transparent" : logoBadgeColor,
                  borderRadius: logoBorderRadius,
                }}
                className="overflow-hidden flex items-center justify-center shrink-0"
              >
                {brand.avatarDataUrl ? (
                  <img
                    src={brand.avatarDataUrl}
                    alt={brand.channelName}
                    draggable={false}
                    className={
                      logoCfg.shape === "free"
                        ? "h-full w-auto max-w-[150px] object-contain"
                        : "w-full h-full object-cover"
                    }
                  />
                ) : (
                  <span
                    style={{ fontSize: "24px", fontFamily: "var(--font-mono)" }}
                    className="font-bold text-white px-2"
                  >
                    {(brand.avatarText || "AT").slice(0, 3).toUpperCase()}
                  </span>
                )}
              </div>
            )}

            {logoCfg.showName && (brand.channelName || logoCfg.subtitle) && (
              <div
                dir="auto"
                className={`flex flex-col ${isVerticalLogo ? "items-center" : "items-start"} leading-tight`}
              >
                {brand.channelName && (
                  <span
                    style={{
                      fontSize: "32px",
                      color: logoTextColor,
                      fontFamily: "var(--font-display)",
                    }}
                    className="font-bold tracking-tight whitespace-nowrap"
                  >
                    {brand.channelName}
                  </span>
                )}
                {logoCfg.subtitle && (
                  <span
                    style={{
                      fontSize: "20px",
                      color: logoSubColor,
                      fontFamily: "var(--font-sans)",
                    }}
                    className="font-semibold whitespace-nowrap"
                  >
                    {logoCfg.subtitle}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
