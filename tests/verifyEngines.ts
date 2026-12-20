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
import { sanitizeGeometryConstructionFromAI } from "../src/engine/aiDirectorSchema";
import type { ChannelBrand } from "../src/types";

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

      // AM === MB
      assert.ok(Math.abs(dist(A, M) - dist(M, B)) < 1e-6);
      // Circle passes through A, B, C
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

  // 7. Project validator blocks export on math errors & passes all 5 verified demos
  check("Validator passes all 5 demo projects and blocks corrupted equation", () => {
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
    const brokenRep = validateProjectForExport(broken);
    assert.equal(brokenRep.canExport, false, "Validator must block export on math error 2 + 2 = 99");
  });

  // 8. AI Director schema sanitizer strips unsafe operations
  check("AI Director sanitizer drops unsafe/unknown node kinds", () => {
    const clean = sanitizeGeometryConstructionFromAI({
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      nodes: [
        { id: "A", kind: "point", x: 0, y: 0 },
        { id: "evil", kind: "eval_js", text: "alert(1)" },
      ],
      instruments: [{ id: "bad", instrument: "arbitrary_script" }],
    });
    assert.ok(clean);
    assert.equal(clean!.nodes.length, 1);
    assert.equal(clean!.instruments?.length, 0);
  });

  console.log(`\nALL ${passed} ENGINE VERIFICATION TESTS PASSED!`);
}

runTests();
