import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || "حدث خطأ غير متوقع في التطبيق.";
    try {
      const parsed = JSON.parse(message) as { error?: string; operationType?: string };
      if (parsed && typeof parsed === "object" && parsed.error) {
        if (parsed.error.toLowerCase().includes("permission") || parsed.error.includes("insufficient")) {
          message = "تعذّر الوصول إلى بيانات السحابة. تأكد من تسجيل الدخول ببريد Google المفعل وأعد المحاولة.";
        } else {
          message = parsed.error;
        }
      }
    } catch {
      // keep original message
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("App ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4 text-right">
            <h1 className="text-lg font-display font-bold text-slate-900">
              حدث عارض أثناء تشغيل الاستوديو
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">{this.state.message}</p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: "" })}
                className="min-h-[40px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-bold hover:bg-slate-800"
              >
                المحاولة مجدداً
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-bold hover:bg-slate-100"
              >
                إعادة تحميل الصفحة
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
