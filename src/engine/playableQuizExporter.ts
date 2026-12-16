import type { MathProject } from "../types";
import { resolvePauseChallengeData, resolveViralPuzzleData } from "./visual3dAndProofs";

interface QuizQuestionItem {
  id: string;
  prompt: string;
  expr: string;
  answer: string;
  options: string[];
  explanation: string;
  seconds: number;
}

function formatMathUnicode(raw: string): string {
  return (raw || "")
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "($1) / ($2)")
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, "√($1)")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\pm/g, "±")
    .replace(/\\infty/g, "∞")
    .replace(/\\to/g, "→")
    .replace(/\^2/g, "²")
    .replace(/\^3/g, "³")
    .replace(/[{}]/g, "")
    .replace(/\\/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPlausibleOptions(answer: string, trap?: string): string[] {
  const cleanAns = formatMathUnicode(answer).trim();
  const list = new Set<string>([cleanAns]);
  if (trap && trap.trim() && trap.trim() !== cleanAns) {
    list.add(formatMathUnicode(trap.trim()));
  }
  const numMatch = cleanAns.match(/^-?\d+(?:\.\d+)?$/);
  if (numMatch) {
    const val = Number(numMatch[0]);
    const deltas = [2, -2, 10, 1, -1, 5];
    for (const d of deltas) {
      if (list.size >= 4) break;
      const candidate = String(Math.round((val + d) * 100) / 100);
      list.add(candidate);
    }
  } else {
    const fallbacks = ["غير معرّف", "0", "1", "لا يوجد حل"];
    for (const fb of fallbacks) {
      if (list.size >= 4) break;
      list.add(fb);
    }
  }
  const arr = Array.from(list).slice(0, 4);
  // Deterministic rotation so correct answer isn't always first
  const shift = cleanAns.length % arr.length;
  return [...arr.slice(shift), ...arr.slice(0, shift)];
}

function extractQuestions(project: MathProject): QuizQuestionItem[] {
  const questions: QuizQuestionItem[] = [];

  for (const slide of project.slides || []) {
    if (slide.layout === "pause_challenge") {
      const pc = resolvePauseChallengeData(slide);
      const ans = formatMathUnicode(pc.revealAnswer || "✓");
      const opts =
        pc.options && pc.options.length >= 2
          ? pc.options.map((o) => formatMathUnicode(o))
          : buildPlausibleOptions(ans);
      questions.push({
        id: slide.id,
        prompt: slide.title || "أوقف واحسب النتيجة!",
        expr: formatMathUnicode(pc.questionExpr),
        answer: ans,
        options: opts,
        explanation: pc.revealRule || slide.narration || "راجع القاعدة الذهبية!",
        seconds: Math.max(8, Math.min(45, (pc.waitSeconds || 4) * 3)),
      });
    } else if (slide.layout === "viral_puzzle") {
      const vp = resolveViralPuzzleData(slide);
      const ans = formatMathUnicode(vp.correctAnswer || "?");
      const rowText = (vp.rows || []).map((r) => `${r.expr} = ${r.result}`).join("   |   ");
      questions.push({
        id: slide.id,
        prompt: slide.title || "لغز التحدي السريع",
        expr: formatMathUnicode(rowText || slide.mainExpression || slide.title),
        answer: ans,
        options: buildPlausibleOptions(ans, vp.trapAnswer),
        explanation: vp.debateHint || slide.narration || "",
        seconds: 20,
      });
    } else if (slide.layout === "challenge_outro" && (slide.visualData?.challengeAnswer || slide.secondaryExpression)) {
      const ans = formatMathUnicode(slide.visualData?.challengeAnswer || slide.secondaryExpression || "");
      if (ans && ans !== "?") {
        questions.push({
          id: slide.id,
          prompt: slide.title || "سؤال التحدي",
          expr: formatMathUnicode(slide.mainExpression || slide.title),
          answer: ans,
          options:
            slide.visualData?.challengeOptions && slide.visualData.challengeOptions.length >= 2
              ? slide.visualData.challengeOptions.map((o) => formatMathUnicode(o))
              : buildPlausibleOptions(ans),
          explanation: slide.narration || "",
          seconds: 15,
        });
      }
    }
  }

  // Fallback: turn general solution/hook slides into interactive self-check questions
  if (questions.length === 0) {
    for (const slide of project.slides || []) {
      const expr = formatMathUnicode(slide.mainExpression || "");
      const ans = formatMathUnicode(slide.secondaryExpression || slide.badgeText || "");
      if (!expr || !ans || ans.includes("?")) continue;
      questions.push({
        id: slide.id,
        prompt: slide.title || "تطبيق الدرس",
        expr,
        answer: ans,
        options: buildPlausibleOptions(ans),
        explanation: slide.narration || "",
        seconds: 15,
      });
      if (questions.length >= 5) break;
    }
  }

  if (questions.length === 0) {
    questions.push({
      id: "default-q1",
      prompt: project.title || "تحدي الرياضيات السريع",
      expr: formatMathUnicode(project.slides[0]?.mainExpression || "6 ÷ 2(1 + 2) = ?"),
      answer: "9",
      options: ["9", "1", "6", "3"],
      explanation: "نبدأ بما داخل الأقواس (3)، ثم نقسم ونضرب من اليسار لليمين.",
      seconds: 15,
    });
  }

  return questions;
}

export function exportPlayableQuizHtml(project: MathProject): { html: string; filename: string } {
  const questions = extractQuestions(project);
  const channelName = project.brand.channelName?.trim() || "استوديو الرياضيات";
  const safeTitle = escapeHtml(project.title || "اختبار رياضيات تفاعلي");
  const safeChannel = escapeHtml(channelName);
  const dataJson = JSON.stringify(questions).replace(/</g, "\\u003c");

  const safeFileBase = (project.title || "math-quiz")
    .replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .slice(0, 40);

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — اختبار تفاعلي</title>
  <style>
    :root {
      --bg: #070b14;
      --card: #0f172a;
      --border: rgba(148, 163, 184, 0.22);
      --accent: #38bdf8;
      --gold: #facc15;
      --ok: #22c55e;
      --bad: #ef4444;
      --text: #f8fafc;
      --muted: #94a3b8;
    }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Tahoma, Arial, sans-serif; }
    body {
      margin: 0; min-height: 100vh; background: radial-gradient(circle at top, #132142, var(--bg) 65%);
      color: var(--text); display: flex; align-items: center; justify-content: center; padding: 16px;
    }
    .app {
      width: 100%; max-width: 560px; background: var(--card); border: 1px solid var(--border);
      border-radius: 24px; padding: 24px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
    .brand { font-weight: 800; font-size: 14px; color: var(--accent); }
    .timer { font-weight: 900; font-size: 15px; padding: 6px 14px; border-radius: 999px; background: rgba(250, 204, 21, 0.14); color: var(--gold); border: 1px solid rgba(250, 204, 21, 0.35); }
    .progress-wrap { height: 8px; background: rgba(255,255,255,0.08); border-radius: 999px; overflow: hidden; margin-bottom: 18px; }
    .progress-bar { height: 100%; background: linear-gradient(90deg, var(--accent), var(--gold)); width: 0%; transition: width 0.3s ease; }
    h1 { margin: 0 0 8px; font-size: 20px; line-height: 1.4; }
    .expr-box {
      direction: ltr; unicode-bidi: isolate; text-align: center; font-size: 28px; font-weight: 900;
      padding: 22px 16px; margin: 14px 0 20px; border-radius: 16px;
      background: #060b16; border: 1.5px solid rgba(56, 189, 248, 0.35); color: #ffffff;
      word-break: break-word;
    }
    .options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    @media (max-width: 460px) { .options { grid-template-columns: 1fr; } }
    button.opt {
      min-height: 52px; padding: 12px 14px; border-radius: 14px; border: 1.5px solid var(--border);
      background: rgba(255,255,255,0.04); color: var(--text); font-size: 18px; font-weight: 800;
      cursor: pointer; transition: transform 0.12s, border-color 0.2s, background 0.2s; direction: ltr;
    }
    button.opt:hover:not(:disabled) { border-color: var(--accent); background: rgba(56, 189, 248, 0.12); }
    button.opt.correct { background: rgba(34, 197, 94, 0.22); border-color: var(--ok); color: #bbf7d0; }
    button.opt.wrong { background: rgba(239, 68, 68, 0.22); border-color: var(--bad); color: #fecaca; }
    .feedback { margin-top: 16px; padding: 14px; border-radius: 14px; background: rgba(255,255,255,0.05); font-size: 14px; line-height: 1.6; display: none; }
    .next-btn {
      width: 100%; margin-top: 16px; min-height: 48px; border: none; border-radius: 14px;
      background: var(--accent); color: #05101e; font-size: 16px; font-weight: 900; cursor: pointer; display: none;
    }
    .summary { text-align: center; padding: 12px 4px; display: none; }
    .score-big { font-size: 48px; font-weight: 900; color: var(--gold); margin: 8px 0; }
    .muted { color: var(--muted); font-size: 14px; }
  </style>
</head>
<body>
  <main class="app">
    <div class="top">
      <div class="brand">${safeChannel} • اختبار تفاعلي</div>
      <div class="timer" id="timerBadge">⏱️ 15ث</div>
    </div>
    <div class="progress-wrap"><div class="progress-bar" id="progBar"></div></div>
    <div id="quizBody">
      <div class="muted" id="qCounter">السؤال 1</div>
      <h1 id="qPrompt"></h1>
      <div class="expr-box" id="qExpr"></div>
      <div class="options" id="qOptions"></div>
      <div class="feedback" id="qFeedback"></div>
      <button class="next-btn" id="nextBtn">السؤال التالي ←</button>
    </div>
    <div class="summary" id="summaryBox">
      <h2>انتهى التحدي!</h2>
      <div class="score-big" id="finalScore">0 / 0</div>
      <p class="muted" id="finalMsg"></p>
      <button class="next-btn" style="display:block" onclick="restartQuiz()">إعادة الاختبار ↻</button>
    </div>
  </main>
  <script>
    const QUESTIONS = ${dataJson};
    let idx = 0, score = 0, timeLeft = 15, timerId = null, locked = false;

    function render() {
      const q = QUESTIONS[idx];
      locked = false;
      timeLeft = q.seconds || 15;
      document.getElementById("qCounter").textContent = "السؤال " + (idx + 1) + " من " + QUESTIONS.length;
      document.getElementById("qPrompt").textContent = q.prompt;
      document.getElementById("qExpr").textContent = q.expr;
      document.getElementById("progBar").style.width = ((idx / QUESTIONS.length) * 100) + "%";
      document.getElementById("qFeedback").style.display = "none";
      document.getElementById("nextBtn").style.display = "none";
      const optsEl = document.getElementById("qOptions");
      optsEl.innerHTML = "";
      q.options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.className = "opt";
        btn.textContent = opt;
        btn.onclick = () => pick(opt, btn);
        optsEl.appendChild(btn);
      });
      startTimer();
    }

    function startTimer() {
      if (timerId) clearInterval(timerId);
      const badge = document.getElementById("timerBadge");
      badge.textContent = "⏱️ " + timeLeft + "ث";
      timerId = setInterval(() => {
        timeLeft--;
        badge.textContent = "⏱️ " + Math.max(0, timeLeft) + "ث";
        if (timeLeft <= 0) {
          clearInterval(timerId);
          if (!locked) pick(null, null);
        }
      }, 1000);
    }

    function pick(selected, btnEl) {
      if (locked) return;
      locked = true;
      if (timerId) clearInterval(timerId);
      const q = QUESTIONS[idx];
      const buttons = document.querySelectorAll("button.opt");
      buttons.forEach((b) => {
        b.disabled = true;
        if (b.textContent === q.answer) b.classList.add("correct");
      });
      const isOk = selected === q.answer;
      if (isOk) score++;
      else if (btnEl) btnEl.classList.add("wrong");

      const fb = document.getElementById("qFeedback");
      fb.innerHTML = (isOk ? "<strong style='color:#22c55e'>✓ إجابة صحيحة!</strong> " : "<strong style='color:#ef4444'>✗ الإجابة الصحيحة: " + q.answer + "</strong> ") + (q.explanation ? "<br/>" + q.explanation : "");
      fb.style.display = "block";
      const nb = document.getElementById("nextBtn");
      nb.textContent = idx === QUESTIONS.length - 1 ? "عرض النتيجة النهائية ←" : "السؤال التالي ←";
      nb.style.display = "block";
    }

    document.getElementById("nextBtn").onclick = () => {
      if (idx + 1 < QUESTIONS.length) { idx++; render(); }
      else {
        document.getElementById("quizBody").style.display = "none";
        document.getElementById("progBar").style.width = "100%";
        document.getElementById("summaryBox").style.display = "block";
        document.getElementById("finalScore").textContent = score + " / " + QUESTIONS.length;
        const pct = Math.round((score / QUESTIONS.length) * 100);
        document.getElementById("finalMsg").textContent = pct >= 80 ? "ممتاز! إتقان رائع للقاعدة الرياضية." : pct >= 50 ? "أداء جيد! راجع الأسئلة المتبقية للتفوق." : "تحدٍ جميل! حاول مرة أخرى بعد مشاهدة الدرس.";
      }
    };

    function restartQuiz() {
      idx = 0; score = 0;
      document.getElementById("summaryBox").style.display = "none";
      document.getElementById("quizBody").style.display = "block";
      render();
    }

    render();
  </script>
</body>
</html>`;

  return {
    html,
    filename: `${safeFileBase}-interactive-quiz.html`,
  };
}
