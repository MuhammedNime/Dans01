import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  FlaskConical,
  Globe,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import { t } from "../engine/i18n";
import { solveGeometryConstruction } from "../engine/geometryEngine";
import type {
  BrandVisualStyle,
  MathSlide,
  MotionTemplateId,
  ProjectValidationReport,
  StudioEditorMode,
  StudioLanguage,
} from "../types";

export type DemoProjectId = "circumcenter" | "algebra" | "calculus" | "fractions" | "solid3d";

interface MathFactoryPanelProps {
  open: boolean;
  onClose: () => void;
  visualStyle: BrandVisualStyle;
  activeSlide?: MathSlide;
  validationReport: ProjectValidationReport | null;
  onUpdateVisualStyle: (patch: Partial<BrandVisualStyle>) => void;
  onLoadDemo: (demoId: DemoProjectId) => void;
  onRunValidation: () => void;
  onAutoFixAll: () => void;
  onSelectCase?: (caseId: string) => void;
  onUpdateVertex?: (nodeId: string, x: number, y: number) => void;
}

const TEMPLATE_OPTIONS: { id: MotionTemplateId; ar: string; en: string }[] = [
  { id: "interactive_whiteboard", ar: "سبورة تفاعلية", en: "Whiteboard" },
  { id: "engineering_notebook", ar: "دفتر هندسي", en: "Eng. Notebook" },
  { id: "modern_motion", ar: "موشن جرافيك عصري", en: "Modern Motion" },
  { id: "dark_board", ar: "سبورة داكنة", en: "Dark Board" },
  { id: "clean_white", ar: "خلفية بيضاء نظيفة", en: "Clean White" },
  { id: "math_lab", ar: "مختبر رياضيات", en: "Math Lab" },
  { id: "animated_cards", ar: "بطاقات متحركة", en: "Animated Cards" },
  { id: "cartoon_teacher", ar: "معلم كرتوني", en: "Cartoon Teacher" },
];

export function MathFactoryPanel({
  open,
  onClose,
  visualStyle,
  activeSlide,
  validationReport,
  onUpdateVisualStyle,
  onLoadDemo,
  onRunValidation,
  onAutoFixAll,
  onSelectCase,
  onUpdateVertex,
}: MathFactoryPanelProps) {
  if (!open) return null;

  const lang: StudioLanguage = visualStyle.studioLanguage === "en" ? "en" : "ar";
  const mode: StudioEditorMode = visualStyle.editorMode === "pro" ? "pro" : "auto";
  const gc = activeSlide?.layout === "geometry_construction" ? activeSlide.visualData?.geometryConstruction : undefined;
  const geoSolution = gc ? solveGeometryConstruction(gc) : null;
  const teacher = visualStyle.teacherCharacter || { enabled: false, style: "engineer" as const, position: "bottom_left" as const };

  return (
    <div
      dir={lang === "en" ? "ltr" : "rtl"}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-sky-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              {t(lang, "appName")} — {t(lang, "geometryInspector")}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateVisualStyle({ studioLanguage: lang === "ar" ? "en" : "ar" })}
              className="flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-extrabold text-slate-700 hover:bg-slate-100"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{t(lang, "langToggle")}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switch: Auto vs Pro */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => onUpdateVisualStyle({ editorMode: "auto" })}
            className={`min-h-[42px] rounded-xl text-xs font-extrabold transition ${
              mode === "auto" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
            }`}
          >
            {t(lang, "modeAuto")}
          </button>
          <button
            type="button"
            onClick={() => onUpdateVisualStyle({ editorMode: "pro" })}
            className={`min-h-[42px] rounded-xl text-xs font-extrabold transition ${
              mode === "pro" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
            }`}
          >
            {t(lang, "modePro")}
          </button>
        </div>

        {/* Mandatory Verified Demos */}
        <section className="mb-4 rounded-2xl border border-sky-200 bg-sky-50/70 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-sky-900">
            <FlaskConical className="h-4 w-4" />
            <span>{t(lang, "demosTitle")}</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                onLoadDemo("circumcenter");
                onClose();
              }}
              className="sm:col-span-2 flex min-h-[46px] items-center justify-between rounded-xl bg-sky-600 px-3.5 py-2 text-start text-xs font-extrabold text-white shadow-sm hover:bg-sky-700"
            >
              <span>⭐ {t(lang, "demoCircumcenter")}</span>
              <PlayCircle className="h-4 w-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadDemo("algebra");
                onClose();
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-start text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              {t(lang, "demoAlgebra")}
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadDemo("calculus");
                onClose();
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-start text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              {t(lang, "demoCalculus")}
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadDemo("fractions");
                onClose();
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-start text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              {t(lang, "demoFractions")}
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadDemo("solid3d");
                onClose();
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-start text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              {t(lang, "demo3D")}
            </button>
          </div>
        </section>

        {/* Active Geometry Construction Controls */}
        {gc && (
          <section className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
            {gc.cases && gc.cases.length > 0 && (
              <>
                <div className="mb-2 text-xs font-extrabold text-emerald-900">
                  {t(lang, "triangleCases")}
                </div>
                <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {gc.cases.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectCase?.(c.id)}
                      className={`min-h-[40px] rounded-xl border px-2 text-xs font-bold transition ${
                        gc.activeCaseId === c.id
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50"
                      }`}
                    >
                      {lang === "en" ? c.labelEn || c.id : c.labelAr || c.id}
                    </button>
                  ))}
                </div>
              </>
            )}

            <p className="mb-2 text-[11px] font-bold text-emerald-800">
              {t(lang, "dragHint")}
            </p>

            {/* Live Editable Vertex Coordinates */}
            {onUpdateVertex && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {gc.nodes
                  .filter((n) => n.kind === "point" && n.draggable)
                  .map((n) => {
                    const activeCase = gc.cases?.find((c) => c.id === gc.activeCaseId);
                    const vx = activeCase?.vertices?.[n.id]?.x ?? n.x ?? 0;
                    const vy = activeCase?.vertices?.[n.id]?.y ?? n.y ?? 0;
                    return (
                      <div key={n.id} dir="ltr" className="flex items-center gap-1 rounded-xl border border-emerald-200 bg-white p-2 text-xs">
                        <span className="w-5 font-mono font-extrabold text-emerald-700">{n.label || n.id}</span>
                        <input
                          type="number"
                          step={0.2}
                          value={Number(vx.toFixed(1))}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val)) onUpdateVertex(n.id, val, vy);
                          }}
                          className="w-14 rounded border border-slate-200 px-1 py-0.5 font-mono text-[11px]"
                        />
                        <input
                          type="number"
                          step={0.2}
                          value={Number(vy.toFixed(1))}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val)) onUpdateVertex(n.id, vx, val);
                          }}
                          className="w-14 rounded border border-slate-200 px-1 py-0.5 font-mono text-[11px]"
                        />
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Live Computed Verification Metrics */}
            {geoSolution?.circumcenterCheck?.triangle && (
              <div dir="ltr" className="mt-2 rounded-xl bg-white p-2 font-mono text-[11px] font-bold text-slate-800">
                <div>
                  OA={geoSolution.circumcenterCheck.radiusA.toFixed(3)} • OB={geoSolution.circumcenterCheck.radiusB.toFixed(3)} • OC={geoSolution.circumcenterCheck.radiusC.toFixed(3)}
                </div>
                <div className="text-emerald-700">
                  max|ΔR|={geoSolution.circumcenterCheck.maxRadiusError.toExponential(1)} • dot(AB,d₁)={geoSolution.circumcenterCheck.dotPerpAB.toExponential(1)}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Motion Template Picker */}
        <section className="mb-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <span>{t(lang, "template")}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TEMPLATE_OPTIONS.map((tpl) => {
              const active = (visualStyle.motionTemplate || "modern_motion") === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onUpdateVisualStyle({ motionTemplate: tpl.id })}
                  className={`min-h-[40px] rounded-xl border px-2 text-[11px] font-bold transition ${
                    active
                      ? "border-sky-600 bg-sky-50 text-sky-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {lang === "en" ? tpl.en : tpl.ar}
                </button>
              );
            })}
          </div>
        </section>

        {/* Cartoon Teacher Character */}
        <section className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
            <UserCheck className="h-4 w-4 text-sky-600" />
            <span>{t(lang, "teacherAvatar")}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdateVisualStyle({
                  teacherCharacter: { ...teacher, enabled: !teacher.enabled },
                })
              }
              className={`min-h-[36px] rounded-lg px-3 text-[11px] font-bold ${
                teacher.enabled ? "bg-emerald-600 text-white" : "bg-white text-slate-600 border border-slate-200"
              }`}
            >
              {teacher.enabled ? (lang === "en" ? "On" : "مفعّل") : lang === "en" ? "Off" : "إيقاف"}
            </button>
            {teacher.enabled && (
              <>
                {(["scholar", "engineer", "friendly"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      onUpdateVisualStyle({
                        teacherCharacter: { ...teacher, style: st },
                      })
                    }
                    className={`min-h-[36px] rounded-lg border px-2 text-[11px] font-bold ${
                      teacher.style === st
                        ? "border-sky-600 bg-sky-100 text-sky-900"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </>
            )}
          </div>
        </section>

        {/* Independent Validation Panel */}
        <section className="mb-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>{t(lang, "runValidation")}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onAutoFixAll}
                className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-900"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>{t(lang, "autoFix")}</span>
              </button>
              <button
                type="button"
                onClick={onRunValidation}
                className="min-h-[36px] rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white"
              >
                {lang === "en" ? "Check Now" : "فحص الآن"}
              </button>
            </div>
          </div>

          {validationReport && (
            <div className="space-y-1.5">
              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ${
                  validationReport.ok
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-rose-100 text-rose-900"
                }`}
              >
                {validationReport.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {validationReport.ok
                    ? t(lang, "validationPassed")
                    : `${t(lang, "validationBlocked")} (${validationReport.errorCount})`}
                </span>
              </div>
              {validationReport.issues.slice(0, 6).map((iss) => (
                <div
                  key={iss.id}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
                >
                  <span className="font-bold text-slate-900">[{iss.slideTitle}] </span>
                  {lang === "en" ? iss.messageEn : iss.messageAr}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Honest Runtime Export Note */}
        <p className="rounded-xl bg-amber-50 p-2.5 text-[11px] font-medium text-amber-900">
          {t(lang, "exportLimitationNote")}
        </p>
      </div>
    </div>
  );
}
