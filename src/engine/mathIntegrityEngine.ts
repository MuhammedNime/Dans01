import type {
  GeometryConstructionData,
  GeoNode,
  MathProject,
  MathSlide,
  ProjectValidationIssue,
  VideoAspectRatio,
} from "../types.ts";
import {
  dist,
  dot,
  makeLineFromPoints,
  midpoint,
  normalizeVec,
  solveGeometryConstruction,
  type GeometrySolution,
  type Point2D,
} from "./geometryEngine.ts";
import { resolveLabelPlacements, type LabelCandidate } from "./layoutEngine.ts";

export type TriangleClass = "acute" | "right" | "obtuse";

export type CircumcenterLocation = "inside" | "on_hypotenuse" | "outside";

export interface UnifiedGeometrySnapshot {
  lineageId: string;
  triangleVertices?: { A: Point2D; B: Point2D; C: Point2D };
  triangleClass?: TriangleClass;
  circumcenterLocation?: CircumcenterLocation;
  nodesById: Record<string, GeoNode>;
}

/**
 * Classifies a triangle strictly from exact vertex coordinates using dot products.
 * Never guesses from titles or text keywords.
 */
export function classifyTriangleFromVertices(
  A: Point2D,
  B: Point2D,
  C: Point2D
): { kind: TriangleClass; location: CircumcenterLocation; obtuseOrRightVertex?: "A" | "B" | "C" } | null {
  const ab = { x: B.x - A.x, y: B.y - A.y };
  const ac = { x: C.x - A.x, y: C.y - A.y };
  const ba = { x: A.x - B.x, y: A.y - B.y };
  const bc = { x: C.x - B.x, y: C.y - B.y };
  const ca = { x: A.x - C.x, y: A.y - C.y };
  const cb = { x: B.x - C.x, y: B.y - C.y };

  const nAB = normalizeVec(ab);
  const nAC = normalizeVec(ac);
  const nBA = normalizeVec(ba);
  const nBC = normalizeVec(bc);
  const nCA = normalizeVec(ca);
  const nCB = normalizeVec(cb);
  if (!nAB || !nAC || !nBA || !nBC || !nCA || !nCB) return null;

  const dA = dot(nAB, nAC);
  const dB = dot(nBA, nBC);
  const dC = dot(nCA, nCB);
  const tol = 1e-3;

  if (Math.abs(dA) <= tol) return { kind: "right", location: "on_hypotenuse", obtuseOrRightVertex: "A" };
  if (Math.abs(dB) <= tol) return { kind: "right", location: "on_hypotenuse", obtuseOrRightVertex: "B" };
  if (Math.abs(dC) <= tol) return { kind: "right", location: "on_hypotenuse", obtuseOrRightVertex: "C" };

  if (dA < -tol) return { kind: "obtuse", location: "outside", obtuseOrRightVertex: "A" };
  if (dB < -tol) return { kind: "obtuse", location: "outside", obtuseOrRightVertex: "B" };
  if (dC < -tol) return { kind: "obtuse", location: "outside", obtuseOrRightVertex: "C" };

  return { kind: "acute", location: "inside" };
}

/**
 * Computes tight isotropic world bounds enclosing all solved points and circles
 * with generous visual margin so NO vertex, label, or circumcircle ever clips off-frame!
 */
export function autoFitGeometryBounds(
  data: GeometryConstructionData,
  marginRatio = 0.2
): GeometryConstructionData {
  const sol = solveGeometryConstruction(data);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const ent of sol.entities.values()) {
    if (!ent.valid) continue;
    if (ent.point) {
      include(ent.point.x, ent.point.y);
    }
    if (ent.circle && Number.isFinite(ent.circle.radius) && ent.circle.radius > 0) {
      include(ent.circle.center.x - ent.circle.radius, ent.circle.center.y - ent.circle.radius);
      include(ent.circle.center.x + ent.circle.radius, ent.circle.center.y + ent.circle.radius);
    }
    if (ent.polygon) {
      for (const p of ent.polygon) include(p.x, p.y);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return data;
  }

  const spanX = Math.max(4, maxX - minX);
  const spanY = Math.max(4, maxY - minY);
  const padX = Math.max(1.2, spanX * marginRatio);
  const padY = Math.max(1.2, spanY * marginRatio);

  const fitMinX = Math.floor((minX - padX) * 10) / 10;
  const fitMaxX = Math.ceil((maxX + padX) * 10) / 10;
  const fitMinY = Math.floor((minY - padY) * 10) / 10;
  const fitMaxY = Math.ceil((maxY + padY) * 10) / 10;

  return {
    ...data,
    xMin: Math.min(data.xMin, fitMinX),
    xMax: Math.max(data.xMax, fitMaxX),
    yMin: Math.min(data.yMin, fitMinY),
    yMax: Math.max(data.yMax, fitMaxY),
  };
}

/**
 * Enforces cross-slide geometric state continuity:
 * - Consecutive `geometry_construction` slides belonging to the same case
 *   preserve exact vertex coordinates (A, B, C, etc.) and build cumulatively.
 * - Slides with distinct `activeCaseId` (e.g. `acute`, `right`, `obtuse`) stay cleanly independent.
 */
export function propagateProgressiveGeometry(slides: MathSlide[]): {
  slides: MathSlide[];
  continuityWarnings: string[];
} {
  const warnings: string[] = [];
  let prevModel: { caseId: string; nodes: Map<string, GeoNode>; slideIdx: number } | null = null;

  const nextSlides = slides.map((slide, idx) => {
    if (slide.layout !== "geometry_construction" || !slide.visualData?.geometryConstruction) {
      return slide;
    }
    const gc = slide.visualData.geometryConstruction;
    const caseId = gc.activeCaseId || "default";

    // Distinct case IDs (acute/right/obtuse) start a clean independent model
    if (!prevModel || prevModel.caseId !== caseId) {
      const nodeMap = new Map<string, GeoNode>();
      for (const n of gc.nodes) nodeMap.set(n.id, n);
      prevModel = { caseId, nodes: nodeMap, slideIdx: idx };
      const fitted = autoFitGeometryBounds(gc, 0.22);
      return {
        ...slide,
        visualData: { ...slide.visualData, geometryConstruction: fitted },
      };
    }

    // Same lineage: lock free vertex coordinates (A, B, C, ...) to exact previous values
    const curIds = new Set(gc.nodes.map((n) => n.id));
    const adjustedNodes = gc.nodes.map((n) => {
      const prevNode = prevModel!.nodes.get(n.id);
      if (prevNode && prevNode.kind === "point" && n.kind === "point" && prevNode.x !== undefined && prevNode.y !== undefined) {
        const nx = n.x ?? prevNode.x;
        const ny = n.y ?? prevNode.y;
        const drift = Math.hypot(nx - prevNode.x, ny - prevNode.y);
        if (drift > 1e-3) {
          warnings.push(
            `المشهد ${idx + 1}: تم توحيد إحداثيات النقطة ${n.id} تلقائياً مع المشهد ${prevModel!.slideIdx + 1} لمنع القفز الهندسي (انحراف ${drift.toFixed(2)}).`
          );
          return { ...n, x: prevNode.x, y: prevNode.y };
        }
      }
      return n;
    });

    // Preserve previous base elements if missing in a cumulative step (unless explicitly marked hideAt)
    const carriedNodes: GeoNode[] = [];
    for (const [prevId, prevNode] of prevModel.nodes.entries()) {
      if (!curIds.has(prevId)) {
        carriedNodes.push({
          ...prevNode,
          // Already shown in prior scene -> visible immediately in this cumulative scene
          animStart: 0,
          animEnd: 0.01,
        });
      }
    }

    const mergedNodes = [...carriedNodes, ...adjustedNodes];
    const nextNodeMap = new Map<string, GeoNode>();
    for (const n of mergedNodes) nextNodeMap.set(n.id, n);
    prevModel = { caseId, nodes: nextNodeMap, slideIdx: idx };

    const fitted = autoFitGeometryBounds({ ...gc, nodes: mergedNodes }, 0.22);
    return {
      ...slide,
      visualData: { ...slide.visualData, geometryConstruction: fitted },
    };
  });

  return { slides: nextSlides, continuityWarnings: warnings };
}

function pointToLineDistance(p: Point2D, line: { a: number; b: number; c: number }): number {
  const denom = Math.hypot(line.a, line.b) || 1;
  return Math.abs(line.a * p.x + line.b * p.y + line.c) / denom;
}

export interface TriangleLineAuditIssue {
  severity: "error" | "warn";
  code: string;
  messageAr: string;
  messageEn: string;
}

/**
 * Strictly disambiguates triangle cevians/lines mathematically:
 * - perp_bisector (العمود المنصف): passes through midpoint AND perpendicular to side (NOT required to hit opposite vertex!).
 * - median (المتوسط): passes through opposite vertex AND midpoint of opposite side.
 * - altitude (الارتفاع): passes through opposite vertex AND perpendicular to opposite side.
 * - angle_bisector (منصف الزاوية): passes through vertex AND forms equal angles with both adjacent sides.
 */
export function auditTriangleLineRoles(
  data: GeometryConstructionData,
  solution: GeometrySolution,
  narration = ""
): TriangleLineAuditIssue[] {
  const issues: TriangleLineAuditIssue[] = [];
  const tol = 1e-3;

  for (const ent of solution.entities.values()) {
    if (!ent.valid || !ent.line) continue;
    const { node, line } = ent;
    const refs = node.refs || [];

    if (node.kind === "perp_bisector" && refs.length >= 2) {
      const p1 = solution.entities.get(refs[0])?.point;
      const p2 = solution.entities.get(refs[1])?.point;
      if (p1 && p2) {
        const mid = midpoint(p1, p2);
        const midErr = pointToLineDistance(mid, line);
        const sideDir = normalizeVec({ x: p2.x - p1.x, y: p2.y - p1.y });
        const lineDir = normalizeVec({ x: -line.b, y: line.a });
        const perpErr = sideDir && lineDir ? Math.abs(dot(sideDir, lineDir)) : 0;

        if (midErr > tol) {
          issues.push({
            severity: "error",
            code: "PERP_BISECTOR_NOT_BISECTING",
            messageAr: `المستقيم "${node.label || node.id}" مُعرَّف كعمود منصف لـ ${refs[0]}${refs[1]} لكنه لا يمر بالمنتصف (خطأ ${midErr.toFixed(4)}). قد يكون خُلِط مع الارتفاع.`,
            messageEn: `Line "${node.label || node.id}" is declared as perp bisector of ${refs[0]}${refs[1]} but misses midpoint (err=${midErr.toFixed(4)}).`,
          });
        }
        if (perpErr > tol) {
          issues.push({
            severity: "error",
            code: "PERP_BISECTOR_NOT_PERP",
            messageAr: `المستقيم "${node.label || node.id}" مُعرَّف كعمود منصف لـ ${refs[0]}${refs[1]} لكنه ليس عمودياً (dot=${perpErr.toFixed(4)}). قد يكون خُلِط مع المتوسط.`,
            messageEn: `Line "${node.label || node.id}" is declared as perp bisector of ${refs[0]}${refs[1]} but is not perpendicular (dot=${perpErr.toFixed(4)}).`,
          });
        }
      }
    } else if (node.kind === "median" && refs.length >= 3) {
      // refs: [vertex, sideP1, sideP2]
      const v = solution.entities.get(refs[0])?.point;
      const p1 = solution.entities.get(refs[1])?.point;
      const p2 = solution.entities.get(refs[2])?.point;
      if (v && p1 && p2) {
        const mid = midpoint(p1, p2);
        const vErr = pointToLineDistance(v, line);
        const mErr = pointToLineDistance(mid, line);
        if (vErr > tol || mErr > tol) {
          issues.push({
            severity: "error",
            code: "INVALID_MEDIAN",
            messageAr: `المتوسط "${node.label || node.id}" يجب أن يمر بالرأس ${refs[0]} ومنتصف ${refs[1]}${refs[2]} بدقة.`,
            messageEn: `Median "${node.label || node.id}" must pass through vertex ${refs[0]} and midpoint of ${refs[1]}${refs[2]}.`,
          });
        }
      }
    } else if (node.kind === "altitude" && refs.length >= 3) {
      const v = solution.entities.get(refs[0])?.point;
      const p1 = solution.entities.get(refs[1])?.point;
      const p2 = solution.entities.get(refs[2])?.point;
      if (v && p1 && p2) {
        const vErr = pointToLineDistance(v, line);
        const sideDir = normalizeVec({ x: p2.x - p1.x, y: p2.y - p1.y });
        const lineDir = normalizeVec({ x: -line.b, y: line.a });
        const perpErr = sideDir && lineDir ? Math.abs(dot(sideDir, lineDir)) : 0;
        if (vErr > tol || perpErr > tol) {
          issues.push({
            severity: "error",
            code: "INVALID_ALTITUDE",
            messageAr: `الارتفاع "${node.label || node.id}" يجب أن يمر بالرأس ${refs[0]} ويكون عمودياً على الضلع ${refs[1]}${refs[2]}.`,
            messageEn: `Altitude "${node.label || node.id}" must pass through vertex ${refs[0]} perpendicular to ${refs[1]}${refs[2]}.`,
          });
        }
      }
    } else if (node.kind === "angle_bisector" && refs.length >= 3) {
      const pA = solution.entities.get(refs[0])?.point;
      const v = solution.entities.get(refs[1])?.point;
      const pB = solution.entities.get(refs[2])?.point;
      if (pA && v && pB) {
        const vErr = pointToLineDistance(v, line);
        const dA = normalizeVec({ x: pA.x - v.x, y: pA.y - v.y });
        const dB = normalizeVec({ x: pB.x - v.x, y: pB.y - v.y });
        const lineDir = normalizeVec({ x: -line.b, y: line.a });
        if (dA && dB && lineDir) {
          const angDiff = Math.abs(Math.abs(dot(dA, lineDir)) - Math.abs(dot(dB, lineDir)));
          if (vErr > tol || angDiff > 1e-2) {
            issues.push({
              severity: "error",
              code: "INVALID_ANGLE_BISECTOR",
              messageAr: `منصف الزاوية "${node.label || node.id}" لا يقسم الزاوية عند ${refs[1]} إلى زاويتين متساويتين.`,
              messageEn: `Angle bisector "${node.label || node.id}" does not split angle at ${refs[1]} equally.`,
            });
          }
        }
      }
    }
  }

  // Audit narration terminology against actual drawn construction type
  const hasPerpBisector = data.nodes.some((n) => n.kind === "perp_bisector");
  const hasMedian = data.nodes.some((n) => n.kind === "median");
  const hasAltitude = data.nodes.some((n) => n.kind === "altitude");
  const hasAngleBisector = data.nodes.some((n) => n.kind === "angle_bisector");
  const nText = (narration || "").replace(/[\u064B-\u065F]/g, "");

  if (hasPerpBisector && !hasMedian && /مركز\s*(?:ال)?ثقل|centroid/i.test(nText)) {
    issues.push({
      severity: "error",
      code: "ROLE_CONFUSION_CENTROID_VS_CIRCUMCENTER",
      messageAr: "تعارض مفاهيمي: الرسم يعرض أعمدة منصفة (مركز الدائرة المحيطة)، بينما الشرح يذكر مركز الثقل (تقاطع المتوسطات).",
      messageEn: "Concept mismatch: diagram shows perpendicular bisectors (circumcenter) while narration mentions centroid (medians).",
    });
  }
  if (hasPerpBisector && !hasAngleBisector && /منصف(?:ات)?\s*(?:ال)?زواي[ااه]|الدائر[ةه]\s*(?:ال)?داخل[ةه]|incenter/i.test(nText)) {
    issues.push({
      severity: "error",
      code: "ROLE_CONFUSION_INCENTER_VS_CIRCUMCENTER",
      messageAr: "تعارض مفاهيمي: الرسم يعرض الأعمدة المنصفة للأضلاع (الدائرة المحيطة)، بينما الشرح يذكر منصفات الزوايا (الدائرة الداخلة).",
      messageEn: "Concept mismatch: diagram shows perp bisectors (circumcircle) while narration mentions angle bisectors (incenter).",
    });
  }
  if (hasPerpBisector && !hasAltitude && /نقط[ةه]\s*تقاطع\s*(?:ال)?ارتفاعات|orthocenter/i.test(nText)) {
    issues.push({
      severity: "error",
      code: "ROLE_CONFUSION_ORTHOCENTER_VS_CIRCUMCENTER",
      messageAr: "تعارض مفاهيمي: الرسم يعرض الأعمدة المنصفة وليس ارتفاعات المثلث (ملتقى الارتفاعات).",
      messageEn: "Concept mismatch: diagram shows perp bisectors rather than triangle altitudes (orthocenter).",
    });
  }

  return issues;
}

/**
 * Cross-slide contradiction checker: Question <-> Explanation <-> Final Answer <-> Geometry!
 */
export function detectLessonContradictions(project: MathProject): ProjectValidationIssue[] {
  const issues: ProjectValidationIssue[] = [];
  const qa = project.questionAnalysis;

  project.slides.forEach((slide, idx) => {
    const title = slide.title || `المشهد ${idx + 1}`;
    const nText = (slide.narration || "").replace(/[\u064B-\u065F]/g, "");

    // 1. Circumcenter location claim vs REAL computed triangle geometry
    if (slide.layout === "geometry_construction" && slide.visualData?.geometryConstruction) {
      const gc = slide.visualData.geometryConstruction;
      const sol = solveGeometryConstruction(gc);
      const pA = sol.entities.get("A")?.point;
      const pB = sol.entities.get("B")?.point;
      const pC = sol.entities.get("C")?.point;

      if (gc.verificationTarget === "circumcenter" && pA && pB && pC) {
        const cls = classifyTriangleFromVertices(pA, pB, pC);
        if (cls) {
          const claimsInside = /(?:يقع|يكون|المركز)[^.،]{0,25}داخل\s*(?:ال)?مثلث/.test(nText) && !/خارج/.test(nText);
          const claimsOutside = /(?:يقع|يكون|المركز)[^.،]{0,25}خارج\s*(?:ال)?مثلث/.test(nText);
          const claimsHypotenuse = /منتصف\s*(?:ال)?وتر/.test(nText);

          // Avoid false positives on general intro/recap sentences comparing all 3 cases
          const mentionsMultiple =
            /(حاد.*قائم|قائم.*منفرج|حاد.*منفرج)/.test(nText);

          if (!mentionsMultiple) {
            if (claimsInside && cls.location !== "inside") {
              issues.push({
                id: `s${idx}_contra_inside`,
                slideIndex: idx,
                slideTitle: title,
                category: "geometry",
                severity: "error",
                messageAr: `تناقض مع الرسم: الشرح يقول إن المركز داخل المثلث، لكن المثلث المرسوم فعلياً (${cls.kind === "right" ? "قائم" : "منفرج"}).`,
                messageEn: `Contradiction: narration claims circumcenter is inside, but drawn triangle is ${cls.kind}.`,
                blockingExport: true,
              });
            }
            if (claimsOutside && cls.location !== "outside") {
              issues.push({
                id: `s${idx}_contra_outside`,
                slideIndex: idx,
                slideTitle: title,
                category: "geometry",
                severity: "error",
                messageAr: `تناقض مع الرسم: الشرح يقول إن المركز خارج المثلث، لكن المثلث المرسوم فعلياً (${cls.kind === "right" ? "قائم" : "حاد"}).`,
                messageEn: `Contradiction: narration claims circumcenter is outside, but drawn triangle is ${cls.kind}.`,
                blockingExport: true,
              });
            }
            if (claimsHypotenuse && cls.location !== "on_hypotenuse") {
              issues.push({
                id: `s${idx}_contra_hyp`,
                slideIndex: idx,
                slideTitle: title,
                category: "geometry",
                severity: "error",
                messageAr: `تناقض مع الرسم: الشرح يقول إن المركز على منتصف الوتر، لكن المثلث المرسوم ليس قائماً (${cls.kind}).`,
                messageEn: `Contradiction: narration claims circumcenter sits on hypotenuse midpoint, but triangle is ${cls.kind}.`,
                blockingExport: true,
              });
            }
          }

          // Check right triangle hypotenuse claim strictly matches actual right vertex
          if (cls.kind === "right" && cls.obtuseOrRightVertex) {
            const expectedHyp =
              cls.obtuseOrRightVertex === "A" ? "BC" : cls.obtuseOrRightVertex === "B" ? "AC" : "AB";
            const hypMatch = nText.match(/الوتر\s*([ABC]{2})/);
            if (hypMatch) {
              const claimed = hypMatch[1].split("").sort().join("");
              const actual = expectedHyp.split("").sort().join("");
              if (claimed !== actual) {
                issues.push({
                  id: `s${idx}_contra_hyp_name`,
                  slideIndex: idx,
                  slideTitle: title,
                  category: "geometry",
                  severity: "error",
                  messageAr: `تناقض في اسم الوتر: الشرح يسمي الوتر ${hypMatch[1]} بينما الزاوية القائمة عند الرأس ${cls.obtuseOrRightVertex} لذا الوتر الصحيح هو ${expectedHyp}.`,
                  messageEn: `Hypotenuse mismatch: narration names ${hypMatch[1]}, but right angle is at ${cls.obtuseOrRightVertex} so hypotenuse is ${expectedHyp}.`,
                  blockingExport: true,
                });
              }
            }
          }
        }
      }

      // Verify circumcenter line roles strictly
      const roleIssues = auditTriangleLineRoles(gc, sol, slide.narration);
      roleIssues.forEach((ri, rIdx) => {
        issues.push({
          id: `s${idx}_role_${rIdx}_${ri.code}`,
          slideIndex: idx,
          slideTitle: title,
          category: "geometry",
          severity: ri.severity === "error" ? "error" : "warning",
          messageAr: ri.messageAr,
          messageEn: ri.messageEn,
          blockingExport: ri.severity === "error",
        });
      });

      // Check isosceles false claim ("العمود المنصف يمر بالرأس")
      if (pA && pB && pC && /العمود\s*المنصف[^.،]{0,20}يمر\s*بالرأس\s*([ABC])/.test(nText)) {
        const m = nText.match(/العمود\s*المنصف[^.،]{0,20}يمر\s*بالرأس\s*([ABC])/);
        if (m) {
          const vName = m[1] as "A" | "B" | "C";
          const sides =
            vName === "A"
              ? [dist(pA, pB), dist(pA, pC)]
              : vName === "B"
                ? [dist(pB, pA), dist(pB, pC)]
                : [dist(pC, pA), dist(pC, pB)];
          if (Math.abs(sides[0] - sides[1]) > 0.05) {
            issues.push({
              id: `s${idx}_contra_isosceles`,
              slideIndex: idx,
              slideTitle: title,
              category: "geometry",
              severity: "error",
              messageAr: `خطأ هندسي: العمود المنصف للضلع المقابل لا يمر بالرأس ${vName} لأن المثلث ليس متساوي الساقين من ${vName}.`,
              messageEn: `Geometric error: perp bisector does not pass through vertex ${vName} in a non-isosceles triangle.`,
              blockingExport: true,
            });
          }
        }
      }
    }
  });

  // 2. Final Answer consistency against last solved assignment in algebra lessons
  if (qa?.exactFinalAnswer && !qa.exactFinalAnswer.includes("O") && !qa.exactFinalAnswer.includes("∩")) {
    const ansMatch = qa.exactFinalAnswer.replace(/\s+/g, "").match(/^([a-zA-Z])=(-?\d+(?:\.\d+)?)$/);
    if (ansMatch) {
      const varName = ansMatch[1].toLowerCase();
      const expectedVal = Number(ansMatch[2]);
      const lastSlide = project.slides[project.slides.length - 1];
      const allTailExprs = [
        lastSlide?.mainExpression || "",
        lastSlide?.secondaryExpression || "",
        ...(lastSlide?.steps || []).map((s) => s.expr),
      ];
      for (const expr of allTailExprs) {
        const m = expr.replace(/\s+/g, "").match(new RegExp(`^${varName}=(-?\\d+(?:\\.\\d+)?)$`, "i"));
        if (m) {
          const slideVal = Number(m[1]);
          if (Math.abs(slideVal - expectedVal) > 1e-2) {
            issues.push({
              id: "lesson_contra_final_answer",
              slideIndex: project.slides.length - 1,
              slideTitle: lastSlide?.title || "الخاتمة",
              category: "algebra",
              severity: "error",
              messageAr: `تناقض في الإجابة النهائية: تحليل السؤال يذكر ${varName}=${expectedVal} بينما المشهد الأخير يعرض ${varName}=${slideVal}.`,
              messageEn: `Final answer contradiction: analysis says ${varName}=${expectedVal}, final slide says ${varName}=${slideVal}.`,
              blockingExport: true,
            });
          }
        }
      }
    }
  }

  return issues;
}

function getAspectDimensions(ratio: VideoAspectRatio): { w: number; h: number } {
  switch (ratio) {
    case "16:9":
      return { w: 1920, h: 1080 };
    case "1:1":
      return { w: 1080, h: 1080 };
    case "4:5":
      return { w: 1080, h: 1350 };
    case "9:16":
    default:
      return { w: 1080, h: 1920 };
  }
}

/**
 * Quality Gate check for frame bounds, text clipping, RTL/LaTeX mixing,
 * and geometry viewport containment (independent of DOM/Canvas for headless Node testing!).
 */
export function auditFrameLayoutAndRtl(project: MathProject): ProjectValidationIssue[] {
  const issues: ProjectValidationIssue[] = [];
  const dims = getAspectDimensions(project.aspectRatio || "9:16");
  const isNarrow = dims.w <= 1080;

  project.slides.forEach((slide, idx) => {
    const title = slide.title || `المشهد ${idx + 1}`;

    // 1. Title & expression length safety against horizontal frame overflow
    const maxTitleLen = isNarrow ? 72 : 95;
    if ((slide.title || "").trim().length > maxTitleLen) {
      issues.push({
        id: `s${idx}_clip_title`,
        slideIndex: idx,
        slideTitle: title,
        category: "math",
        severity: "warning",
        messageAr: `عنوان المشهد طويل (${slide.title.trim().length} حرفاً) وقد يُقص خارج إطار الفيديو (${project.aspectRatio}).`,
        messageEn: `Slide title too long (${slide.title.trim().length} chars); risk of clipping on ${project.aspectRatio}.`,
        autoFixable: true,
        blockingExport: false,
      });
    }

    // 2. Raw LaTeX / Markdown fences leaking into Arabic RTL narration or badge
    if (/```|\$\$|\\begin\{|\\end\{/.test(slide.narration || "")) {
      issues.push({
        id: `s${idx}_rtl_latex_leak`,
        slideIndex: idx,
        slideTitle: title,
        category: "math",
        severity: "error",
        messageAr: "وجود رموز Markdown أو LaTeX خام داخل النص العربي المنطوق مما يفسد عرض RTL والنطق.",
        messageEn: "Raw Markdown or LaTeX block leaked into Arabic narration text.",
        autoFixable: true,
        blockingExport: true,
      });
    }

    // 3. Unbalanced \left / \right in expressions
    for (const expr of [slide.mainExpression || "", slide.secondaryExpression || ""]) {
      const lefts = (expr.match(/\\left\b/g) || []).length;
      const rights = (expr.match(/\\right\b/g) || []).length;
      if (lefts !== rights) {
        issues.push({
          id: `s${idx}_unbal_lr`,
          slideIndex: idx,
          slideTitle: title,
          category: "math",
          severity: "error",
          messageAr: `عدم توازن أقواس \\left / \\right داخل المعادلة "${expr.slice(0, 60)}".`,
          messageEn: `Unbalanced \\left / \\right delimiters in "${expr.slice(0, 60)}".`,
          blockingExport: true,
        });
      }
    }

    // 4. Geometry bounds containment & label collision check
    if (slide.layout === "geometry_construction" && slide.visualData?.geometryConstruction) {
      const gc = slide.visualData.geometryConstruction;
      const sol = solveGeometryConstruction(gc);
      const outOfBoundsIds: string[] = [];

      for (const ent of sol.entities.values()) {
        if (!ent.valid) continue;
        if (ent.point) {
          if (
            ent.point.x < gc.xMin ||
            ent.point.x > gc.xMax ||
            ent.point.y < gc.yMin ||
            ent.point.y > gc.yMax
          ) {
            outOfBoundsIds.push(ent.node.label || ent.node.id);
          }
        }
        if (ent.circle && Number.isFinite(ent.circle.radius) && ent.circle.radius > 0) {
          const r = ent.circle.radius;
          if (
            ent.circle.center.x - r < gc.xMin - 0.1 ||
            ent.circle.center.x + r > gc.xMax + 0.1 ||
            ent.circle.center.y - r < gc.yMin - 0.1 ||
            ent.circle.center.y + r > gc.yMax + 0.1
          ) {
            outOfBoundsIds.push(ent.node.label || ent.node.id);
          }
        }
      }

      if (outOfBoundsIds.length > 0) {
        issues.push({
          id: `s${idx}_geo_clipped`,
          slideIndex: idx,
          slideTitle: title,
          category: "geometry",
          severity: "error",
          messageAr: `عناصر هندسية مقصوصة خارج حدود اللوحة: ${Array.from(new Set(outOfBoundsIds)).join("، ")}.`,
          messageEn: `Geometry elements clipped outside board bounds: ${Array.from(new Set(outOfBoundsIds)).join(", ")}.`,
          autoFixable: true,
          blockingExport: true,
        });
      }

      // Simulate label placement inside board frame to verify zero clipped labels
      const board = { x: 40, y: 240, w: dims.w - 80, h: isNarrow ? 920 : dims.h - 320 };
      const worldW = Math.max(1e-3, gc.xMax - gc.xMin);
      const worldH = Math.max(1e-3, gc.yMax - gc.yMin);
      const scale = Math.min((board.w * 0.9) / worldW, (board.h * 0.9) / worldH);
      const cx = (gc.xMin + gc.xMax) / 2;
      const cy = (gc.yMin + gc.yMax) / 2;
      const ox = board.x + board.w / 2 - cx * scale;
      const oy = board.y + board.h / 2 + cy * scale;

      const candidates: LabelCandidate[] = [];
      for (const ent of sol.entities.values()) {
        if (!ent.valid || !ent.point || ent.node.showLabel === false || !ent.node.label) continue;
        candidates.push({
          id: ent.node.id,
          text: ent.node.label,
          anchorX: ox + ent.point.x * scale,
          anchorY: oy - ent.point.y * scale,
          w: Math.max(28, ent.node.label.length * 16 + 12),
          h: 32,
          priority: ent.node.kind === "point" ? 3 : 2,
        });
      }
      if (candidates.length > 1) {
        const res = resolveLabelPlacements(candidates, [], board, 10);
        if (res.collisions.length > 0) {
          issues.push({
            id: `s${idx}_geo_label_collision`,
            slideIndex: idx,
            slideTitle: title,
            category: "geometry",
            severity: "warning",
            messageAr: `تداخل بسيط محتمل في ${res.collisions.length} تسمية هندسية.`,
            messageEn: `${res.collisions.length} potential geometry label overlap(s).`,
            autoFixable: true,
            blockingExport: false,
          });
        }
      }
    }
  });

  return issues;
}
