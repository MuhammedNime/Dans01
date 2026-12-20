import type {
  MathProject,
  ProjectValidationIssue,
  ProjectValidationReport,
} from "../types";
import { validateGeometrySchemaIntegrity } from "./aiDirectorSchema";
import { verifyNumericEquation } from "./algebraEngine";
import {
  solveGeometryConstruction,
  verifyAdditionalGeometryRelationships,
} from "./geometryEngine";
import { validateSlide } from "./mathValidator";
import { auditFrameLayoutAndRtl, detectLessonContradictions } from "./mathIntegrityEngine";
import { getEffectiveSlideDuration } from "./slideTiming";

/**
 * Independent validation gate executed before export or on user request.
 * Blocks video export if unresolved mathematical or geometric errors exist.
 */
export function validateProjectForExport(project: MathProject): ProjectValidationReport {
  const issues: ProjectValidationIssue[] = [];
  const audioSettings = project.brand.audioSettings;

  if (!project.slides || project.slides.length === 0) {
    issues.push({
      id: "empty_project",
      slideIndex: -1,
      slideTitle: project.title || "المشروع",
      category: "asset",
      severity: "error",
      messageAr: "لا توجد مشاهد في المشروع لتصديرها.",
      messageEn: "Project has no slides to export.",
      blockingExport: true,
    });
  }

  project.slides.forEach((slide, idx) => {
    const title = slide.title || `المشهد ${idx + 1}`;

    // 1. Existing comprehensive slide validator
    const slideIssues = validateSlide(slide);
    slideIssues.forEach((si, siIdx) => {
      const isErr = si.severity === "error";
      const msg = si.message || "";
      issues.push({
        id: `s${idx}_v_${siIdx}`,
        slideIndex: idx,
        slideTitle: title,
        category: /زاوي|مثلث|دائرة|محيط|برهان|triangle|angle|circle|proof/i.test(msg)
          ? "geometry"
          : /صوت|سرد|تعليق|audio|narration/i.test(msg)
            ? "audio"
            : "math",
        severity: isErr ? "error" : "warning",
        messageAr: msg,
        messageEn: msg,
        autoFixable: Boolean(si.fixable),
        blockingExport: isErr,
      });
    });

    // 2. Deep computational geometry verification (never trusts preset badges)
    if (slide.layout === "geometry_construction" && slide.visualData?.geometryConstruction) {
      const gc = slide.visualData.geometryConstruction;
      const schemaCheck = validateGeometrySchemaIntegrity(gc);
      for (let sIdx = 0; sIdx < schemaCheck.errors.length; sIdx++) {
        issues.push({
          id: `s${idx}_geo_schema_${sIdx}`,
          slideIndex: idx,
          slideTitle: title,
          category: "geometry",
          severity: "error",
          messageAr: schemaCheck.errors[sIdx],
          messageEn: schemaCheck.errors[sIdx],
          autoFixable: true,
          blockingExport: true,
        });
      }
      const sol = solveGeometryConstruction(gc);
      for (let eIdx = 0; eIdx < sol.errors.length; eIdx++) {
        issues.push({
          id: `s${idx}_geo_${eIdx}`,
          slideIndex: idx,
          slideTitle: title,
          category: "geometry",
          severity: "error",
          messageAr: sol.errors[eIdx],
          messageEn: sol.errors[eIdx],
          autoFixable: false,
          blockingExport: true,
        });
      }
      const relErrors = verifyAdditionalGeometryRelationships(sol);
      for (let rIdx = 0; rIdx < relErrors.length; rIdx++) {
        issues.push({
          id: `s${idx}_geo_rel_${rIdx}`,
          slideIndex: idx,
          slideTitle: title,
          category: "geometry",
          severity: "error",
          messageAr: relErrors[rIdx],
          messageEn: relErrors[rIdx],
          autoFixable: false,
          blockingExport: true,
        });
      }
      if (gc.verificationTarget === "circumcenter" && sol.circumcenterCheck) {
        const chk = sol.circumcenterCheck;
        if (chk.maxRadiusError > 1e-4) {
          issues.push({
            id: `s${idx}_cc_radius`,
            slideIndex: idx,
            slideTitle: title,
            category: "geometry",
            severity: "error",
            messageAr: `خطأ في تساوي أنصاف أقطار الدائرة المحيطة: الفرق الأقصى = ${chk.maxRadiusError.toFixed(5)}`,
            messageEn: `Circumcircle radius mismatch: max diff = ${chk.maxRadiusError.toFixed(5)}`,
            blockingExport: true,
          });
        }
      }
    }

    // 3. Independent numeric equation verification (when plain LHS = RHS)
    const eqCandidates: string[] = [];
    if (slide.mainExpression && !slide.mainExpression.includes("\\")) {
      eqCandidates.push(slide.mainExpression);
    }
    if (slide.steps) {
      for (const st of slide.steps) {
        if (st.expr && !st.expr.includes("\\")) eqCandidates.push(st.expr);
      }
    }
    eqCandidates.forEach((eq, qIdx) => {
      const res = verifyNumericEquation(eq);
      if (!res.valid) {
        issues.push({
          id: `s${idx}_eq_${qIdx}`,
          slideIndex: idx,
          slideTitle: title,
          category: "algebra",
          severity: "error",
          messageAr: res.messageAr,
          messageEn: res.messageEn,
          blockingExport: true,
        });
      }
    });

    // 4. Audio-video duration sync verification
    if (audioSettings?.includeTts && slide.audioDurationSec && slide.audioDurationSec > 0) {
      const eff = getEffectiveSlideDuration(slide, audioSettings);
      if (eff + 0.25 < slide.audioDurationSec / (audioSettings.narrationSpeed || 1)) {
        issues.push({
          id: `s${idx}_sync`,
          slideIndex: idx,
          slideTitle: title,
          category: "audio",
          severity: "warning",
          messageAr: `مدة المشهد (${eff.toFixed(1)}ث) أقصر من مدة التعليق الصوتي (${slide.audioDurationSec.toFixed(1)}ث).`,
          messageEn: `Slide duration (${eff.toFixed(1)}s) is shorter than narration audio (${slide.audioDurationSec.toFixed(1)}s).`,
          autoFixable: true,
          blockingExport: false,
        });
      }
    }
  });

  // 5. Cross-slide contradiction checker (Question <-> Explanation <-> Final Answer <-> Geometry)
  const contradictionIssues = detectLessonContradictions(project);
  issues.push(...contradictionIssues);

  // 6. Frame clipping, geometry bounds containment, and RTL/LaTeX leak audit
  const layoutIssues = auditFrameLayoutAndRtl(project);
  issues.push(...layoutIssues);

  // Deduplicate by ID to keep validation reports crisp
  const seenIds = new Set<string>();
  const dedupedIssues: ProjectValidationIssue[] = [];
  for (const item of issues) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    dedupedIssues.push(item);
  }

  const errorCount = dedupedIssues.filter((i) => i.severity === "error").length;
  const warningCount = dedupedIssues.filter((i) => i.severity === "warning").length;
  const blocking = dedupedIssues.some((i) => i.blockingExport);

  return {
    ok: errorCount === 0,
    canExport: !blocking,
    errorCount,
    warningCount,
    issues: dedupedIssues,
    checkedAt: new Date().toISOString(),
  };
}
