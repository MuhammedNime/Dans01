import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Film,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import type { QuotaPoolSummary, QuotaRole, QuotaStatusSnapshot } from "../types";

interface QuotaCounterModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotaStatus: QuotaStatusSnapshot | null;
  isLoading: boolean;
  onRefresh: () => void;
  onResetCooldowns: (resetCounts?: boolean) => void;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatCompactNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const ROLE_ICON: Record<QuotaRole, typeof Film> = {
  ai: Film,
  tts: Volume2,
  vision: ImageIcon,
};

const ROLE_ACCENT: Record<QuotaRole, string> = {
  ai: "text-[#DC2626] bg-red-50 border-red-200",
  tts: "text-[#0284C7] bg-sky-50 border-sky-200",
  vision: "text-violet-700 bg-violet-50 border-violet-200",
};

export function QuotaCounterModal({
  isOpen,
  onClose,
  quotaStatus,
  isLoading,
  onRefresh,
  onResetCooldowns,
}: QuotaCounterModalProps) {
  const [selectedRole, setSelectedRole] = useState<QuotaRole>("ai");
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(0);
  }, [quotaStatus]);

  useEffect(() => {
    if (!isOpen) return;
    onRefresh();
    const tick = window.setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    const poll = window.setInterval(() => onRefresh(), 8000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const pools: QuotaPoolSummary[] = quotaStatus
    ? [quotaStatus.pools.ai, quotaStatus.pools.tts, quotaStatus.pools.vision]
    : [];

  const activePool = quotaStatus ? quotaStatus.pools[selectedRole] : null;
  const anySharedProjectSuspected = pools.some((p) => p.suspectedSharedProject);
  const liveMsUntilReset = quotaStatus
    ? Math.max(0, quotaStatus.msUntilDailyReset - elapsedSec * 1000)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="عداد الحصص المجانية والمفاتيح"
        className="relative z-10 w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <Activity className="w-4.5 h-4.5" />
            </div>
            <div className="flex flex-col min-w-0">
              <h2 className="text-sm sm:text-base font-display font-bold text-slate-900 truncate">
                عداد الحصص المجانية وحالة المفاتيح
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                تتبع فوري لاستهلاك الفيديو والصوت والصور وسبب نفاد الحصة لكل مفتاح
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">تحديث</span>
            </button>
            <button
              type="button"
              onClick={() => onResetCooldowns(false)}
              title="فك التبريد المؤقت وإعادة فحص جميع المفاتيح"
              className="min-h-[36px] px-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">فك التبريد</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق عداد الحصص"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
          {!quotaStatus ? (
            <div className="py-12 text-center text-xs text-slate-500">
              جارٍ تحميل بيانات الحصص والمفاتيح من الخادم...
            </div>
          ) : (
            <>
              {/* Top Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-1">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                    المفاتيح الفريدة المحمّلة
                  </span>
                  <span className="text-lg font-mono-num font-bold text-slate-900">
                    {quotaStatus.uniqueKeysCount}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-1">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-sky-600" />
                    تجديد الحصة اليومية بعد
                  </span>
                  <span dir="ltr" className="text-lg font-mono-num font-bold text-sky-700 text-right">
                    {formatCountdown(liveMsUntilReset)}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-1">
                  <span className="text-[11px] text-slate-500">إجمالي الطلبات اليوم</span>
                  <span className="text-lg font-mono-num font-bold text-slate-900">
                    {Object.values(quotaStatus.categories).reduce((s, c) => s + c.requests, 0)}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-1">
                  <span className="text-[11px] text-slate-500">الناجحة / أخطاء 429</span>
                  <span className="text-lg font-mono-num font-bold text-slate-900">
                    <span className="text-emerald-700">
                      {Object.values(quotaStatus.categories).reduce((s, c) => s + c.successes, 0)}
                    </span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-red-600">
                      {Object.values(quotaStatus.categories).reduce((s, c) => s + c.rateLimited, 0)}
                    </span>
                  </span>
                </div>
              </div>

              {/* Shared Project Warning */}
              {anySharedProjectSuspected && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-2.5 text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1 text-xs leading-relaxed">
                    <span className="font-bold">
                      لماذا تنفد المفاتيح بسرعة من أول مشروع رغم كثرتها؟
                    </span>
                    <span>
                      رصد العداد أن عدة مفاتيح أعادت خطأ <bdi dir="ltr">429</bdi> في نفس اللحظة. في خطة Gemini المجانية، تُحسب الحصة لكل <strong>مشروع Google Cloud</strong> وليس لكل مفتاح؛ إذا أنشأت كل المفاتيح داخل مشروع واحد فإنها تتشارك نفس السقف وتنتهي معاً. كما أن توليد الصوت لكل المشاهد دفعة واحدة قد يتجاوز حد الدقيقة (<bdi dir="ltr">RPM</bdi>) مؤقتاً لـ 60 ثانية فقط.
                    </span>
                  </div>
                </div>
              )}

              {/* 3 Main Pool Cards: Video/AI, TTS/Audio, Vision */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {pools.map((pool) => {
                  const Icon = ROLE_ICON[pool.role];
                  const isSelected = selectedRole === pool.role;
                  const roleCategories = Object.values(quotaStatus.categories).filter(
                    (c) => c.role === pool.role
                  );
                  const roleRequests = roleCategories.reduce((s, c) => s + c.requests, 0);
                  const roleSuccesses = roleCategories.reduce((s, c) => s + c.successes, 0);
                  const roleRateLimited = roleCategories.reduce((s, c) => s + c.rateLimited, 0);
                  const roleItems = roleCategories.reduce((s, c) => s + c.itemsGenerated, 0);
                  const roleTokens = roleCategories.reduce(
                    (s, c) => s + c.promptTokens + c.outputTokens,
                    0
                  );
                  const usedPct =
                    pool.estimatedTotalRpd > 0
                      ? Math.min(100, Math.round((roleRequests / pool.estimatedTotalRpd) * 100))
                      : 0;
                  const minCoolLive = Math.max(0, pool.minCooldownRemainingSec - elapsedSec);

                  return (
                    <button
                      key={pool.role}
                      type="button"
                      onClick={() => setSelectedRole(pool.role)}
                      className={`text-right rounded-2xl border p-4 flex flex-col gap-3 transition-all ${
                        isSelected
                          ? "border-[#0F172A] bg-slate-50/70 ring-2 ring-[#0F172A]/10"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${ROLE_ACCENT[pool.role]}`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {pool.label}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {pool.totalKeys} مفتاح ({pool.dedicatedKeys} مخصص · {pool.sharedKeys} مشترك)
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Key health badges */}
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                          جاهز: {pool.readyKeys}
                        </span>
                        {pool.cooldownKeys > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                            تبريد دقيقة: {pool.cooldownKeys}
                            {minCoolLive > 0 ? ` (${minCoolLive}ث)` : ""}
                          </span>
                        )}
                        {pool.dailyExhaustedKeys > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-800">
                            منتهي يومياً: {pool.dailyExhaustedKeys}
                          </span>
                        )}
                        {pool.invalidKeys > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                            مرفوض: {pool.invalidKeys}
                          </span>
                        )}
                      </div>

                      {/* Estimated Quota Progress */}
                      <div className="flex flex-col gap-1.5 w-full">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600">
                            المستهلك: <strong className="font-mono-num text-slate-900">{roleRequests}</strong>
                            {roleRateLimited > 0 && (
                              <span className="text-red-600 mr-1">({roleRateLimited} حد)</span>
                            )}
                          </span>
                          <span className="text-slate-600">
                            التقدير المتبقي:{" "}
                            <strong className="font-mono-num text-emerald-700">
                              ~{pool.estimatedRemainingRpd}
                            </strong>
                            <span className="text-slate-400"> / {pool.estimatedTotalRpd}</span>
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden w-full">
                          <div
                            className={`h-full rounded-full transition-all ${
                              pool.readyKeys === 0 && pool.totalKeys > 0
                                ? "bg-red-500"
                                : usedPct > 75
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                            }`}
                            style={{ width: `${pool.totalKeys === 0 ? 0 : Math.max(4, usedPct)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            الناجح: <b className="font-mono-num text-slate-700">{roleSuccesses}</b>
                            {pool.role === "tts"
                              ? ` · مقاطع صوتية: ${roleItems}`
                              : ` · عناصر/شرائح: ${roleItems}`}
                          </span>
                          <span className="font-mono-num">
                            {formatCompactNum(roleTokens)} توكن
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Detailed Breakdown by Feature */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    تفصيل الاستهلاك حسب نوع العملية اليوم
                  </span>
                  <button
                    type="button"
                    onClick={() => onResetCooldowns(true)}
                    className="text-[11px] font-semibold text-red-600 hover:underline"
                  >
                    تصفير إحصائيات اليوم
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {Object.values(quotaStatus.categories).map((cat) => (
                    <div
                      key={cat.id}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-slate-800">{cat.label}</span>
                        {cat.lastModel && (
                          <span
                            dir="ltr"
                            className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono-num text-slate-600"
                          >
                            {cat.lastModel}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono-num text-slate-600">
                        <span>طلبات: <b className="text-slate-900">{cat.requests}</b></span>
                        <span>ناجح: <b className="text-emerald-700">{cat.successes}</b></span>
                        <span>429: <b className="text-red-600">{cat.rateLimited}</b></span>
                        <span>مُنتَج: <b className="text-sky-700">{cat.itemsGenerated}</b></span>
                        <span>توكن: <b className="text-slate-800">{formatCompactNum(cat.promptTokens + cat.outputTokens)}</b></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Per-Key Slot Table for Selected Pool */}
              {activePool && (
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      حالة المفاتيح في قسم: {activePool.label} ({activePool.totalKeys})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      لا يتم عرض المفاتيح السرية مطلقاً — معرّف رقمي آمن فقط
                    </span>
                  </div>
                  {activePool.keys.length === 0 ? (
                    <div className="p-4 text-xs text-red-700 bg-red-50">
                      لا توجد مفاتيح مضافة لهذا القسم في الخادم (Settings &gt; Secrets) أو في إعدادات بناء التطبيق (GitHub Secrets).
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      {activePool.keys.map((k) => {
                        const liveCool = Math.max(0, k.cooldownRemainingSec - elapsedSec);
                        return (
                          <div
                            key={`${activePool.role}-${k.slotId}-${k.index}`}
                            className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-num font-bold text-slate-900">
                                مفتاح #{k.index}
                              </span>
                              <span
                                dir="ltr"
                                className="text-[10px] font-mono-num text-slate-400"
                              >
                                ({k.slotId})
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] text-slate-600">
                                {k.source === "dedicated"
                                  ? "مخصص"
                                  : k.source === "both"
                                    ? "مخصص + مشترك"
                                    : "مشترك"}
                              </span>
                              {k.status === "ready" && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  جاهز
                                </span>
                              )}
                              {k.status === "rpm_cooldown" && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  تبريد دقيقة ({liveCool}ث)
                                </span>
                              )}
                              {k.status === "daily_exhausted" && (
                                <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-800 text-[10px] font-bold">
                                  منتهي يومياً
                                </span>
                              )}
                              {k.status === "invalid" && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[10px] font-bold">
                                  غير صالح (403)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] font-mono-num text-slate-600">
                              <span>طلبات: {k.requestsToday}</span>
                              <span className="text-emerald-700">نجاح: {k.successesToday}</span>
                              {k.rateLimitsToday > 0 && (
                                <span className="text-red-600">429: {k.rateLimitsToday}</span>
                              )}
                              <span>{formatCompactNum(k.tokensToday)} توكن</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
