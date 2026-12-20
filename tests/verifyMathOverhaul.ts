import assert from "node:assert/strict";
import {
  buildCircumcenterConstructionData,
  buildCircumcenterProgressiveScene,
  createAlgebraDemoProject,
  createCircumcenterDemoProject,
} from "../src/engine/circumcenterDemo.ts";
import { dist, dot, midpoint, normalizeVec, solveGeometryConstruction } from "../src/engine/geometryEngine.ts";
import {
  auditFrameLayoutAndRtl,
  auditTriangleLineRoles,
  autoFitGeometryBounds,
  classifyTriangleFromVertices,
  detectLessonContradictions,
  propagateProgressiveGeometry,
} from "../src/engine/mathIntegrityEngine.ts";
import { orchestrateGeneratedSlides, selectOptimalMathStrategy } from "../src/engine/mathOrchestrator.ts";
import { computeNarrationCueState } from "../src/engine/narrationCue.ts";
import {
  ProductionTelemetryTracker,
  runBoundedParallel,
  StageResultCache,
} from "../src/engine/productionTelemetry.ts";
import { validateProjectForExport } from "../src/engine/projectValidator.ts";
import type { ChannelBrand, MathProject } from "../src/types.ts";

const testBrand: ChannelBrand = {
  channelName: "MathCraft Studio",
  handle: "@mathcraft",
  primaryColor: "#2563eb",
  secondaryColor: "#0ea5e9",
  accentColor: "#f59e0b",
  bgColor: "#0f172a",
  textColor: "#f8fafc",
  fontFamily: "Cairo",
  watermarkEnabled: false,
  watermarkText: "",
  numberStyle: "western",
  audioSettings: {
    includeTts: true,
    narrationSpeed: 1,
    musicEnabled: false,
    musicVolume: 0.1,
    sfxEnabled: false,
    voiceName: "Kore",
    pauseBetweenSlidesSec: 0.4,
  },
  visualStyle: {
    motionTemplate: "engineering_notebook",
    transitionStyle: "fade",
    cameraMotion: "gentle",
    captionStyle: "karaoke",
    captionPosition: "bottom",
    showProgressBar: true,
    showStepBadge: true,
    teacherCharacter: { enabled: false, style: "engineer", position: "bottom_left", scale: 1 },
  },
} as unknown as ChannelBrand;

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

async function main() {
  const suiteStart = Date.now();

  // 1. Progressive 12-scene circumcenter lesson & cross-scene geometric persistence
  await check("Circumcenter demo builds 12 scenes with zero vertex drift and cumulative node persistence", () => {
    const project = createCircumcenterDemoProject(testBrand);
    assert.equal(project.slides.length, 12, `Expected 12 slides, got ${project.slides.length}`);

    // Scenes 1..8 (indices 1..8) share exact acute triangle lineage
    const stepSlides = project.slides.slice(1, 9);
    assert.equal(stepSlides.length, 8);

    const refSol = solveGeometryConstruction(stepSlides[0].visualData!.geometryConstruction!);
    const refA = refSol.entities.get("A")!.point!;
    const refB = refSol.entities.get("B")!.point!;
    const refC = refSol.entities.get("C")!.point!;

    let prevIds = new Set<string>();
    stepSlides.forEach((slide, idx) => {
      const gc = slide.visualData!.geometryConstruction!;
      assert.equal(gc.activeCaseId, "acute", `Step ${idx + 1} must belong to acute lineage`);
      const sol = solveGeometryConstruction(gc);
      assert.equal(sol.errors.length, 0, `Step ${idx + 1} geometry errors: ${sol.errors.join("; ")}`);

      const pA = sol.entities.get("A")!.point!;
      const pB = sol.entities.get("B")!.point!;
      const pC = sol.entities.get("C")!.point!;
      assert.equal(dist(refA, pA), 0, `Vertex A drifted at step ${idx + 1}`);
      assert.equal(dist(refB, pB), 0, `Vertex B drifted at step ${idx + 1}`);
      assert.equal(dist(refC, pC), 0, `Vertex C drifted at step ${idx + 1}`);

      const curIds = new Set(gc.nodes.map((n) => n.id));
      for (const id of prevIds) {
        assert.ok(curIds.has(id), `Step ${idx + 1} dropped prior node "${id}"`);
      }
      prevIds = curIds;
    });

    // Final cumulative step (step 8) verifies exact midpoints, perpendicularity, intersection O, OA=OB=OC, circumcircle
    const finalGc = stepSlides[7].visualData!.geometryConstruction!;
    const finalSol = solveGeometryConstruction(finalGc);
    const pA = finalSol.entities.get("A")!.point!;
    const pB = finalSol.entities.get("B")!.point!;
    const pC = finalSol.entities.get("C")!.point!;
    const pM = finalSol.entities.get("M")!.point!;
    const pN = finalSol.entities.get("N")!.point!;
    const pO = finalSol.entities.get("O")!.point!;
    const d1 = finalSol.entities.get("perpAB")!.line!;
    const d2 = finalSol.entities.get("perpBC")!.line!;
    const circle = finalSol.entities.get("circumcircle")!.circle!;

    assert.ok(dist(pM, midpoint(pA, pB)) < 1e-6, "Midpoint M of AB inaccurate");
    assert.ok(dist(pN, midpoint(pB, pC)) < 1e-6, "Midpoint N of BC inaccurate");

    const abDir = normalizeVec({ x: pB.x - pA.x, y: pB.y - pA.y })!;
    const d1Dir = normalizeVec({ x: -d1.b, y: d1.a })!;
    const bcDir = normalizeVec({ x: pC.x - pB.x, y: pC.y - pB.y })!;
    const d2Dir = normalizeVec({ x: -d2.b, y: d2.a })!;
    assert.ok(Math.abs(dot(abDir, d1Dir)) < 1e-6, "d₁ not perpendicular to AB");
    assert.ok(Math.abs(dot(bcDir, d2Dir)) < 1e-6, "d₂ not perpendicular to BC");

    const rA = dist(pO, pA);
    const rB = dist(pO, pB);
    const rC = dist(pO, pC);
    const maxR = Math.max(Math.abs(rA - rB), Math.abs(rB - rC), Math.abs(rA - rC));
    assert.ok(maxR < 1e-6, `OA/OB/OC mismatch: ${maxR}`);
    assert.ok(dist(circle.center, pO) < 1e-6, "Circumcircle center != O");
    assert.ok(Math.abs(circle.radius - rA) < 1e-6, "Circumcircle radius != OA");

    // Full Quality Gate must PASS cleanly
    const report = validateProjectForExport(project);
    assert.equal(report.canExport, true, `Circumcenter demo blocked: ${JSON.stringify(report.issues)}`);
    assert.equal(report.errorCount, 0, `Expected 0 errors, got: ${JSON.stringify(report.issues)}`);
  });

  // 2. Separate independent exact cases: acute (inside), right (on hypotenuse BC, right at A), obtuse (outside)
  await check("Acute, Right, and Obtuse triangles classify strictly and independently", () => {
    const acute = solveGeometryConstruction(buildCircumcenterConstructionData("acute"));
    const cAcute = classifyTriangleFromVertices(
      acute.entities.get("A")!.point!,
      acute.entities.get("B")!.point!,
      acute.entities.get("C")!.point!
    )!;
    assert.equal(cAcute.kind, "acute");
    assert.equal(cAcute.location, "inside");

    const right = solveGeometryConstruction(buildCircumcenterConstructionData("right"));
    const rA = right.entities.get("A")!.point!;
    const rB = right.entities.get("B")!.point!;
    const rC = right.entities.get("C")!.point!;
    const rO = right.entities.get("O")!.point!;
    const cRight = classifyTriangleFromVertices(rA, rB, rC)!;
    assert.equal(cRight.kind, "right");
    assert.equal(cRight.location, "on_hypotenuse");
    assert.equal(cRight.obtuseOrRightVertex, "A");
    assert.ok(dist(rO, midpoint(rB, rC)) < 1e-6, "Right triangle circumcenter must equal midpoint of hypotenuse BC");

    const obtuse = solveGeometryConstruction(buildCircumcenterConstructionData("obtuse"));
    const cObtuse = classifyTriangleFromVertices(
      obtuse.entities.get("A")!.point!,
      obtuse.entities.get("B")!.point!,
      obtuse.entities.get("C")!.point!
    )!;
    assert.equal(cObtuse.kind, "obtuse");
    assert.equal(cObtuse.location, "outside");
  });

  // 3. Disambiguation: narration cues separate altitude, median, angleBisector, perpBisector, and vector
  await check("narrationCue.ts strictly separates altitude, median, angleBisector, perpBisector, and vector", () => {
    const altCue = computeNarrationCueState("الارتفاع عمود من الرأس", 0.1, 0.5);
    assert.ok(altCue.cues.altitude > 0, "Expected altitude cue to activate");
    assert.equal(altCue.cues.vector, 0, "Vector cue must NOT activate for الارتفاع");

    const medCue = computeNarrationCueState("المتوسط يصل الرأس بالمنتصف", 0.1, 0.5);
    assert.ok(medCue.cues.median > 0, "Expected median cue to activate");

    const angCue = computeNarrationCueState("منصف الزاوية", 0.2, 0.5);
    assert.ok(angCue.cues.angleBisector > 0, "Expected angleBisector cue to activate");
    assert.equal(angCue.cues.midpoint, 0, "Midpoint cue must NOT falsely fire on منصف الزاوية");

    const perpCue = computeNarrationCueState("العمود المنصف للضلع", 0.2, 0.5);
    assert.ok(perpCue.cues.perpBisector > 0, "Expected perpBisector cue to activate");
    assert.equal(perpCue.cues.vector, 0, "Vector cue must NOT activate for العمود المنصف");
  });

  // 4. Role confusion audit catches wrong line roles & narration mismatch
  await check("auditTriangleLineRoles catches median disguised as perp_bisector and centroid narration mismatch", () => {
    const gc = buildCircumcenterProgressiveScene(3, "acute");
    const sol = solveGeometryConstruction(gc);
    assert.equal(auditTriangleLineRoles(gc, sol, "نرسم العمود المنصف للضلع AB").filter((i) => i.severity === "error").length, 0);

    const confused = auditTriangleLineRoles(gc, sol, "نرسم مركز الثقل للمثلث");
    assert.ok(
      confused.some((i) => i.code === "ROLE_CONFUSION_CENTROID_VS_CIRCUMCENTER"),
      "Must flag centroid vs circumcenter confusion"
    );

    // Corrupt a perp_bisector by replacing its line equation with a non-perpendicular line through vertex C
    const corruptedSol = solveGeometryConstruction(gc);
    const fakeEnt = corruptedSol.entities.get("perpAB")!;
    fakeEnt.line = { a: 1, b: -1, c: 2, p1: { x: 0, y: 2 }, p2: { x: 2, y: 4 } };
    const roleErrs = auditTriangleLineRoles(gc, corruptedSol, "العمود المنصف");
    assert.ok(
      roleErrs.some((i) => i.code === "PERP_BISECTOR_NOT_PERP" || i.code === "PERP_BISECTOR_NOT_BISECTING"),
      "Must flag geometrically wrong perp_bisector"
    );
  });

  // 5. Contradiction checker blocks all 4 corruption scenarios via Quality Gate
  await check("Quality Gate blocks location contradiction, wrong hypotenuse, false isosceles claim, and algebra mismatch", () => {
    // (a) Obtuse triangle narrated as "inside"
    const p1 = createCircumcenterDemoProject(testBrand);
    p1.slides[11].narration = "في هذا المثلث يقع المركز O داخل المثلث تماماً.";
    const r1 = validateProjectForExport(p1);
    assert.equal(r1.canExport, false, "Must block obtuse triangle claimed as inside");
    assert.ok(r1.issues.some((i) => i.id.includes("contra_inside")));

    // (b) Right triangle at A narrated with wrong hypotenuse AB instead of BC
    const p2 = createCircumcenterDemoProject(testBrand);
    p2.slides[10].narration = "في المثلث القائم يقع المركز O على منتصف الوتر AB.";
    const r2 = validateProjectForExport(p2);
    assert.equal(r2.canExport, false, "Must block wrong hypotenuse name AB");
    assert.ok(r2.issues.some((i) => i.id.includes("contra_hyp_name")));

    // (c) Non-isosceles triangle claiming perp bisector passes through vertex C
    const p3 = createCircumcenterDemoProject(testBrand);
    p3.slides[3].narration = "العمود المنصف يمر بالرأس C دائماً.";
    const r3 = validateProjectForExport(p3);
    assert.equal(r3.canExport, false, "Must block false isosceles claim");
    assert.ok(r3.issues.some((i) => i.id.includes("contra_isosceles")));

    // (d) Algebra final answer contradiction
    const p4: MathProject = createAlgebraDemoProject(testBrand);
    p4.questionAnalysis = {
      coreQuestion: "2x = 10",
      mathDomain: "algebra_equations",
      solvedStepsCheck: "x = 5",
      exactFinalAnswer: "x = 5",
      verificationBadges: { mathVerified: true, fromZeroVerified: true, examplesVerified: true },
    };
    p4.slides[p4.slides.length - 1].mainExpression = "x = 9";
    const r4 = validateProjectForExport(p4);
    assert.equal(r4.canExport, false, "Must block conflicting final answer x=5 vs x=9");
    assert.ok(detectLessonContradictions(p4).some((i) => i.id === "lesson_contra_final_answer"));
  });

  // 6. Frame clipping & RTL/LaTeX leak gate
  await check("auditFrameLayoutAndRtl blocks clipped geometry bounds and raw LaTeX leaks in Arabic narration", () => {
    const p = createCircumcenterDemoProject(testBrand);
    // Shrink viewport bounds tightly so circumcircle clips outside frame
    const gc = p.slides[8].visualData!.geometryConstruction!;
    p.slides[8].visualData!.geometryConstruction = { ...gc, xMin: -2, xMax: 2, yMin: -2, yMax: 2 };
    p.slides[2].narration = "الشرح فيه كود خام $$x^2 + 1$$ يفسد النطق.";

    const issues = auditFrameLayoutAndRtl(p);
    assert.ok(issues.some((i) => i.id.includes("geo_clipped") && i.blockingExport), "Must block clipped geometry");
    assert.ok(issues.some((i) => i.id.includes("rtl_latex_leak") && i.blockingExport), "Must block raw LaTeX leak");
    assert.equal(validateProjectForExport(p).canExport, false, "Quality Gate must block clipped/leaked project");

    // Auto-fit restores full containment cleanly
    const refitted = autoFitGeometryBounds(p.slides[8].visualData!.geometryConstruction!, 0.22);
    p.slides[8].visualData!.geometryConstruction = refitted;
    p.slides[2].narration = "نحدد منتصف الضلع AB وهو M.";
    assert.equal(validateProjectForExport(p).canExport, true, "Auto-fitted clean lesson must pass");
  });

  // 7. Orchestrator: no AI image generation, locks drifted vertices across slides, deterministic circumcenter fallback
  await check("orchestrateGeneratedSlides sets needsAiImageGeneration=false, propagates continuity, and populates telemetry", () => {
    const strategy = selectOptimalMathStrategy("إيجاد مركز الدائرة المحيطة بالمثلث");
    assert.equal(strategy.needsAiImageGeneration, false);
    assert.equal(strategy.constructionKind, "circumcenter");

    const step1 = buildCircumcenterProgressiveScene(1, "acute");
    const step2Drifted = buildCircumcenterProgressiveScene(2, "acute");
    // Deliberately shift vertex A in scene 2
    step2Drifted.nodes = step2Drifted.nodes.map((n) => (n.id === "A" ? { ...n, x: 1.5, y: 1.5 } : n));

    const res = orchestrateGeneratedSlides({
      topic: "مركز الدائرة المحيطة بالمثلث",
      rawSlides: [
        {
          layout: "geometry_construction",
          title: "رسم المثلث",
          narration: "نرسم المثلث ABC أولاً.",
          visualData: { geometryConstruction: step1 },
        },
        {
          layout: "geometry_construction",
          title: "منتصف الضلع AB",
          narration: "نحدد منتصف الضلع AB وهو M.",
          visualData: { geometryConstruction: step2Drifted },
        },
        {
          layout: "geometry_construction",
          title: "العمود المنصف",
          narration: "نرسم العمود المنصف للضلع AB.",
          // Missing geometryConstruction -> must deterministically fall back to progressive circumcenter scene!
        },
      ],
    });

    assert.equal(res.strategy.needsAiImageGeneration, false);
    assert.ok(res.continuityWarnings && res.continuityWarnings.length > 0, "Expected drift correction warning");
    assert.ok(res.telemetry && res.telemetry.stages.length >= 3, "Expected per-stage telemetry");

    const s0A = res.slides[0].visualData!.geometryConstruction!.nodes.find((n) => n.id === "A")!;
    const s1A = res.slides[1].visualData!.geometryConstruction!.nodes.find((n) => n.id === "A")!;
    assert.equal(s0A.x, s1A.x, "Orchestrator must lock drifted vertex A.x back to scene 1");
    assert.equal(s0A.y, s1A.y, "Orchestrator must lock drifted vertex A.y back to scene 1");
    assert.ok(
      (res.slides[2].visualData?.geometryConstruction?.nodes?.length || 0) > 0,
      "Missing geometryConstruction must receive deterministic circumcenter nodes"
    );

    // Direct test of propagateProgressiveGeometry preserving distinct cases independently
    const cont = propagateProgressiveGeometry([
      {
        id: "c_a",
        layout: "geometry_construction",
        theme: "light",
        kicker: "حالة 1",
        title: "حاد",
        mainExpression: "",
        narration: "",
        durationSec: 5,
        visualData: { geometryConstruction: buildCircumcenterConstructionData("acute") },
      },
      {
        id: "c_r",
        layout: "geometry_construction",
        theme: "light",
        kicker: "حالة 2",
        title: "قائم",
        mainExpression: "",
        narration: "",
        durationSec: 5,
        visualData: { geometryConstruction: buildCircumcenterConstructionData("right") },
      },
    ]);
    const aC = cont.slides[0].visualData!.geometryConstruction!.nodes.find((n) => n.id === "C")!;
    const rC = cont.slides[1].visualData!.geometryConstruction!.nodes.find((n) => n.id === "C")!;
    assert.notEqual(aC.x, rC.x, "Distinct activeCaseIds must remain geometrically independent");
  });

  // 8. Stage caching, telemetry tracker, and bounded parallel execution
  await check("StageResultCache, ProductionTelemetryTracker, and runBoundedParallel work deterministically", async () => {
    const cache = new StageResultCache<string>({ maxEntries: 10, defaultTtlMs: 60_000 });
    let computeCount = 0;
    const key = cache.makeKey("lesson", { topic: "circumcenter", slides: 12 });

    const first = await cache.getOrCompute(key, async () => {
      computeCount++;
      await new Promise((r) => setTimeout(r, 15));
      return "ok_payload";
    });
    const second = await cache.getOrCompute(key, async () => {
      computeCount++;
      return "should_not_run";
    });

    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.equal(second.value, "ok_payload");
    assert.equal(computeCount, 1, "Cached stage must NOT re-execute compute callback");

    const tracker = new ProductionTelemetryTracker("bench_test");
    await tracker.measureStage("stage_miss", async (ctx) => {
      ctx.addApiCall(1);
      await new Promise((r) => setTimeout(r, 12));
    });
    await tracker.measureStage("stage_hit", async (ctx) => {
      ctx.addCacheHit(1);
    });
    tracker.recordRenderMs(42);
    tracker.recordExportMs(88);
    const report = tracker.buildReport();
    assert.equal(report.totalApiCalls, 1);
    assert.equal(report.totalCacheHits, 1);
    assert.equal(report.renderMs, 42);
    assert.equal(report.exportMs, 88);

    // Bounded parallel preserves order and respects concurrency cap
    let active = 0;
    let peak = 0;
    const inputs = [0, 1, 2, 3, 4, 5];
    const tPar = Date.now();
    const parResults = await runBoundedParallel(inputs, 3, async (x) => {
      active++;
      if (active > peak) peak = active;
      await new Promise((r) => setTimeout(r, 25));
      active--;
      return x * 10;
    });
    const parMs = Date.now() - tPar;
    assert.ok(peak <= 3, `Peak concurrency ${peak} exceeded cap 3`);
    assert.ok(parMs < 130, `Bounded parallel took ${parMs}ms (expected ~50-90ms instead of 150ms serial)`);
    assert.deepEqual(
      parResults.map((r) => (r.ok ? r.value : -1)),
      [0, 10, 20, 30, 40, 50]
    );
  });

  // 9. Print honest measured local benchmark summary
  const benchStart = Date.now();
  const demo = createCircumcenterDemoProject(testBrand);
  const benchReport = validateProjectForExport(demo);
  const localPipelineMs = Date.now() - benchStart;
  console.log(
    `BENCHMARK (local CPU only, no live Gemini/TTS): 12-scene build+validate=${localPipelineMs}ms, errors=${benchReport.errorCount}, warnings=${benchReport.warningCount}, totalSuiteMs=${Date.now() - suiteStart}ms`
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
