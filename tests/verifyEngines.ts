import assert from "node:assert/strict";
import {
  addFractionsExact,
  areExpressionsEquivalent,
  safeSymbolicDerivative,
  solveQuadraticEquation,
  verifyNumericEquation,
} from "../src/engine/algebraEngine";
import {
  buildCircumcenterConstructionData,
  create3DDemoProject,
  createAlgebraDemoProject,
  createCalculusDemoProject,
  createCircumcenterDemoProject,
  createFractionsDemoProject,
} from "../src/engine/circumcenterDemo";
import {
  classifyTriangle,
  dist,
  midpoint,
  solveGeometryConstruction,
} from "../src/engine/geometryEngine";
import {
  analyzeFunctionSign,
  computeTangentAt,
  definiteIntegralSimpson,
  findCurveIntersections,
  findFunctionRoots,
} from "../src/engine/graphEngine";
import { resolveLabelPlacements } from "../src/engine/layoutEngine";
import { validateProjectForExport } from "../src/engine/projectValidator";
import {
  sanitizeGeometryConstructionFromAI,
  validateGeometrySchemaIntegrity,
} from "../src/engine/aiDirectorSchema";
import {
  computeScreenStartAngleRad,
  createIsotropicTransform,
  verifyAdditionalGeometryRelationships,
} from "../src/engine/geometryEngine";
import {
  buildVerifiedConstructionTemplate,
  orchestrateGeneratedSlides,
  selectOptimalMathStrategy,
  syncGeometryStepCuesToNarration,
} from "../src/engine/mathOrchestrator";
import { autoFixSlide, validateSlide } from "../src/engine/mathValidator";
import { computeNarrationCueState } from "../src/engine/narrationCue";
import type { ChannelBrand, MathSlide } from "../src/types";

const testBrand: ChannelBrand = {
  channelName: "MathCraft",
  avatarText: "M",
  voiceName: "Kore",
  notationMode: "latin",
  audioSettings: {
    includeTts: false,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0,
  },
  overlaySettings: {
    showHeader: true,
    showCounter: true,
    showCaptions: true,
    showProgressBar: true,
  },
};

function runTests() {
  let passed = 0;
  const check = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  };

  // 1. MANDATORY TEST: Circumcenter of a Triangle (acute, right, obtuse)
  for (const mode of ["acute", "right", "obtuse"] as const) {
    check(`Circumcenter (${mode}): midpoint, 90° dot-product, OA=OB=OC, circle passes through A,B,C`, () => {
      const data = buildCircumcenterConstructionData(mode);
      const sol = solveGeometryConstruction(data);
      assert.equal(sol.errors.length, 0, `Unexpected errors: ${sol.errors.join("; ")}`);
      assert.ok(sol.circumcenterCheck, "Missing circumcenterCheck");
      const chk = sol.circumcenterCheck!;
      assert.equal(chk.valid, true, `Check invalid: ${chk.errors.join("; ")}`);
      assert.ok(chk.maxRadiusError < 1e-6, `Radius mismatch: ${chk.maxRadiusError}`);
      assert.ok(chk.midpointABError < 1e-6, `Midpoint AB error: ${chk.midpointABError}`);
      assert.ok(chk.midpointBCError < 1e-6, `Midpoint BC error: ${chk.midpointBCError}`);
      assert.ok(chk.dotPerpAB < 1e-6, `Perp AB dot product != 0: ${chk.dotPerpAB}`);
      assert.ok(chk.dotPerpBC < 1e-6, `Perp BC dot product != 0: ${chk.dotPerpBC}`);

      const A = sol.entities.get("A")!.point!;
      const B = sol.entities.get("B")!.point!;
      const C = sol.entities.get("C")!.point!;
      const O = sol.entities.get("O")!.point!;
      const M = sol.entities.get("M")!.point!;
      const circ = sol.entities.get("circumcircle")!.circle!;

      assert.ok(Math.abs(dist(A, M) - dist(M, B)) < 1e-6);
      assert.ok(Math.abs(dist(circ.center, A) - circ.radius) < 1e-6);
      assert.ok(Math.abs(dist(circ.center, B) - circ.radius) < 1e-6);
      assert.ok(Math.abs(dist(circ.center, C) - circ.radius) < 1e-6);

      const tri = classifyTriangle(A, B, C);
      assert.equal(tri.kind, mode);
      if (mode === "right") {
        const hypMid = midpoint(B, C);
        assert.ok(dist(O, hypMid) < 1e-4, "Right triangle circumcenter must be on hypotenuse midpoint");
      }
    });
  }

  // 2. Reactive dragging test: moving vertex C recalculates O, M, N, and radius
  check("Reactive geometry update when vertex C moves", () => {
    const data = buildCircumcenterConstructionData("acute");
    const sol1 = solveGeometryConstruction(data);
    const O1 = sol1.entities.get("O")!.point!;
    const moved = {
      ...data,
      activeCaseId: undefined,
      nodes: data.nodes.map((n) => (n.id === "C" ? { ...n, x: -2.0, y: 5.0 } : n)),
    };
    const sol2 = solveGeometryConstruction(moved);
    const O2 = sol2.entities.get("O")!.point!;
    assert.ok(dist(O1, O2) > 0.2, "Circumcenter O must move when vertex C moves");
    assert.ok(sol2.circumcenterCheck!.maxRadiusError < 1e-6);
  });

  // 3. Reject fake 90° angle mark
  check("Geometry engine rejects fake non-90° right_angle_mark", () => {
    const sol = solveGeometryConstruction({
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      nodes: [
        { id: "A", kind: "point", x: 0, y: 0 },
        { id: "B", kind: "point", x: 3, y: 0 },
        { id: "C", kind: "point", x: 2, y: 2 },
        { id: "fake90", kind: "right_angle_mark", refs: ["B", "A", "C"] },
      ],
    });
    assert.equal(sol.entities.get("fake90")?.valid, false);
    assert.ok(sol.errors.length > 0);
  });

  // 4. Algebra engine tests
  check("Algebra: equivalence, derivative, quadratic roots, fractions, invalid equation detection", () => {
    assert.equal(areExpressionsEquivalent("(x+2)^2", "x^2 + 4*x + 4").valid, true);
    assert.equal(areExpressionsEquivalent("(x+2)^2", "x^2 + 4").valid, false);
    assert.equal(safeSymbolicDerivative("x^3 + 2*x"), "3 * x ^ 2 + 2");
    const q = solveQuadraticEquation(1, -5, 6);
    assert.deepEqual(q.roots, [2, 3]);
    const frac = addFractionsExact(1, 2, 1, 4);
    assert.equal(frac.numerator, 3);
    assert.equal(frac.denominator, 4);
    assert.equal(verifyNumericEquation("2 + 3 = 6").valid, false);
    assert.equal(verifyNumericEquation("2 + 3 = 5").valid, true);
  });

  // 5. Graph engine tests
  check("Graph: tangent, Simpson integral, roots, intersections, sign analysis", () => {
    const tan = computeTangentAt("x^2", 2);
    assert.ok(tan && Math.abs(tan.slope - 4) < 1e-3);
    const area = definiteIntegralSimpson("x^2", 0, 3);
    assert.ok(area !== null && Math.abs(area - 9) < 1e-4);
    const roots = findFunctionRoots("x^2 - 4", -5, 5);
    assert.equal(roots.length, 2);
    assert.ok(Math.abs(roots[0] + 2) < 1e-2 && Math.abs(roots[1] - 2) < 1e-2);
    const inter = findCurveIntersections("x^2", "2*x + 3", -5, 5);
    assert.equal(inter.length, 2);
    const signs = analyzeFunctionSign("x^2 - 4", -4, 4);
    assert.ok(signs.length === 3 && signs[0].sign === "+" && signs[1].sign === "-" && signs[2].sign === "+");
  });

  // 6. Layout collision resolver test
  check("Layout engine resolves colliding labels cleanly", () => {
    const { placed, collisions } = resolveLabelPlacements(
      [
        { id: "l1", text: "A", anchorX: 100, anchorY: 100, w: 32, h: 28, preferredOffsetX: 0, preferredOffsetY: 0 },
        { id: "l2", text: "B", anchorX: 100, anchorY: 100, w: 32, h: 28, preferredOffsetX: 0, preferredOffsetY: 0 },
        { id: "l3", text: "C", anchorX: 104, anchorY: 100, w: 32, h: 28, preferredOffsetX: 0, preferredOffsetY: 0 },
      ],
      [],
      { x: 0, y: 0, w: 400, h: 400 },
      10
    );
    assert.equal(placed.length, 3);
    assert.equal(collisions.length, 0, `Unexpected label collisions: ${JSON.stringify(collisions)}`);
  });

  // 7. Project validator blocks export on math errors, ignores fake mathVerified badge, passes all 5 demos
  check("Validator passes all 5 demo projects and blocks corrupted equation even with fake mathVerified badge", () => {
    for (const demo of [
      createCircumcenterDemoProject(testBrand),
      createAlgebraDemoProject(testBrand),
      createCalculusDemoProject(testBrand),
      createFractionsDemoProject(testBrand),
      create3DDemoProject(testBrand),
    ]) {
      const rep = validateProjectForExport(demo);
      assert.equal(rep.canExport, true, `Demo failed validation: ${demo.title} -> ${JSON.stringify(rep.issues)}`);
    }

    const broken = createAlgebraDemoProject(testBrand);
    broken.slides[0].mainExpression = "2 + 2 = 99";
    broken.questionAnalysis = {
      coreQuestion: "2 + 2",
      mathDomain: "auto",
      solvedStepsCheck: "fake",
      exactFinalAnswer: "99",
      verificationBadges: {
        mathVerified: true,
        fromZeroVerified: true,
        examplesVerified: true,
      },
    };
    const brokenRep = validateProjectForExport(broken);
    assert.equal(brokenRep.canExport, false, "Validator must ignore fake mathVerified badge and block 2 + 2 = 99");
  });

  // 8. AI Director schema sanitizer strips unsafe ops, rejects duplicates/missing refs/cycles, and preserves valid metadata
  check("AI Director sanitizer & integrity validator handle duplicates, missing refs, cycles, and preserve metadata", () => {
    const clean = sanitizeGeometryConstructionFromAI({
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      unitLabel: "cm",
      showVerificationHud: true,
      verificationTarget: "circumcenter",
      activeCaseId: "c1",
      cases: [
        { id: "c1", labelAr: "حالة 1", labelEn: "Case 1", vertices: { A: { x: 0, y: 0 } } },
      ],
      stepCues: [{ at: 0.1, textAr: "خطوة أولى", equation: "OA = OB" }],
      cameraKeyframes: [{ at: 0.5, centerX: 0, centerY: 0, zoom: 1.25 }],
      nodes: [
        { id: "A", kind: "point", x: 0, y: 0, animStart: 0.05, animEnd: 0.2, hideAt: 0.9, easing: "easeOut" },
        { id: "A", kind: "point", x: 2, y: 2 },
        { id: "badRef", kind: "segment", refs: ["A", "MISSING"] },
        { id: "cyc1", kind: "midpoint", refs: ["cyc2", "A"] },
        { id: "cyc2", kind: "midpoint", refs: ["cyc1", "A"] },
        { id: "evil", kind: "eval_js", text: "alert(1)" },
      ],
      instruments: [
        { id: "bad", instrument: "arbitrary_script" },
        { id: "r1", instrument: "ruler", fromRef: "A", toRef: "A", animStart: 0.1, animEnd: 0.4 },
      ],
    });
    assert.ok(clean);
    assert.equal(clean!.unitLabel, "cm");
    assert.equal(clean!.showVerificationHud, true);
    assert.equal(clean!.verificationTarget, "circumcenter");
    assert.equal(clean!.activeCaseId, "c1");
    assert.equal(clean!.cases?.length, 1);
    assert.equal(clean!.stepCues?.length, 1);
    assert.equal(clean!.cameraKeyframes?.length, 1);
    assert.equal(clean!.nodes.find((n) => n.id === "A")?.hideAt, 0.9);
    assert.equal(clean!.nodes.some((n) => n.id === "evil"), false);
    assert.equal(clean!.instruments?.length, 1);

    // Direct integrity validator MUST catch duplicate IDs, missing refs, and cycles on raw structures
    const rawIntegrity = validateGeometrySchemaIntegrity({
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      nodes: [
        { id: "A", kind: "point", x: 0, y: 0 },
        { id: "A", kind: "point", x: 1, y: 1 },
        { id: "seg", kind: "segment", refs: ["A", "GHOST"] },
        { id: "c1", kind: "midpoint", refs: ["c2", "A"] },
        { id: "c2", kind: "midpoint", refs: ["c1", "A"] },
      ],
    });
    assert.equal(rawIntegrity.valid, false);
    assert.ok(rawIntegrity.errors.some((e) => /مكرر/.test(e)), "Must report duplicate ID");
    assert.ok(rawIntegrity.errors.some((e) => /GHOST/.test(e)), "Must report missing ref");
    assert.ok(rawIntegrity.errors.some((e) => /دائري|cycle/i.test(e)), "Must report cyclic dependency");
  });

  // 9. Mandatory 10-topic strategy selection & orchestrator tests
  check("Unified Orchestrator selects optimal strategy for all 10 mandatory topics", () => {
    const cases: { topic: string; expectedDomain: string; expectedLayout: string; kind?: string }[] = [
      { topic: "مركز الدائرة المحيطة بالمثلث", expectedDomain: "geometry_trig", expectedLayout: "geometry_construction", kind: "circumcenter" },
      { topic: "إنشاء منصف زاوية بالفرجار", expectedDomain: "geometry_trig", expectedLayout: "geometry_construction", kind: "angle_bisector" },
      { topic: "حالات إثبات أن الشكل الرباعي متوازي أضلاع", expectedDomain: "geometry_trig", expectedLayout: "geometry_construction", kind: "parallelogram" },
      { topic: "إثبات نظرية فيثاغورس بصرياً", expectedDomain: "geometry_trig", expectedLayout: "visual_proof" },
      { topic: "حل معادلة من الدرجة الثانية", expectedDomain: "algebra_equations", expectedLayout: "live_solve" },
      { topic: "جمع الكسور مختلفة المقامات", expectedDomain: "fractions_ratios", expectedLayout: "fraction_circle" },
      { topic: "رسم دالة تربيعية ومماسها", expectedDomain: "functions_calculus", expectedLayout: "animated_diagram" },
      { topic: "حجم المخروط", expectedDomain: "geometry_trig", expectedLayout: "visual_3d_solid" },
      { topic: "القسمة المطولة", expectedDomain: "division_long", expectedLayout: "long_division" },
      { topic: "التناظر المحوري", expectedDomain: "geometry_trig", expectedLayout: "geometry_construction", kind: "axial_symmetry" },
    ];
    for (const c of cases) {
      const strat = selectOptimalMathStrategy(c.topic);
      assert.equal(strat.domain, c.expectedDomain, `Topic "${c.topic}" wrong domain: ${strat.domain}`);
      assert.equal(strat.preferredLayout, c.expectedLayout, `Topic "${c.topic}" wrong layout: ${strat.preferredLayout}`);
      if (c.kind) {
        assert.equal(strat.constructionKind, c.kind, `Topic "${c.topic}" wrong construction kind: ${strat.constructionKind}`);
      }
    }
  });

  // 10. Verified construction templates for angle_bisector, parallelogram, axial_symmetry
  check("Angle bisector, parallelogram, and axial symmetry templates solve with exact math", () => {
    // Angle bisector
    const ab = buildVerifiedConstructionTemplate("angle_bisector");
    const solAB = solveGeometryConstruction(ab);
    assert.equal(solAB.errors.length, 0, `Angle bisector errors: ${solAB.errors.join("; ")}`);
    assert.equal(verifyAdditionalGeometryRelationships(solAB).length, 0);

    // Parallelogram: opposite sides parallel & equal, diagonals bisect each other
    const pg = buildVerifiedConstructionTemplate("parallelogram");
    const solPG = solveGeometryConstruction(pg);
    assert.equal(solPG.errors.length, 0, `Parallelogram errors: ${solPG.errors.join("; ")}`);
    const A = solPG.entities.get("A")!.point!;
    const B = solPG.entities.get("B")!.point!;
    const C = solPG.entities.get("C")!.point!;
    const D = solPG.entities.get("D")!.point!;
    const M = solPG.entities.get("M")!.point!;
    assert.ok(Math.abs(dist(A, B) - dist(D, C)) < 1e-6, "AB must equal DC");
    assert.ok(Math.abs(dist(A, D) - dist(B, C)) < 1e-6, "AD must equal BC");
    assert.ok(dist(M, midpoint(A, C)) < 1e-6, "M must bisect diagonal AC");
    assert.ok(dist(M, midpoint(B, D)) < 1e-6, "M must bisect diagonal BD");

    // Axial symmetry: A' is strictly equidistant from axis Δ and AA' ⟂ Δ
    const ax = buildVerifiedConstructionTemplate("axial_symmetry");
    const solAX = solveGeometryConstruction(ax);
    assert.equal(solAX.errors.length, 0, `Axial symmetry errors: ${solAX.errors.join("; ")}`);
    const sA = solAX.entities.get("A")!.point!;
    const sAp = solAX.entities.get("Ap")!.point!;
    assert.ok(Math.abs(sA.x + sAp.x) < 1e-6, "Reflected x across y-axis must negate");
    assert.ok(Math.abs(sA.y - sAp.y) < 1e-6, "Reflected y across y-axis must stay equal");
    assert.equal(solAX.entities.get("rtA")?.valid, true, "AA' must be strictly perpendicular to Δ");
  });

  // 11. Full orchestrateGeneratedSlides pipeline end-to-end (geometry_construction)
  check("orchestrateGeneratedSlides preserves, sanitizes, syncs, and verifies geometry_construction slides", () => {
    const gc = buildCircumcenterConstructionData("acute");
    const res = orchestrateGeneratedSlides({
      topic: "مركز الدائرة المحيطة بالمثلث",
      rawSlides: [
        {
          title: "إنشاء مركز الدائرة المحيطة",
          layout: "geometry_construction",
          mainExpression: "OA = OB = OC",
          narration: "أولاً نرسم المثلث ABC. ثم نرسم العمود المنصف للضلع AB. وأخيراً يتقاطع المحوران في O مركز الدائرة المحيطة.",
          visualData: { geometryConstruction: gc },
        },
      ],
      audioSettings: { includeTts: true, narrationSpeed: 1.0 },
    });
    assert.equal(res.slides.length, 1);
    assert.equal(res.slides[0].layout, "geometry_construction");
    assert.equal(res.errorCount, 0, `Orchestrator errors: ${res.warnings.join("; ")}`);
    assert.ok(res.slides[0].visualData?.geometryConstruction?.stepCues?.length);
    assert.equal(res.slides[0].durationSec >= 10.5, true);
  });

  // 12. Compass ↔ Circumcircle start angle parity check
  check("Compass start angle matches circumcircle start angle strictly in screen space", () => {
    const gc = buildCircumcenterConstructionData("acute");
    const sol = solveGeometryConstruction(gc);
    const xf = createIsotropicTransform(
      { x: 40, y: 80, w: 600, h: 600 },
      { xMin: gc.xMin, xMax: gc.xMax, yMin: gc.yMin, yMax: gc.yMax }
    );
    const O = xf.toScreen(sol.entities.get("O")!.point!);
    const A = xf.toScreen(sol.entities.get("A")!.point!);
    const circAng = computeScreenStartAngleRad(O, A);
    const compassAng = Math.atan2(A.y - O.y, A.x - O.x);
    assert.ok(Math.abs(circAng - compassAng) < 1e-12, "Compass and arc start angle must match identically");

    const compassInst = gc.instruments?.find((i) => i.instrument === "compass");
    const circNode = gc.nodes.find((n) => n.kind === "circumcircle");
    assert.ok(compassInst && circNode);
    assert.equal(compassInst!.animStart, circNode!.animStart, "Compass animStart must match circumcircle animStart");
    assert.equal(compassInst!.animEnd, circNode!.animEnd, "Compass animEnd must match circumcircle animEnd");
  });

  // 13. Narration-cue sync respects sentence weights & audio duration/speed
  check("syncGeometryStepCuesToNarration and geometric narrationCue keywords work cleanly", () => {
    const gc = buildCircumcenterConstructionData("acute");
    const narration = "نحدد منتصف الضلع بالمسطرة. ثم نرسم العمود المنصف. بعد ذلك نثبّت الفرجار عند نقطة التقاطع للتحقق من تساوي الأطوال.";
    const synced = syncGeometryStepCuesToNarration(
      gc,
      narration,
      { durationSec: 12, audioBase64: "stub", audioDurationSec: 10 },
      { includeTts: true, narrationSpeed: 1.25 }
    );
    const cues = synced.stepCues || [];
    assert.ok(cues.length >= 2);
    for (let i = 1; i < cues.length; i++) {
      assert.ok(cues[i].at > cues[i - 1].at, "stepCues timestamps must be strictly increasing");
      assert.ok(cues[i].at < 1, "stepCues must lie inside [0..1)");
    }

    const state = computeNarrationCueState(narration, 0.08, 1.0, 1.0);
    assert.ok(state.cues.midpoint > 0.1 || state.cues.ruler > 0.1, "Arabic construction cue words must activate");
  });

  // 14. Additional geometry relationship checks catch fake parallel/perpendicular
  check("verifyAdditionalGeometryRelationships catches invalid parallel/perp/incenter/circumcircle", () => {
    const gc = buildCircumcenterConstructionData("acute");
    const sol = solveGeometryConstruction(gc);
    // Corrupt circumcircle radius slightly to prove verifier does not trust preset flags
    const circEnt = sol.entities.get("circumcircle")!;
    circEnt.circle = { ...circEnt.circle!, radius: circEnt.circle!.radius + 0.5 };
    const errs = verifyAdditionalGeometryRelationships(sol);
    assert.ok(errs.length >= 3, "Must flag all 3 triangle vertices when circumcircle radius is off");
  });

  // 15. mathValidator validates geometry_construction and autoFixSlide preserves metadata
  check("mathValidator flags corrupt geometry_construction and autoFixSlide preserves valid metadata", () => {
    const gc = buildCircumcenterConstructionData("right");
    const validSlide: MathSlide = {
      id: "s1",
      kicker: "هندسة",
      title: "مركز الدائرة",
      layout: "geometry_construction",
      theme: "paper",
      mainExpression: "OA = OB = OC",
      narration: "نرسم المثلث القائم ثم الأعمدة المنصفة.",
      steps: [],
      durationSec: 11,
      visualData: { geometryConstruction: gc },
    };
    const validIssues = validateSlide(validSlide).filter((i) => i.severity === "error");
    assert.equal(validIssues.length, 0, `Unexpected errors: ${validIssues.map((i) => i.message).join("; ")}`);

    const fixed = autoFixSlide(validSlide);
    assert.equal(fixed.visualData?.geometryConstruction?.activeCaseId, "right");
    assert.equal(fixed.visualData?.geometryConstruction?.cases?.length, gc.cases?.length);
    assert.equal(fixed.visualData?.geometryConstruction?.stepCues?.length, gc.stepCues?.length);

    const brokenSlide: MathSlide = {
      ...validSlide,
      visualData: {
        geometryConstruction: {
          ...gc,
          nodes: [
            { id: "A", kind: "point", x: 0, y: 0 },
            { id: "A", kind: "point", x: 1, y: 1 },
          ],
        },
      },
    };
    const brokenIssues = validateSlide(brokenSlide).filter((i) => i.severity === "error");
    assert.ok(brokenIssues.length > 0, "mathValidator must catch duplicate IDs in geometry_construction");
  });

  console.log(`\nALL ${passed} ENGINE VERIFICATION TESTS PASSED!`);
}

runTests();
