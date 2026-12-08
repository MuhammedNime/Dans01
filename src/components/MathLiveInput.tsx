import { useEffect, useRef, useState } from "react";
import { Code2, Keyboard } from "lucide-react";
import { MathfieldElement } from "mathlive";
import "mathlive/fonts.css";
import "mathlive/static.css";

if (typeof window !== "undefined") {
  MathfieldElement.fontsDirectory = null;
  MathfieldElement.soundsDirectory = null;
}

interface MathLiveInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onFocus?: () => void;
  placeholder?: string;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}

/** Converts plain shorthand like √(x-1) or √25 or · into valid MathLive LaTeX for editing */
function shorthandToMathLiveLatex(raw: string): string {
  let s = (raw || "").trim();
  if (!s) return "";

  // Convert √(...) and √token into \sqrt{...}
  let out = "";
  let i = 0;
  while (i < s.length) {
    if (s[i] === "√") {
      const rest = s.slice(i + 1);
      if (rest.startsWith("(")) {
        let depth = 0;
        let end = -1;
        for (let k = 0; k < rest.length; k++) {
          if (rest[k] === "(") depth++;
          else if (rest[k] === ")") {
            depth--;
            if (depth === 0) {
              end = k;
              break;
            }
          }
        }
        if (end > 0) {
          out += `\\sqrt{${shorthandToMathLiveLatex(rest.slice(1, end))}}`;
          i += 1 + end + 1;
          continue;
        }
      }
      const m = rest.match(/^([A-Za-z0-9.]+)/);
      if (m) {
        out += `\\sqrt{${m[1]}}`;
        i += 1 + m[1].length;
        continue;
      }
      out += "\\sqrt{}";
      i += 1;
      continue;
    }
    out += s[i];
    i++;
  }

  s = out
    .replace(/·/g, "\\cdot ")
    .replace(/×/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/±/g, "\\pm ")
    .replace(/≠/g, "\\neq ")
    .replace(/≈/g, "\\approx ")
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/π/g, "\\pi ")
    .replace(/°/g, "^{\\circ}")
    .replace(/→/g, "\\rightarrow ")
    .replace(/←/g, "\\leftarrow ");

  return s;
}

export function MathLiveInput({
  value,
  onChange,
  onFocus,
  placeholder,
  compact = false,
  className = "",
  ariaLabel,
}: MathLiveInputProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const onChangeRef = useRef(onChange);
  const onFocusRef = useRef(onFocus);
  const [rawMode, setRawMode] = useState(false);

  onChangeRef.current = onChange;
  onFocusRef.current = onFocus;

  useEffect(() => {
    if (rawMode) {
      mfRef.current = null;
      return;
    }
    const host = hostRef.current;
    if (!host) return;

    const mf = new MathfieldElement();
    mf.mathVirtualKeyboardPolicy = "auto";
    mf.smartFence = true;
    mf.smartSuperscript = true;
    mf.setAttribute("dir", "ltr");
    if (ariaLabel) mf.setAttribute("aria-label", ariaLabel);
    if (placeholder) mf.setAttribute("placeholder", placeholder);

    mf.style.width = "100%";
    mf.style.minHeight = compact ? "38px" : "44px";
    mf.style.padding = compact ? "4px 10px" : "6px 12px";
    mf.style.fontSize = compact ? "15px" : "17px";
    mf.style.background = "transparent";
    mf.style.border = "none";
    mf.style.outline = "none";
    mf.style.color = "#0f172a";
    mf.style.display = "block";

    const initialLatex = shorthandToMathLiveLatex(value);
    mf.value = initialLatex;
    lastEmittedRef.current = value;

    const handleInput = () => {
      const nextLatex = mf.getValue("latex").trim();
      lastEmittedRef.current = nextLatex;
      onChangeRef.current(nextLatex);
    };

    const handleFocus = () => {
      onFocusRef.current?.();
    };

    mf.addEventListener("input", handleInput);
    mf.addEventListener("focus", handleFocus);

    host.innerHTML = "";
    host.appendChild(mf);
    mfRef.current = mf;

    return () => {
      mf.removeEventListener("input", handleInput);
      mf.removeEventListener("focus", handleFocus);
      if (host.contains(mf)) host.removeChild(mf);
      mfRef.current = null;
    };
  }, [rawMode, compact, ariaLabel, placeholder]);

  // Sync external value updates (switching slides, AI improve, undo/redo)
  useEffect(() => {
    const mf = mfRef.current;
    if (!mf || rawMode) return;
    if (value === lastEmittedRef.current) return;
    const targetLatex = shorthandToMathLiveLatex(value);
    if (mf.getValue("latex").trim() !== targetLatex) {
      mf.setValue(targetLatex, { silenceNotifications: true });
    }
    lastEmittedRef.current = value;
  }, [value, rawMode]);

  const toggleVirtualKeyboard = () => {
    const mf = mfRef.current;
    if (!mf) return;
    mf.focus();
    const kb = (window as unknown as { mathVirtualKeyboard?: { visible: boolean; show: () => void; hide: () => void } }).mathVirtualKeyboard;
    if (kb) {
      if (kb.visible) kb.hide();
      else kb.show();
    }
  };

  return (
    <div
      className={`flex items-center gap-1 rounded-xl border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-slate-900/15 transition-shadow ${className}`}
    >
      {rawMode ? (
        <input
          type="text"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={`flex-1 min-w-0 bg-transparent px-3 font-mono-num text-sm text-slate-900 focus:outline-none ${
            compact ? "min-h-[38px]" : "min-h-[44px]"
          }`}
        />
      ) : (
        <div
          ref={hostRef}
          dir="ltr"
          className="flex-1 min-w-0 overflow-x-auto no-scrollbar"
        />
      )}

      <div className="flex items-center gap-0.5 pl-1 shrink-0">
        {!rawMode && (
          <button
            type="button"
            onClick={toggleVirtualKeyboard}
            title="لوحة الرموز الرياضية الكاملة (MathLive)"
            aria-label="فتح لوحة الرموز الرياضية"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <Keyboard className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setRawMode((r) => !r)}
          title={rawMode ? "العودة للمحرر البصري (MathLive)" : "تحرير النص/LaTeX مباشرة"}
          aria-label="تبديل وضع الإدخال"
          className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-xs transition-colors ${
            rawMode ? "bg-slate-900 text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
