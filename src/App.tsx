import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  Activity,
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  ImagePlus,
  Images,
  Layers,
  Lightbulb,
  Loader2,
  LogIn,
  Menu,
  MessageSquare,
  Music,
  Palette,
  Play,
  Plus,
  Presentation,
  Send,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { auth, extractAuthErrorDetails, signInWithGoogleUnified, signOutUnified } from "./firebase";
import {
  buildActiveDraftCloudPayload,
  buildBrandKitCloudPayload,
  deleteProjectFromCloud,
  hydrateProjectMediaFromCloud,
  loadCloudProjects,
  loadUserSettingFromCloud,
  parseCloudBrandKit,
  saveProjectToCloud,
  saveUserSettingToCloud,
  upsertUserProfile,
  type StudioPreferencesPayload,
} from "./engine/cloudSync";
import { BrandLogoStudio } from "./components/BrandLogoStudio";
import { IdeaStudioPanel } from "./components/IdeaStudioPanel";
import { PresentationStyleGallery } from "./components/PresentationStyleGallery";
import { QuotaCounterModal } from "./components/QuotaCounterModal";
import { SlideEditor, type SlideImproveMode } from "./components/SlideEditor";
import { type PreviewSeekSignal, StagePreview } from "./components/StagePreview";
import { type SidebarSection, StudioSidebar } from "./components/StudioSidebar";
import { ThumbnailStudioModal } from "./components/ThumbnailStudioModal";
import {
  ASPECT_RATIO_OPTIONS,
  EXPORT_RESOLUTION_OPTIONS,
  resolveAspectRatio,
} from "./engine/aspectRatio";
import { MUSIC_PRESET_OPTIONS, playSfxDing } from "./engine/audioEngine";
import { blobToAudioPayload } from "./engine/audioFileUtils";
import { analyzeAndPolishSlideAudio } from "./engine/audioPolish";
import { resolveLogoSettings } from "./engine/brandLogoLayout";
import {
  auditPlanDirect,
  generateAbHooksDirect,
  generateLessonDirect,
  generateTtsDirect,
  generateYoutubeGrowthDirect,
  getClientQuotaSnapshot,
  improveSlideDirect,
  isStandaloneClientAiMode,
  planLessonChatDirect,
  resetClientQuotaCooldowns,
  verifyLessonDirect,
} from "./engine/geminiDirect";
import type { CrossSlideFactCheckResult } from "./engine/lessonSchema";
import { detectAnimatedDiagramContextMismatch } from "./engine/animatedDiagram";
import {
  getMathDomainSpec,
  inferMathDomainFromTopic,
  MATH_DOMAIN_OPTIONS,
  resolveMathDomain,
} from "./engine/mathDomains";
import { autoFixAllSlides, autoFixSlide } from "./engine/mathValidator";
import { saveOrDownloadBlob, saveOrDownloadDataUrl } from "./engine/nativeExport";
import { exportPlayableQuizHtml } from "./engine/playableQuizExporter";
import {
  deleteProjectFromDb,
  exportProjectAsJson,
  loadAutoDraft,
  loadChannelBrandKit,
  loadSavedProjects,
  loadStudioPrefsLocal,
  parseImportedProjectJson,
  saveAutoDraft,
  saveChannelBrandKit,
  saveProjectToDb,
  saveStudioPrefsLocal,
} from "./engine/projectStorage";
import { repurposeProjectToShorts } from "./engine/repurposeShorts";
import { balanceLessonPacing, clampNarrationSpeed } from "./engine/slideTiming";
import {
  auditProjectRetention,
  buildPlatformPublishingPacks,
  buildPublishingPack,
  downloadProjectEnglishSrt,
  downloadProjectSrt,
} from "./engine/subtitleExporter";
import { generateSlideThumbnail } from "./engine/thumbnailGenerator";
import {
  BACKGROUND_PATTERN_OPTIONS,
  CAPTION_STYLE_OPTIONS,
  FONT_PRESET_OPTIONS,
  PRESENTATION_STYLE_PACKS,
  PROGRESS_STYLE_OPTIONS,
  STAGE_MOTION_OPTIONS,
  TRANSITION_OPTIONS,
  buildBrandPatchForPresentationPack,
  generateUniqueVisualLook,
  stepPresentationStylePack,
  type PresentationStyleCategory,
  type VisualDirectionHint,
} from "./engine/visualDirector";
import {
  exportProjectCarouselImages,
  exportProjectPdf,
  exportProjectPptx,
  exportProjectWorksheetPdf,
  type CarouselExportResult,
} from "./engine/presentationExporter";
import {
  applyImportedSlidesToProject,
  buildScriptAiApprovedPlan,
  parseScriptTextToSlides,
} from "./engine/scriptImporter";
import { exportProjectVideo } from "./engine/videoExporter";
import { validateProjectForExport } from "./engine/projectValidator";
import { ProductionTelemetryTracker, ttsResultCache } from "./engine/productionTelemetry";
import {
  create3DDemoProject,
  createAlgebraDemoProject,
  createCalculusDemoProject,
  createCircumcenterDemoProject,
  createFractionsDemoProject,
} from "./engine/circumcenterDemo";
import { MathFactoryPanel, type DemoProjectId } from "./components/MathFactoryPanel";
import { JobsCenterModal } from "./components/JobsCenterModal";
import { jobManager } from "./engine/jobManager";
import { notificationService } from "./engine/notificationService";
import { backgroundBridge } from "./engine/backgroundBridge";
import { MultiTrackTimeline } from "./components/MultiTrackTimeline";
import { EXTRA_PRESETS, FORMAT_STYLE_OPTIONS, INITIAL_PROJECT, PRESET_TOPICS } from "./presets";
import type {
  AbHookVariant,
  AudioSettings,
  BrandVisualStyle,
  CameraMotionMode,
  CaptionHighlightStyle,
  CaptionPosition,
  ChannelBrand,
  ExportFps,
  ExportQuality,
  ExportResolution,
  GradeLevel,
  MathAccuracyMode,
  MathDomain,
  MathProject,
  MathSlide,
  MusicPreset,
  NotationMode,
  OverlaySettings,
  PlanChatMessage,
  QuestionAnalysisSummary,
  QuotaStatusSnapshot,
  SlideHeaderAlign,
  SlideTheme,
  SlideTransitionType,
  StageMotionPreset,
  VideoAspectRatio,
  VideoFormatStyle,
  VideoPlanProposal,
  ViralIdeaCard,
  YoutubeGrowthPack,
} from "./types";

type ActiveScreen = "generate" | "editor" | "preview" | "export";
type StyleMode = "smart_unique" | "alternating" | "light" | "dark" | "navy" | "chalkboard" | "paper";

interface ProblemImagePayload {
  base64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  previewUrl: string;
  name: string;
}

const MAX_HISTORY = 25;

export default function App() {
  const [project, setProject] = useState<MathProject>(INITIAL_PROJECT);
  const [savedProjects, setSavedProjects] = useState<MathProject[]>([]);
  const [hasSavedBrandKit, setHasSavedBrandKit] = useState<boolean>(() =>
    Boolean(loadChannelBrandKit())
  );
  const draftReadyRef = useRef(false);
  const isInitialMountSaveSkipRef = useRef(true);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authToast, setAuthToast] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [isExtendingLesson, setIsExtendingLesson] = useState(false);
  const [showJobsModal, setShowJobsModal] = useState(false);
  const [jobsModalTab, setJobsModalTab] = useState<"jobs" | "notifications" | "settings">("jobs");
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [activeJobCount, setActiveJobCount] = useState(0);

  const cloudBootstrapUidRef = useRef<string | null>(null);
  const lastCloudDraftHashRef = useRef<string>("");
  const lastCloudPrefsHashRef = useRef<string>("");
  const hydratedMediaIdsRef = useRef<Set<string>>(new Set());
  const latestProjectRef = useRef<MathProject>(INITIAL_PROJECT);
  const latestSavedProjectsRef = useRef<MathProject[]>([]);
  const localDraftTimestampRef = useRef<number>(0);

  useEffect(() => {
    latestProjectRef.current = project;
  }, [project]);

  useEffect(() => {
    latestSavedProjectsRef.current = savedProjects;
  }, [savedProjects]);

  useEffect(() => {
    let alive = true;
    const syncCounts = () => {
      if (!alive) return;
      setUnreadNotifCount(jobManager.getUnreadCount());
      const jobs = jobManager.getJobs();
      setActiveJobCount(
        jobs.filter((j) =>
          j.status === "RUNNING" || j.status === "QUEUED" || j.status === "RETRYING" || j.status === "WAITING_NETWORK"
        ).length
      );
    };

    jobManager.setHooks({
      onJobChanged: (job) => {
        void notificationService.syncJobNotification(job);
        void notificationService.syncJobToCloud(job);
      },
    });

    const unsub = jobManager.subscribe(syncCounts);

    void jobManager.init().then(async () => {
      syncCounts();
      const nativeJobs = await backgroundBridge.getNativeJobs();
      if (nativeJobs.length > 0) {
        await jobManager.mergeServerJobs(nativeJobs);
      }
      await notificationService.init({
        onAction: (action, payload) => {
          if (action === "pause" && payload.jobId) {
            void jobManager.pauseJob(payload.jobId);
          } else if (action === "resume" && payload.jobId) {
            void jobManager.resumeJob(payload.jobId);
          } else if (action === "cancel" && payload.jobId) {
            if (exportAbortRef.current) exportAbortRef.current.abort();
            void jobManager.cancelJob(payload.jobId);
          } else if (action === "retry" && payload.jobId) {
            void jobManager.resumeJob(payload.jobId);
            setJobsModalTab("jobs");
            setShowJobsModal(true);
          } else if (action === "preview") {
            setActiveScreen("export");
          } else if (action === "open") {
            if (payload.route === "updates") {
              setShowFactoryPanel(true);
            } else if (payload.projectId) {
              const found = latestSavedProjectsRef.current.find((p) => p.id === payload.projectId);
              if (found) {
                setProject(found);
                setActiveSlideIndex(0);
              } else if (latestProjectRef.current.id === payload.projectId) {
                setActiveScreen("editor");
              } else {
                setJobsModalTab("jobs");
                setShowJobsModal(true);
              }
            } else {
              setJobsModalTab("jobs");
              setShowJobsModal(true);
            }
          }
        },
      });
    });

    return () => {
      alive = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const localPrefs = loadStudioPrefsLocal<Partial<StudioPreferencesPayload>>();
    if (localPrefs) {
      if (typeof localPrefs.topicInput === "string") setTopicInput(localPrefs.topicInput);
      if (typeof localPrefs.slideCountMode === "string") setSlideCountMode(localPrefs.slideCountMode);
      if (typeof localPrefs.customSlideCount === "number") {
        setCustomSlideCount(Math.max(3, Math.min(120, localPrefs.customSlideCount)));
      }
      if (typeof localPrefs.styleMode === "string") setStyleMode(localPrefs.styleMode);
      if (typeof localPrefs.formatStyle === "string") setFormatStyle(localPrefs.formatStyle);
      if (typeof localPrefs.mathDomain === "string") {
        setMathDomain(resolveMathDomain(localPrefs.mathDomain));
      }
      if (typeof localPrefs.gradeLevel === "string") setGradeLevel(localPrefs.gradeLevel);
      if (typeof localPrefs.accuracyMode === "string") setAccuracyMode(localPrefs.accuracyMode);
      if (typeof localPrefs.includeVisualDiagrams === "boolean") {
        setIncludeVisualDiagrams(localPrefs.includeVisualDiagrams);
      }
      if (typeof localPrefs.includeChallengeOutro === "boolean") {
        setIncludeChallengeOutro(localPrefs.includeChallengeOutro);
      }
      if (typeof localPrefs.startFromZero === "boolean") {
        setStartFromZero(localPrefs.startFromZero);
      }
      if (typeof localPrefs.seriesCount === "number") {
        setSeriesCount(Math.max(2, Math.min(8, localPrefs.seriesCount)));
      }
    }

    Promise.all([loadSavedProjects(), loadAutoDraft()]).then(([list, draft]) => {
      if (!active) return;
      setSavedProjects(list);
      latestSavedProjectsRef.current = list;
      const savedKit = loadChannelBrandKit();
      setHasSavedBrandKit(Boolean(savedKit));
      if (draft?.project && draft.project.slides.length > 0) {
        localDraftTimestampRef.current = draft.updatedAt || 0;
        const dp = draft.project;
        const healedSlides = dp.slides.map((s) =>
          s.layout === "animated_diagram" &&
          detectAnimatedDiagramContextMismatch({
            title: s.title,
            kicker: s.kicker,
            mainExpression: s.mainExpression,
            secondaryExpression: s.secondaryExpression,
            narration: s.narration,
            steps: s.steps,
            animatedDiagram: s.visualData?.animatedDiagram,
          }).mismatch
            ? autoFixSlide(s)
            : s
        );
        const restoredProject: MathProject = {
          ...dp,
          slides: healedSlides,
          brand: {
            ...INITIAL_PROJECT.brand,
            ...dp.brand,
            audioSettings: {
              ...INITIAL_PROJECT.brand.audioSettings,
              ...(dp.brand?.audioSettings || {}),
            },
            overlaySettings: {
              ...INITIAL_PROJECT.brand.overlaySettings,
              ...(dp.brand?.overlaySettings || {}),
            },
            logoSettings: dp.brand?.logoSettings || INITIAL_PROJECT.brand.logoSettings,
          },
        };
        setProject(restoredProject);
        latestProjectRef.current = restoredProject;
        if (dp.id !== INITIAL_PROJECT.id || dp.title !== INITIAL_PROJECT.title) {
          setNoticeMsg(`تمت استعادة آخر مسودة تلقائياً: «${dp.title}».`);
        }
      } else if (savedKit?.brand) {
        setProject((prev) => ({
          ...prev,
          aspectRatio: localPrefs?.aspectRatio || prev.aspectRatio,
          exportQuality: localPrefs?.exportQuality || prev.exportQuality,
          brand: {
            ...prev.brand,
            ...savedKit.brand,
            audioSettings: {
              ...prev.brand.audioSettings,
              ...(savedKit.brand.audioSettings || {}),
            },
            overlaySettings: {
              ...prev.brand.overlaySettings,
              ...(savedKit.brand.overlaySettings || {}),
            },
            logoSettings: savedKit.brand.logoSettings || prev.brand.logoSettings,
          },
          slides: savedKit.defaultTheme
            ? prev.slides.map((s) => ({ ...s, theme: savedKit.defaultTheme! }))
            : prev.slides,
        }));
      }
      draftReadyRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!draftReadyRef.current) return;
    if (isInitialMountSaveSkipRef.current) {
      isInitialMountSaveSkipRef.current = false;
      return;
    }
    const localTimer = window.setTimeout(() => {
      saveAutoDraft(project).catch(() => {});
    }, 1000);

    let cloudTimer: number | undefined;
    if (authReady && cloudUser && cloudUser.emailVerified) {
      cloudTimer = window.setTimeout(() => {
        const draftPayload = buildActiveDraftCloudPayload(project);
        const hash = JSON.stringify(draftPayload);
        if (hash === lastCloudDraftHashRef.current) return;
        lastCloudDraftHashRef.current = hash;
        saveUserSettingToCloud(cloudUser.uid, "active_draft", draftPayload)
          .then(() => setLastSyncedAt(new Date().toISOString()))
          .catch(() => {});
      }, 2400);
    }

    return () => {
      window.clearTimeout(localTimer);
      if (cloudTimer) window.clearTimeout(cloudTimer);
    };
  }, [project, authReady, cloudUser]);

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>("generate");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sidebarRequestedSection, setSidebarRequestedSection] = useState<SidebarSection | null>(null);
  const [sidebarSectionNonce, setSidebarSectionNonce] = useState(0);
  const [showMobileMiniPreview, setShowMobileMiniPreview] = useState(true);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const [undoStack, setUndoStack] = useState<MathSlide[][]>([]);
  const [redoStack, setRedoStack] = useState<MathSlide[][]>([]);
  const lastHistoryPushRef = useRef<number>(0);

  const [seekSignal, setSeekSignal] = useState<PreviewSeekSignal | null>(null);
  const [isImprovingSlide, setIsImprovingSlide] = useState(false);
  const [showFactoryPanel, setShowFactoryPanel] = useState(false);
  const [validationReport, setValidationReport] =
    useState<import("./types").ProjectValidationReport | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [topicInput, setTopicInput] = useState("");
  const [problemImage, setProblemImage] = useState<ProblemImagePayload | null>(null);
  const problemImageInputRef = useRef<HTMLInputElement | null>(null);
  const [slideCountMode, setSlideCountMode] = useState<string>("10");
  const [customSlideCount, setCustomSlideCount] = useState<number>(35);
  const [styleMode, setStyleMode] = useState<StyleMode>("smart_unique");
  const [selectedPackId, setSelectedPackId] = useState<string>("auto");
  const [formatStyle, setFormatStyle] = useState<VideoFormatStyle>("live_solve");
  const [mathDomain, setMathDomain] = useState<MathDomain>("auto");
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>("general");

  const handleUpdateBrand = (patch: Partial<ChannelBrand>) => {
    setProject((prev) => ({ ...prev, brand: { ...prev.brand, ...patch } }));
  };

  const handleUpdateVisualStyle = (patch: Partial<BrandVisualStyle>) => {
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        visualStyle: { ...(prev.brand.visualStyle || {}), ...patch },
      },
    }));
  };

  const openVisualLabSidebar = () => {
    setSidebarRequestedSection("brand");
    setSidebarSectionNonce((n) => n + 1);
    setIsSidebarOpen(true);
  };
  const [accuracyMode, setAccuracyMode] = useState<MathAccuracyMode>("deep");
  const [includeVisualDiagrams, setIncludeVisualDiagrams] = useState(true);
  const [includeChallengeOutro, setIncludeChallengeOutro] = useState(true);
  const [startFromZero, setStartFromZero] = useState(true);
  const [autoGenerateTts, setAutoGenerateTts] = useState(false);
  const [isGeneratingLesson, setIsGeneratingLesson] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{ percent: number; stage: string } | null>(null);
  const lessonAbortRef = useRef<AbortController | null>(null);
  const [productionMode, setProductionMode] = useState<"single" | "series">("single");
  const [showPresetTopics, setShowPresetTopics] = useState(false);
  const [seriesCount, setSeriesCount] = useState<number>(3);
  const [seriesProgress, setSeriesProgress] = useState<{ current: number; total: number } | null>(null);
  const inferredTopicDomain =
    mathDomain === "auto" && topicInput.trim() ? inferMathDomainFromTopic(topicInput) : null;

  const [generateTab, setGenerateTab] = useState<"ideas" | "quick" | "discuss">("quick");
  const [planMessages, setPlanMessages] = useState<PlanChatMessage[]>([]);
  const [planInput, setPlanInput] = useState("");
  const [isPlanningChat, setIsPlanningChat] = useState(false);
  const [isAuditingPlan, setIsAuditingPlan] = useState(false);
  const [isVerifyingLesson, setIsVerifyingLesson] = useState(false);
  const [isGeneratingGrowth, setIsGeneratingGrowth] = useState(false);
  const [activeProposedPlan, setActiveProposedPlan] = useState<VideoPlanProposal | null>(null);

  const activeAspectRatio = resolveAspectRatio(project.aspectRatio);
  const activeExportQuality: ExportQuality = project.exportQuality === "720p" ? "720p" : "1080p";
  const activeVisualStyle: BrandVisualStyle = project.brand.visualStyle || {};
  const activeExportResolution: ExportResolution =
    activeVisualStyle.exportResolution || activeExportQuality;
  const activeExportFps: ExportFps = activeVisualStyle.exportFps === 60 ? 60 : 30;

  const handleChangeAspectRatio = (nextRatio: VideoAspectRatio) => {
    setProject((prev) => ({ ...prev, aspectRatio: nextRatio }));
    setExportedUrl(null);
  };

  const handleChangeExportResolution = (nextRes: ExportResolution) => {
    const compatQuality: ExportQuality = nextRes === "720p" ? "720p" : "1080p";
    setProject((prev) => ({
      ...prev,
      exportQuality: compatQuality,
      brand: {
        ...prev.brand,
        visualStyle: {
          ...(prev.brand.visualStyle || {}),
          exportResolution: nextRes,
        },
      },
    }));
    setExportedUrl(null);
  };

  const handleChangeExportFps = (nextFps: ExportFps) => {
    handleUpdateVisualStyle({ exportFps: nextFps });
    setExportedUrl(null);
  };

  const [ttsLoadingIdx, setTtsLoadingIdx] = useState<number | "all" | "missing" | null>(null);
  const [ttsBatchProgress, setTtsBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const ttsCancelRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusSnapshot | null>(null);
  const [isQuotaModalOpen, setIsQuotaModalOpen] = useState(false);
  const [isLoadingQuota, setIsLoadingQuota] = useState(false);

  const refreshQuotaStatus = async () => {
    if (isStandaloneClientAiMode()) {
      setQuotaStatus(getClientQuotaSnapshot());
      return;
    }
    setIsLoadingQuota(true);
    try {
      const res = await fetch("/api/quota-status");
      if (res.ok) {
        const data = (await res.json()) as QuotaStatusSnapshot;
        setQuotaStatus(data);
      }
    } catch {
      // ignore background status fetch failure
    } finally {
      setIsLoadingQuota(false);
    }
  };

  const handleResetQuotaCooldowns = async (resetCounts = false) => {
    if (isStandaloneClientAiMode()) {
      setQuotaStatus(resetClientQuotaCooldowns(resetCounts));
      setNoticeMsg(
        resetCounts
          ? "تم تصفير عداد الحصص وإحصائيات اليوم."
          : "تم فك التبريد المؤقت عن جميع المفاتيح لإعادة الفحص."
      );
      return;
    }
    setIsLoadingQuota(true);
    try {
      const res = await fetch("/api/quota-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetCounts }),
      });
      if (res.ok) {
        const data = (await res.json()) as QuotaStatusSnapshot;
        setQuotaStatus(data);
        setNoticeMsg(
          resetCounts
            ? "تم تصفير عداد الحصص وإحصائيات اليوم."
            : "تم فك التبريد المؤقت عن جميع المفاتيح لإعادة الفحص."
        );
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingQuota(false);
    }
  };

  useEffect(() => {
    void refreshQuotaStatus();
  }, []);

  const [isExporting, setIsExporting] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState("");
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedFilename, setExportedFilename] = useState("math-short.mp4");

  const [thumbSlideIndex, setThumbSlideIndex] = useState(0);
  const [thumbHeadline, setThumbHeadline] = useState("");
  const [isGeneratingThumb, setIsGeneratingThumb] = useState(false);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);
  const [thumbFilename, setThumbFilename] = useState("math-thumbnail.png");
  const [showThumbStudio, setShowThumbStudio] = useState(false);
  const [showAbHooksModal, setShowAbHooksModal] = useState(false);
  const [isLoadingAbHooks, setIsLoadingAbHooks] = useState(false);
  const [showShortsModal, setShowShortsModal] = useState(false);
  const [repurposedShorts, setRepurposedShorts] = useState<MathProject[]>([]);
  const [publishPlatformTab, setPublishPlatformTab] = useState<"youtube" | "facebook" | "tiktok">("youtube");
  const [showCarouselModal, setShowCarouselModal] = useState(false);
  const [carouselResult, setCarouselResult] = useState<CarouselExportResult | null>(null);
  const [showScriptImportModal, setShowScriptImportModal] = useState(false);
  const [scriptImportTitle, setScriptImportTitle] = useState("");
  const [scriptImportText, setScriptImportText] = useState("");
  const [isPreparingMissingTtsAndExport, setIsPreparingMissingTtsAndExport] = useState(false);

  useEffect(() => {
    return () => {
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
  }, [exportedUrl]);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isExportMenuOpen]);

  const applySlidesWithHistory = (
    updater: (prevSlides: MathSlide[]) => MathSlide[],
    coalesceKeystrokes = false
  ) => {
    setProject((prev) => {
      const nextSlides = updater(prev.slides);
      const now = Date.now();
      const shouldCoalesce = coalesceKeystrokes && now - lastHistoryPushRef.current < 1200;
      if (!shouldCoalesce) {
        setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), prev.slides]);
        lastHistoryPushRef.current = now;
      }
      setRedoStack([]);
      return { ...prev, slides: nextSlides };
    });
  };

  const resetHistory = () => {
    setUndoStack([]);
    setRedoStack([]);
    lastHistoryPushRef.current = 0;
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((hist) => hist.slice(0, -1));
    setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), project.slides]);
    setProject((prev) => ({ ...prev, slides: prevSnapshot }));
    setActiveSlideIndex((idx) => Math.max(0, Math.min(idx, prevSnapshot.length - 1)));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((hist) => [...hist.slice(-(MAX_HISTORY - 1)), project.slides]);
    setProject((prev) => ({ ...prev, slides: nextSnapshot }));
    setActiveSlideIndex((idx) => Math.max(0, Math.min(idx, nextSnapshot.length - 1)));
  };

  useEffect(() => {
    const prefs: StudioPreferencesPayload = {
      topicInput: topicInput.slice(0, 1200),
      slideCountMode,
      customSlideCount,
      styleMode,
      formatStyle,
      mathDomain,
      gradeLevel,
      accuracyMode,
      includeVisualDiagrams,
      includeChallengeOutro,
      startFromZero,
      seriesCount,
      aspectRatio: activeAspectRatio,
      exportQuality: activeExportQuality,
    };
    saveStudioPrefsLocal(prefs as unknown as Record<string, unknown>);

    if (!draftReadyRef.current || !authReady || !cloudUser || !cloudUser.emailVerified) return;
    const hash = JSON.stringify(prefs);
    if (hash === lastCloudPrefsHashRef.current) return;

    const timer = window.setTimeout(() => {
      lastCloudPrefsHashRef.current = hash;
      saveUserSettingToCloud(
        cloudUser.uid,
        "studio_prefs",
        prefs as unknown as Record<string, unknown>
      )
        .then(() => setLastSyncedAt(new Date().toISOString()))
        .catch(() => {});
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [
    topicInput,
    slideCountMode,
    customSlideCount,
    styleMode,
    formatStyle,
    mathDomain,
    gradeLevel,
    accuracyMode,
    includeVisualDiagrams,
    includeChallengeOutro,
    startFromZero,
    seriesCount,
    activeAspectRatio,
    activeExportQuality,
    authReady,
    cloudUser,
  ]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCloudUser(user);
      setAuthReady(true);
      void notificationService.bindUser(user?.uid ?? null, Boolean(user?.emailVerified));

      if (!user) {
        cloudBootstrapUidRef.current = null;
        return;
      }
      if (!user.emailVerified) {
        setAuthToast({
          kind: "info",
          text: `تم تسجيل الدخول (${user.email || user.displayName || "Google"})، لكن البريد غير موثّق في الحساب لتفعيل المزامنة السحابية.`,
        });
        return;
      }
      if (cloudBootstrapUidRef.current === user.uid) return;
      cloudBootstrapUidRef.current = user.uid;
      setIsSyncingCloud(true);

      try {
        await upsertUserProfile(user);
        const [cloudProjects, cloudKitDoc, cloudPrefsDoc, cloudDraftDoc] = await Promise.all([
          loadCloudProjects(user.uid),
          loadUserSettingFromCloud<Record<string, unknown>>(user.uid, "brand_kit"),
          loadUserSettingFromCloud<Record<string, unknown>>(user.uid, "studio_prefs"),
          loadUserSettingFromCloud<Record<string, unknown>>(user.uid, "active_draft"),
        ]);

        // Merge local saved projects with cloud saved projects (preserving local audio cache)
        const localList = latestSavedProjectsRef.current.length > 0
          ? latestSavedProjectsRef.current
          : await loadSavedProjects();
        const localById = new Map(localList.map((p) => [p.id, p]));
        const mergedById = new Map<string, MathProject>();

        for (const cp of cloudProjects) {
          const localMatch = localById.get(cp.id);
          if (localMatch) {
            const localAudioById = new Map(
              localMatch.slides.map((ls) => [ls.id, ls])
            );
            const mergedSlides = cp.slides.map((cs) => {
              const ls = localAudioById.get(cs.id);
              if (!ls?.audioBase64 || cs.audioBase64) return cs;
              return {
                ...cs,
                audioBase64: ls.audioBase64,
                audioMimeType: ls.audioMimeType || cs.audioMimeType,
                audioSource: ls.audioSource || cs.audioSource,
                audioDurationSec: ls.audioDurationSec || cs.audioDurationSec,
              };
            });
            const mergedProj: MathProject = {
              ...cp,
              slides: mergedSlides,
              brand: {
                ...cp.brand,
                avatarDataUrl: cp.brand?.avatarDataUrl || localMatch.brand?.avatarDataUrl,
                audioSettings: {
                  ...cp.brand?.audioSettings,
                  customMusicBase64:
                    cp.brand?.audioSettings?.customMusicBase64 ||
                    localMatch.brand?.audioSettings?.customMusicBase64,
                },
              },
            };
            mergedById.set(cp.id, mergedProj);
          } else {
            mergedById.set(cp.id, cp);
          }
        }

        // Upload local-only projects created before sign-in so nothing is lost
        const cloudIds = new Set(cloudProjects.map((cp) => cp.id));
        for (const lp of localList) {
          if (!cloudIds.has(lp.id)) {
            mergedById.set(lp.id, lp);
            await saveProjectToCloud(user.uid, lp).catch(() => {});
          }
        }

        const mergedList = Array.from(mergedById.values()).sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
        );
        setSavedProjects(mergedList);
        for (const mp of mergedList) {
          await saveProjectToDb(mp).catch(() => {});
        }

        // Sync Brand Kit
        const localKit = loadChannelBrandKit();
        const cloudKit = cloudKitDoc?.payload ? parseCloudBrandKit(cloudKitDoc.payload) : null;
        if (cloudKit) {
          saveChannelBrandKit(cloudKit.brand, cloudKit.defaultTheme);
          setHasSavedBrandKit(true);
        } else if (localKit) {
          await saveUserSettingToCloud(
            user.uid,
            "brand_kit",
            buildBrandKitCloudPayload(localKit.brand, localKit.defaultTheme)
          ).catch(() => {});
        }

        // Sync Studio Prefs
        if (cloudPrefsDoc?.payload) {
          const cp = cloudPrefsDoc.payload as Partial<StudioPreferencesPayload>;
          if (typeof cp.topicInput === "string") setTopicInput(cp.topicInput);
          if (typeof cp.slideCountMode === "string") setSlideCountMode(cp.slideCountMode);
          if (typeof cp.customSlideCount === "number") {
            setCustomSlideCount(Math.max(3, Math.min(120, cp.customSlideCount)));
          }
          if (typeof cp.styleMode === "string") setStyleMode(cp.styleMode);
          if (typeof cp.formatStyle === "string") setFormatStyle(cp.formatStyle);
          if (typeof cp.mathDomain === "string") {
            setMathDomain(resolveMathDomain(cp.mathDomain));
          }
          if (typeof cp.gradeLevel === "string") setGradeLevel(cp.gradeLevel);
          if (typeof cp.accuracyMode === "string") setAccuracyMode(cp.accuracyMode);
          if (typeof cp.includeVisualDiagrams === "boolean") {
            setIncludeVisualDiagrams(cp.includeVisualDiagrams);
          }
          if (typeof cp.includeChallengeOutro === "boolean") {
            setIncludeChallengeOutro(cp.includeChallengeOutro);
          }
          if (typeof cp.startFromZero === "boolean") {
            setStartFromZero(cp.startFromZero);
          }
          if (typeof cp.seriesCount === "number") {
            setSeriesCount(Math.max(2, Math.min(8, cp.seriesCount)));
          }
          saveStudioPrefsLocal(cloudPrefsDoc.payload);
        }

        // Sync Active Draft if cloud draft is newer or current workspace is still default
        const cloudDraftObj = cloudDraftDoc?.payload?.project as MathProject | undefined;
        const cloudDraftUpdatedMs = Number(cloudDraftDoc?.payload?.updatedAtMs || 0);
        const currentProj = latestProjectRef.current;
        const isCurrentDefault =
          currentProj.id === INITIAL_PROJECT.id && currentProj.title === INITIAL_PROJECT.title;
        if (
          cloudDraftObj &&
          Array.isArray(cloudDraftObj.slides) &&
          cloudDraftObj.slides.length > 0 &&
          (isCurrentDefault || cloudDraftUpdatedMs > localDraftTimestampRef.current + 3000)
        ) {
          const restored: MathProject = {
            ...cloudDraftObj,
            brand: {
              ...INITIAL_PROJECT.brand,
              ...(cloudDraftObj.brand || {}),
              audioSettings: {
                ...INITIAL_PROJECT.brand.audioSettings,
                ...(cloudDraftObj.brand?.audioSettings || {}),
              },
              overlaySettings: {
                ...INITIAL_PROJECT.brand.overlaySettings,
                ...(cloudDraftObj.brand?.overlaySettings || {}),
              },
              logoSettings: cloudDraftObj.brand?.logoSettings || INITIAL_PROJECT.brand.logoSettings,
            },
          };
          setProject(restored);
          await saveAutoDraft(restored).catch(() => {});
        } else if (!isCurrentDefault) {
          await saveUserSettingToCloud(
            user.uid,
            "active_draft",
            buildActiveDraftCloudPayload(currentProj)
          ).catch(() => {});
        }

        setLastSyncedAt(new Date().toISOString());
        const syncedMsg = `تم ربط حسابك (${user.email}) ومزامنة مشاريعك وإعداداتك بنجاح.`;
        setNoticeMsg(syncedMsg);
        setAuthToast({ kind: "success", text: syncedMsg });
      } catch (err) {
        console.error("Cloud bootstrap sync error:", err);
        const syncErrMsg = `تم تسجيل الدخول بحسابك (${user.email || ""})، لكن تعذّرت المزامنة السحابية الآن. سيتم الحفظ محلياً وإعادة المحاولة.`;
        setErrorMsg(syncErrMsg);
        setAuthToast({ kind: "error", text: syncErrMsg });
      } finally {
        setIsSyncingCloud(false);
      }
    });
    return () => unsub();
  }, []);

  const handleSignInGoogle = async () => {
    if (isSigningInGoogle) return;
    setErrorMsg(null);
    setAuthToast(null);
    setIsSigningInGoogle(true);
    try {
      const cred = await signInWithGoogleUnified();
      if (cred?.user) {
        if (cloudUser?.uid && cloudUser.uid !== cred.user.uid) {
          cloudBootstrapUidRef.current = null;
          setLastSyncedAt(null);
        }
        setCloudUser(cred.user);
        setAuthReady(true);
        const okMsg = cred.user.emailVerified
          ? `تم تسجيل الدخول بنجاح (${cred.user.email || cred.user.displayName || "Google"})، جارٍ مزامنة بياناتك...`
          : `تم تسجيل الدخول (${cred.user.email || cred.user.displayName || "Google"})، يرجى توثيق البريد لتفعيل المزامنة السحابية.`;
        setNoticeMsg(okMsg);
        setAuthToast({
          kind: cred.user.emailVerified ? "success" : "info",
          text: okMsg,
        });
      }
    } catch (err) {
      const { step, code, message: msg } = extractAuthErrorDetails(err);
      const lower = msg.toLowerCase();
      const diag = `[${step} | ${code}${msg ? ` | ${msg}` : ""}]`;

      if (code === "auth/popup-closed-by-user" || lower.includes("popup-closed-by-user") || code === "auth/cancelled-popup-request") {
        const msgText =
          `لم تكتمل عملية تسجيل الدخول عبر النافذة المنبثقة. إذا اخترت بريدك وعادت النافذة دون دخول، افتح التطبيق مباشرة في Chrome/Safari واسمح بالنوافذ المنبثقة وملفات الارتباط. ${diag}`;
        setErrorMsg(msgText);
        setAuthToast({ kind: "info", text: msgText });
        return;
      }

      if (lower.includes("cancel") || /\b12501\b/.test(code) || /\b12501\b/.test(msg) || lower.includes("user denied")) {
        const msgText = Capacitor.isNativePlatform()
          ? `أُلغيت أو قوطعت عملية Google Sign-In بعد اختيار الحساب (${step}). ${diag}`
          : `تم إلغاء نافذة تسجيل الدخول بحساب Google قبل إتمام التحقق. ${diag}`;
        setErrorMsg(msgText);
        setAuthToast({ kind: "info", text: msgText });
        return;
      }

      if (Capacitor.isNativePlatform()) {
        if (step === "firebase_credential") {
          const credErr = `نجح اختيار حساب Google لكن رفض Firebase Auth بيانات الاعتماد للحزمة (io.mathcraft.studio). تحقّق من تفعيل Google Sign-In ومطابقة مشروع Firebase. ${diag}`;
          setErrorMsg(credErr);
          setAuthToast({ kind: "error", text: credErr });
          return;
        }
        if (
          /\b(10|16|12500|28444)\b/.test(code) ||
          /\b(10|16|12500|28444)\b/.test(msg) ||
          lower.includes("developer_error") ||
          lower.includes("failed to authorize") ||
          lower.includes("cannot get getauthorizationresultfromintent") ||
          lower.includes("no credentials available") ||
          lower.includes("cannot find a matching credential") ||
          lower.includes("google_services") ||
          lower.includes("native_missing_web_client_id")
        ) {
          const nativeErr =
            `فشل التحقق الأصلي من Google للحزمة (io.mathcraft.studio): راجع مطابقة بصمة SHA-1 وSHA-256 وملف google-services.json ومفعّل Google Sign-In في Firebase Console. ${diag}`;
          setErrorMsg(nativeErr);
          setAuthToast({ kind: "error", text: nativeErr });
          return;
        }
        const nativeGeneric = `تعذّر تسجيل الدخول الأصلي بحساب Google (io.mathcraft.studio). ${diag}`;
        setErrorMsg(nativeGeneric);
        setAuthToast({ kind: "error", text: nativeGeneric });
        return;
      }
      if (code === "auth/unauthorized-domain" || msg.includes("unauthorized-domain")) {
        const domErr = `نطاق التطبيق الحالي (${window.location.hostname}) غير مضاف في النطاقات المصرح بها (Authorized Domains) بمشروع Firebase. ${diag}`;
        setErrorMsg(domErr);
        setAuthToast({ kind: "error", text: domErr });
        return;
      }
      if (
        code === "auth/operation-not-supported-in-this-environment" ||
        msg.includes("operation-not-supported-in-this-environment")
      ) {
        const envErr =
          `تسجيل الدخول المنبثق عبر Google غير مدعوم داخل هذه البيئة (WebView). افتح التطبيق من متصفح عادي للمزامنة السحابية. ${diag}`;
        setErrorMsg(envErr);
        setAuthToast({ kind: "error", text: envErr });
        return;
      }
      if (code === "auth/popup-blocked" || msg.includes("popup-blocked")) {
        const popErr =
          `المتصفح حظر نافذة تسجيل الدخول المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مجدداً. ${diag}`;
        setErrorMsg(popErr);
        setAuthToast({ kind: "error", text: popErr });
        return;
      }
      if (code === "auth/operation-not-allowed" || msg.includes("operation-not-allowed")) {
        const allowErr = `تسجيل الدخول بحساب Google غير مفعّل في إعدادات Firebase Authentication. ${diag}`;
        setErrorMsg(allowErr);
        setAuthToast({ kind: "error", text: allowErr });
        return;
      }
      const fallbackErr = `تعذّر تسجيل الدخول بحساب Google. ${diag}`;
      setErrorMsg(fallbackErr);
      setAuthToast({ kind: "error", text: fallbackErr });
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await notificationService.unbindCurrentUser();
      await signOutUnified();
      cloudBootstrapUidRef.current = null;
      setCloudUser(null);
      setLastSyncedAt(null);
      setNoticeMsg("تم تسجيل الخروج من الحساب السحابي مع حفظ جميع مشاريعك المحلية.");
      setAuthToast({
        kind: "info",
        text: "تم تسجيل الخروج من الحساب السحابي مع حفظ جميع مشاريعك المحلية.",
      });
    } catch (err) {
      const { code, message } = extractAuthErrorDetails(err);
      const errText = `تعذّر تسجيل الخروج [${code}${message ? ` | ${message}` : ""}].`;
      setErrorMsg(errText);
      setAuthToast({ kind: "error", text: errText });
    }
  };

  const handleSyncAllToCloud = async () => {
    if (!cloudUser || !cloudUser.emailVerified) {
      await handleSignInGoogle();
      return;
    }
    setErrorMsg(null);
    setIsSyncingCloud(true);
    try {
      await upsertUserProfile(cloudUser);
      await saveProjectToCloud(cloudUser.uid, project);
      for (const sp of savedProjects) {
        if (sp.id !== project.id) {
          await saveProjectToCloud(cloudUser.uid, sp);
        }
      }
      const currentTheme = project.slides[activeSlideIndex]?.theme || project.slides[0]?.theme;
      await saveUserSettingToCloud(
        cloudUser.uid,
        "brand_kit",
        buildBrandKitCloudPayload(project.brand, currentTheme)
      );
      await saveUserSettingToCloud(
        cloudUser.uid,
        "active_draft",
        buildActiveDraftCloudPayload(project)
      );
      setLastSyncedAt(new Date().toISOString());
      setNoticeMsg(`تم حفظ ومزامنة جميع المشاريع والهوية والمسودة بحسابك (${cloudUser.email}).`);
      void notificationService.emitEvent("sync_completed", {
        titleAr: "اكتملت المزامنة السحابية",
        titleEn: "Cloud sync completed",
        bodyAr: `تم حفظ جميع مشاريعك في حساب (${cloudUser.email}).`,
        bodyEn: `All projects synced to (${cloudUser.email}).`,
        channelId: "cloud_sync",
        projectId: project.id,
        route: "project",
      });
    } catch {
      setErrorMsg("تعذّرت مزامنة بعض العناصر مع السحابة. حاول مجدداً.");
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleDeleteSavedProject = async (id: string) => {
    setSavedProjects((prev) => prev.filter((x) => x.id !== id));
    await deleteProjectFromDb(id);
    if (cloudUser && cloudUser.emailVerified) {
      await deleteProjectFromCloud(cloudUser.uid, id).catch(() => {});
      setLastSyncedAt(new Date().toISOString());
    }
  };

  const handleProblemImageUpload = (file: File | undefined) => {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      setErrorMsg("صيغة الصورة غير مدعومة. اختر PNG أو JPG أو WebP.");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg("حجم الصورة كبير جداً. يرجى اختيار صورة أقل من 6 ميجابايت.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      if (!dataUrl || commaIdx < 0) {
        setErrorMsg("تعذّر قراءة الصورة المرفوعة.");
        return;
      }
      setErrorMsg(null);
      setProblemImage({
        base64: dataUrl.slice(commaIdx + 1),
        mimeType: file.type as ProblemImagePayload["mimeType"],
        previewUrl: dataUrl,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleCancelLessonGeneration = () => {
    lessonAbortRef.current?.abort();
    ttsCancelRef.current = true;
  };

  const requestLessonGeneration = async (
    query: string,
    chosenFormat: VideoFormatStyle,
    requestedSlideCount: number | "auto",
    attachedImage?: ProblemImagePayload | null,
    approvedPlanText?: string,
    chosenDomain?: MathDomain,
    signal?: AbortSignal
  ): Promise<{
    slides: MathSlide[];
    title: string;
    hashtags: string;
    description: string;
    visualDirection?: VisualDirectionHint;
    questionAnalysis?: QuestionAnalysisSummary;
  }> => {
    const activeDomain = resolveMathDomain(chosenDomain ?? mathDomain);
    if (isStandaloneClientAiMode()) {
      try {
        return await generateLessonDirect({
          topic: query,
          ...(attachedImage?.base64
            ? {
                imageBase64: attachedImage.base64,
                imageMimeType: attachedImage.mimeType,
              }
            : {}),
          slideCount: requestedSlideCount,
          aspectRatio: activeAspectRatio,
          styleMode,
          formatStyle: chosenFormat,
          mathDomain: activeDomain,
          gradeLevel,
          accuracyMode,
          includeVisualDiagrams,
          includeChallengeOutro,
          startFromZero,
          ...(approvedPlanText ? { approvedPlan: approvedPlanText } : {}),
          signal,
          onProgress: (percent, stage) => {
            setGenerationProgress({
              percent: Math.max(0, Math.min(100, Math.round(percent))),
              stage,
            });
          },
        });
      } finally {
        void refreshQuotaStatus();
      }
    }

    const res = await fetch("/api/generate-lesson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        topic: query,
        ...(attachedImage?.base64
          ? {
              imageBase64: attachedImage.base64,
              imageMimeType: attachedImage.mimeType,
            }
          : {}),
        slideCount: requestedSlideCount,
        aspectRatio: activeAspectRatio,
        styleMode,
        formatStyle: chosenFormat,
        mathDomain: activeDomain,
        gradeLevel,
        accuracyMode,
        includeVisualDiagrams,
        includeChallengeOutro,
        startFromZero,
        streamProgress: true,
        ...(approvedPlanText ? { approvedPlan: approvedPlanText } : {}),
      }),
    });

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/x-ndjson") && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalPayload: Record<string, unknown> | null = null;
      let streamError: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newlineIdx = buffer.indexOf("\n");
        while (newlineIdx >= 0) {
          const line = buffer.slice(0, newlineIdx).trim();
          buffer = buffer.slice(newlineIdx + 1);
          if (line) {
            try {
              const evt = JSON.parse(line) as {
                type?: string;
                percent?: number;
                stage?: string;
                data?: Record<string, unknown>;
                error?: string;
              };
              if (evt.type === "progress" && typeof evt.percent === "number") {
                setGenerationProgress({
                  percent: Math.max(0, Math.min(100, Math.round(evt.percent))),
                  stage: String(evt.stage || "جارٍ التوليد..."),
                });
              } else if (evt.type === "result" && evt.data) {
                finalPayload = evt.data;
              } else if (evt.type === "error") {
                streamError = String(evt.error || "تعذّر توليد السيناريو.");
              }
            } catch {
              // ignore malformed partial chunk
            }
          }
          newlineIdx = buffer.indexOf("\n");
        }
      }

      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer.trim()) as {
            type?: string;
            data?: Record<string, unknown>;
            error?: string;
          };
          if (evt.type === "result" && evt.data) finalPayload = evt.data;
          else if (evt.type === "error") streamError = String(evt.error || "تعذّر توليد السيناريو.");
        } catch {
          // ignore
        }
      }

      void refreshQuotaStatus();
      if (streamError) throw new Error(streamError);
      if (!finalPayload) {
        throw new Error("لم يتم استلام النتيجة النهائية من الخادم.");
      }
      return {
        slides: Array.isArray(finalPayload.slides) ? (finalPayload.slides as MathSlide[]) : [],
        title: String(finalPayload.title || ""),
        hashtags: String(finalPayload.hashtags || ""),
        description: String(finalPayload.description || ""),
        visualDirection: (finalPayload.visualDirection as VisualDirectionHint | undefined) || undefined,
        questionAnalysis:
          (finalPayload.questionAnalysis as QuestionAnalysisSummary | undefined) || undefined,
      };
    }

    const rawText = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(rawText);
    } catch {
      void refreshQuotaStatus();
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        throw new Error("خوادم الذكاء الاصطناعي تشهد ضغطاً مؤقتاً أو انتهت مهلة الاتصال. اضغط إعادة المحاولة بعد ثوانٍ.");
      }
      throw new Error(`تعذّرت قراءة استجابة الخادم (رمز ${res.status}). حاول مجدداً.`);
    }
    void refreshQuotaStatus();
    if (!res.ok) {
      throw new Error(typeof data.error === "string" ? data.error : "تعذّرت توليد السيناريو.");
    }
    return {
      slides: Array.isArray(data.slides) ? (data.slides as MathSlide[]) : [],
      title: String(data.title || ""),
      hashtags: String(data.hashtags || ""),
      description: String(data.description || ""),
      visualDirection: (data.visualDirection as VisualDirectionHint | undefined) || undefined,
      questionAnalysis: (data.questionAnalysis as QuestionAnalysisSummary | undefined) || undefined,
    };
  };

  const synthesizeTtsForSlidesBatch = async (
    targetSlides: MathSlide[],
    voiceName: string,
    audioSettings: AudioSettings,
    signal?: AbortSignal
  ): Promise<{ slides: MathSlide[]; generatedCount: number; aborted: boolean; errorMessage: string | null }> => {
    const working = [...targetSlides];
    const indices = working
      .map((s, idx) => (!s.audioBase64 && s.narration.trim() ? idx : -1))
      .filter((idx) => idx >= 0);

    if (indices.length === 0) {
      return {
        slides: balanceLessonPacing(working, audioSettings),
        generatedCount: 0,
        aborted: false,
        errorMessage: null,
      };
    }

    ttsCancelRef.current = false;
    setTtsLoadingIdx("missing");
    setTtsBatchProgress({ done: 0, total: indices.length });
    const ttsTracker = new ProductionTelemetryTracker(`tts_batch_${Date.now()}`);
    const batchStartMs = Date.now();
    let cursor = 0;
    let completed = 0;
    let generatedCount = 0;
    let cacheHits = 0;
    let apiCalls = 0;
    let retries = 0;
    let firstError: string | null = null;
    const readyTtsKeys = quotaStatus?.pools?.tts?.readyKeys ?? 1;
    const concurrency = Math.min(readyTtsKeys >= 2 ? 3 : 2, indices.length);

    const worker = async (workerOffset: number) => {
      if (workerOffset > 0) {
        await new Promise((r) => setTimeout(r, workerOffset * 220));
      }
      while (!ttsCancelRef.current && !signal?.aborted && !firstError) {
        const pos = cursor++;
        if (pos >= indices.length) break;
        const slideIdx = indices[pos];
        const slide = working[slideIdx];
        const slideVoice = slide?.voiceOverride || voiceName;
        const cacheKey = ttsResultCache.makeKey("tts", {
          text: (slide?.narration || "").trim(),
          voice: slideVoice,
          speed: audioSettings.narrationSpeed || 1,
        });
        try {
          const cachedAudio = ttsResultCache.get(cacheKey);
          if (cachedAudio && slide) {
            working[slideIdx] = {
              ...slide,
              audioBase64: cachedAudio.audioBase64,
              audioMimeType: cachedAudio.mimeType,
              audioDurationSec: cachedAudio.durationSec,
            };
            cacheHits++;
            generatedCount++;
            continue;
          }

          let updated: MathSlide | null = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              apiCalls++;
              updated = await generateTtsForSlide(slideIdx, working, slideVoice);
              break;
            } catch (slideErr) {
              retries++;
              const e = slideErr as Error & { status?: number; retryAfterSec?: number };
              const isRateLimit =
                e?.status === 429 ||
                (e?.message || "").includes("429") ||
                (e?.message || "").includes("حد الطلبات");
              const waitSec = Math.min(Math.max(e?.retryAfterSec || 10, 4), 22);
              if (
                isRateLimit &&
                attempt < 2 &&
                !ttsCancelRef.current &&
                !signal?.aborted &&
                waitSec <= 22
              ) {
                setGenerationProgress({
                  percent: 82 + Math.round((completed / indices.length) * 16),
                  stage: `انتظار ${waitSec}ث لتخفيف ضغط الصوت ثم إكمال الباقي...`,
                });
                await new Promise((r) => setTimeout(r, waitSec * 1000));
                continue;
              }
              throw slideErr;
            }
          }
          if (updated) {
            working[slideIdx] = updated;
            generatedCount++;
            if (updated.audioBase64 && updated.audioDurationSec) {
              ttsResultCache.set(cacheKey, {
                audioBase64: updated.audioBase64,
                mimeType: updated.audioMimeType || "audio/wav",
                durationSec: updated.audioDurationSec,
              });
            }
          }
          await new Promise((r) => setTimeout(r, 140));
        } catch (err) {
          firstError = err instanceof Error ? err.message : "توقف توليد الصوت التلقائي.";
          break;
        } finally {
          completed++;
          setTtsBatchProgress({ done: completed, total: indices.length });
          setGenerationProgress({
            percent: 82 + Math.round((completed / indices.length) * 16),
            stage: `توليد التعليق الصوتي (${completed}/${indices.length})...`,
          });
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: concurrency }, (_, idx) => worker(idx)));
      ttsTracker.recordStage({
        stage: "tts_batch",
        durationMs: Date.now() - batchStartMs,
        apiCalls,
        cacheHits,
        retries,
        ok: !firstError,
      });
      console.info("[telemetry] tts_batch", ttsTracker.buildReport());
      const balanced = balanceLessonPacing(working, audioSettings);
      return {
        slides: balanced,
        generatedCount,
        aborted: ttsCancelRef.current || Boolean(signal?.aborted),
        errorMessage: firstError,
      };
    } finally {
      setTtsLoadingIdx(null);
      setTtsBatchProgress(null);
      ttsCancelRef.current = false;
      void refreshQuotaStatus();
    }
  };

  const handleGenerateLesson = async (
    customTopic?: string,
    customFormat?: VideoFormatStyle,
    customApprovedPlan?: string,
    overrideSlideCount?: number | "auto",
    customDomain?: MathDomain
  ) => {
    const query = (customTopic ?? topicInput).trim();
    const chosenFormat = customFormat ?? formatStyle;
    const chosenDomain = customDomain ?? mathDomain;
    const hasAttachedImg = Boolean((!customTopic || customApprovedPlan) && problemImage?.base64);
    if (!query && !hasAttachedImg) {
      setErrorMsg("اكتب مسألة رياضيات أو ارفع صورة المسألة أولاً.");
      return;
    }

    const abortController = new AbortController();
    lessonAbortRef.current = abortController;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsGeneratingLesson(true);
    setGenerationProgress({ percent: 6, stage: "تحليل الطلب وبناء خطة المشاهد..." });
    const requestedSlideCount =
      overrideSlideCount ??
      (slideCountMode === "auto"
        ? "auto"
        : slideCountMode === "custom"
          ? Math.max(3, Math.min(120, Number(customSlideCount) || 30))
          : Number(slideCountMode) || 10);

    try {
      const payload = await requestLessonGeneration(
        query,
        chosenFormat,
        requestedSlideCount,
        hasAttachedImg ? problemImage : null,
        customApprovedPlan,
        chosenDomain,
        abortController.signal
      );

      if (payload.slides.length === 0) {
        throw new Error("لم يتم استلام أي مشاهد من النموذج. اضغط إعادة المحاولة.");
      }

      const nextTitle = String(payload.title || query || "حل المسألة من الصورة");
      const explicitPack =
        styleMode === "smart_unique" && selectedPackId !== "auto"
          ? buildBrandPatchForPresentationPack(project.brand, selectedPackId)
          : null;
      const autoVisualBundle =
        styleMode === "smart_unique" && !explicitPack
          ? generateUniqueVisualLook(project.brand, payload.visualDirection)
          : null;
      const chosenVisualSummary = explicitPack
        ? explicitPack.pack.name
        : autoVisualBundle?.labelSummary || null;
      const chosenSlideTheme = explicitPack
        ? explicitPack.suggestedSlideTheme
        : autoVisualBundle?.suggestedSlideTheme || null;
      const nextBrand: ChannelBrand = explicitPack
        ? {
            ...project.brand,
            ...explicitPack.brandPatch,
          }
        : autoVisualBundle
          ? {
              ...project.brand,
              customTheme: autoVisualBundle.customTheme,
              visualStyle: autoVisualBundle.visualStyle,
              overlaySettings: {
                ...project.brand.overlaySettings,
                ...autoVisualBundle.overlayPatch,
              },
            }
          : project.brand;
      const styledSlides = chosenSlideTheme
        ? payload.slides.map((s) => ({
            ...s,
            theme: chosenSlideTheme,
            visualData:
              (s.layout === "hero_hook" || s.layout === "challenge_outro") &&
              !s.visualData?.cardTone
                ? { ...(s.visualData || {}), cardTone: "bold_accent" as const }
                : s.visualData,
          }))
        : payload.slides;

      let finalSlides = styledSlides;
      let autoTtsSummary = "";

      if (autoGenerateTts && !abortController.signal.aborted) {
        setGenerationProgress({ percent: 82, stage: "توليد التعليق الصوتي وموازنة الإيقاع..." });
        const ttsResult = await synthesizeTtsForSlidesBatch(
          styledSlides,
          nextBrand.voiceName,
          nextBrand.audioSettings,
          abortController.signal
        );
        finalSlides = ttsResult.slides;
        if (ttsResult.errorMessage) {
          autoTtsSummary = ` (تم توليد ${ttsResult.generatedCount} مقاطع صوتية وتوقف الباقي: ${ttsResult.errorMessage})`;
        } else if (ttsResult.aborted) {
          autoTtsSummary = ` (تم توليد ${ttsResult.generatedCount} مقاطع صوتية قبل الإلغاء)`;
        } else if (ttsResult.generatedCount > 0) {
          autoTtsSummary = ` مع ${ttsResult.generatedCount} تعليقاً صوتياً وموازنة الإيقاع`;
        }
      }

      const nextProject: MathProject = {
        id: `proj-${Date.now()}`,
        title: nextTitle,
        aspectRatio: activeAspectRatio,
        exportQuality: activeExportQuality,
        hashtags: payload.hashtags,
        description: payload.description,
        questionAnalysis: payload.questionAnalysis,
        createdAt: new Date().toISOString(),
        brand: nextBrand,
        slides: finalSlides,
      };
      setProject(nextProject);
      resetHistory();
      setActiveSlideIndex(0);
      setThumbSlideIndex(0);
      setThumbPreviewUrl(null);
      setExportedUrl(null);
      setSavedProjects((prev) => [nextProject, ...prev.filter((p) => p.id !== nextProject.id)]);
      saveProjectToDb(nextProject).catch(() => {});
      if (cloudUser && cloudUser.emailVerified) {
        saveProjectToCloud(cloudUser.uid, nextProject)
          .then(() => setLastSyncedAt(new Date().toISOString()))
          .catch(() => {});
      }
      setNoticeMsg(
        chosenVisualSummary
          ? `تم توليد ${finalSlides.length} مشهداً بأسلوب (${chosenVisualSummary})${autoTtsSummary}.`
          : `تم توليد وحفظ ${finalSlides.length} مشهداً بعنوان «${nextTitle}»${autoTtsSummary}.`
      );
      setActiveScreen(window.innerWidth < 1024 ? "preview" : "editor");
    } catch (err) {
      const e = err as { name?: string; message?: string };
      const isAborted =
        abortController.signal.aborted ||
        e?.name === "AbortError" ||
        (e?.message || "").includes("REQUEST_ABORTED");
      if (isAborted) {
        setNoticeMsg("تم إلغاء توليد الدرس.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء التوليد.");
      }
    } finally {
      lessonAbortRef.current = null;
      setGenerationProgress(null);
      setIsGeneratingLesson(false);
    }
  };

  const handleSendPlanMessage = async (
    overrideText?: string,
    options?: { forceBuildPlan?: boolean }
  ) => {
    const trimmed = (overrideText ?? planInput).trim();
    if (!trimmed && !problemImage?.base64) {
      setErrorMsg("اكتب فكرتك أو رسالتك لبدء المحادثة مع الذكاء.");
      return;
    }

    const userMsg: PlanChatMessage = {
      id: `pm-u-${Date.now()}`,
      role: "user",
      text: trimmed || "اقترح لي فكرة جميلة وطريقة واضحة لشرح المسألة الظاهرة في الصورة من الصفر.",
    };
    const nextHistory = [...planMessages, userMsg];
    setPlanMessages(nextHistory);
    if (!overrideText) setPlanInput("");
    setErrorMsg(null);
    setIsPlanningChat(true);

    try {
      let resPayload: {
        chatStage: "discussing" | "plan_ready" | "execute_now";
        reply: string;
        proposedPlan: VideoPlanProposal | null;
      };
      if (isStandaloneClientAiMode()) {
        resPayload = await planLessonChatDirect({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          formatStyle,
          gradeLevel,
          mathDomain,
          hasActivePlan: Boolean(activeProposedPlan),
          activePlanTitle: activeProposedPlan?.title,
          forceBuildPlan: Boolean(options?.forceBuildPlan),
          startFromZero,
          ...(problemImage?.base64
            ? { imageBase64: problemImage.base64, imageMimeType: problemImage.mimeType }
            : {}),
        });
      } else {
        const requestBody = JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          formatStyle,
          gradeLevel,
          mathDomain,
          hasActivePlan: Boolean(activeProposedPlan),
          activePlanTitle: activeProposedPlan?.title,
          forceBuildPlan: Boolean(options?.forceBuildPlan),
          startFromZero,
          ...(problemImage?.base64
            ? { imageBase64: problemImage.base64, imageMimeType: problemImage.mimeType }
            : {}),
        });

        let lastStatus = 0;
        let data: Record<string, unknown> | null = null;
        let lastErrText = "";

        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await fetch("/api/plan-chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: requestBody,
          });
          lastStatus = res.status;
          const rawText = await res.text();
          let parsedJson: Record<string, unknown> | null = null;
          try {
            parsedJson = JSON.parse(rawText) as Record<string, unknown>;
          } catch {
            parsedJson = null;
          }

          if (res.ok && parsedJson) {
            data = parsedJson;
            break;
          }

          const transientHttp = res.status === 502 || res.status === 503 || res.status === 504;
          if (transientHttp && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1100));
            continue;
          }

          if (parsedJson && typeof parsedJson.error === "string" && parsedJson.error.trim()) {
            lastErrText = parsedJson.error.trim();
          } else if (transientHttp) {
            lastErrText =
              "خوادم الذكاء الاصطناعي تشهد ضغطاً مؤقتاً الآن. انتظر ثوانٍ واضغط إرسال مجدداً.";
          } else {
            lastErrText = `تعذّرت استجابة المحادثة (رمز ${res.status || "شبكة"}). حاول مجدداً.`;
          }
          break;
        }

        if (!data) {
          throw new Error(
            lastErrText ||
              `تعذّرت استجابة خدمة المحادثة (${lastStatus || "خطأ اتصال"}).`
          );
        }

        const rawStage = String(data.chatStage || "").trim();
        resPayload = {
          chatStage:
            rawStage === "execute_now"
              ? "execute_now"
              : rawStage === "plan_ready" || data.proposedPlan
                ? "plan_ready"
                : "discussing",
          reply: String(data.reply || ""),
          proposedPlan: (data.proposedPlan as VideoPlanProposal | undefined) || null,
        };
      }

      const effectivePlan =
        resPayload.chatStage === "discussing" && !options?.forceBuildPlan
          ? null
          : resPayload.proposedPlan;

      const assistantMsg: PlanChatMessage = {
        id: `pm-a-${Date.now()}`,
        role: "assistant",
        text: resPayload.reply || "أهلاً بك! أخبرني بما يناسبك لنكمّل النقاش.",
        stage: resPayload.chatStage,
        plan: effectivePlan,
      };
      setPlanMessages((prev) => [...prev, assistantMsg]);

      const planToExecute = effectivePlan || activeProposedPlan;
      if (effectivePlan) {
        setActiveProposedPlan(effectivePlan);
      }

      if (resPayload.chatStage === "execute_now" && planToExecute && !options?.forceBuildPlan) {
        await handleApproveAndGeneratePlan(planToExecute);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء المحادثة مع الذكاء.");
    } finally {
      setIsPlanningChat(false);
      void refreshQuotaStatus();
    }
  };

  const handleAuditProposedPlan = async () => {
    if (!activeProposedPlan || isAuditingPlan || isPlanningChat || isGeneratingLesson) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsAuditingPlan(true);
    try {
      const conversationSummary = planMessages
        .slice(-6)
        .map((m) => `${m.role === "user" ? "المستخدم" : "الذكاء"}: ${m.text}`)
        .join("\n");
      let auditedPlan: VideoPlanProposal;
      if (isStandaloneClientAiMode()) {
        auditedPlan = await auditPlanDirect({
          plan: activeProposedPlan,
          conversationSummary,
          gradeLevel,
          mathDomain,
          startFromZero,
        });
      } else {
        const res = await fetch("/api/audit-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plan: activeProposedPlan,
            conversationSummary,
            gradeLevel,
            mathDomain,
            startFromZero,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok || !data.plan || typeof data.plan !== "object") {
          throw new Error(typeof data.error === "string" ? data.error : "تعذّر تدقيق الخطة.");
        }
        auditedPlan = data.plan as VideoPlanProposal;
      }

      setActiveProposedPlan(auditedPlan);
      const verdict =
        auditedPlan.audit?.summaryVerdict ||
        "تم فحص دقة الخطة والتأكد من الشرح من الصفر والأمثلة المحلولة.";
      const auditReplyMsg: PlanChatMessage = {
        id: `pm-audit-${Date.now()}`,
        role: "assistant",
        text: `تقرير مدقّق الخطة: ${verdict}${
          auditedPlan.audit?.correctionsMade && auditedPlan.audit.correctionsMade.length > 0
            ? `\nالتصحيحات التي تم تطبيقها:\n• ${auditedPlan.audit.correctionsMade.join("\n• ")}`
            : ""
        }`,
        stage: "plan_ready",
        plan: auditedPlan,
      };
      setPlanMessages((prev) => [...prev, auditReplyMsg]);
      setNoticeMsg("تم تدقيق وتعميق الخطة بالذكاء الاصطناعي بنجاح.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تدقيق الخطة.");
    } finally {
      setIsAuditingPlan(false);
      void refreshQuotaStatus();
    }
  };

  const handleApproveAndGeneratePlan = async (plan: VideoPlanProposal) => {
    const validFormats = new Set(FORMAT_STYLE_OPTIONS.map((f) => f.value));
    const chosenFormat: VideoFormatStyle = validFormats.has(plan.formatStyle)
      ? plan.formatStyle
      : formatStyle;
    setFormatStyle(chosenFormat);

    const effectiveTopic = topicInput.trim() || plan.title;
    if (!topicInput.trim()) {
      setTopicInput(plan.title);
    }

    const planLines = [
      `العنوان المتفق عليه: ${plan.title}`,
      `أسلوب الفيديو: ${chosenFormat}`,
      ...(plan.ruleSummary
        ? [`القاعدة التأسيسية الواجب شرحها أولاً من الصفر: ${plan.ruleSummary}`]
        : []),
      ...(Array.isArray(plan.workedExamples) && plan.workedExamples.length > 0
        ? [
            `الأمثلة التطبيقية المحقّقة الواجب شرحها بالخطوات:\n${plan.workedExamples
              .map((ex, i) => `  - مثال ${i + 1}: ${ex}`)
              .join("\n")}`,
          ]
        : []),
      `الملخص: ${plan.summary}`,
      ...(Array.isArray(plan.slides)
        ? plan.slides.map(
            (s, i) =>
              `مشهد ${s.index || i + 1}: [${s.layoutHint}] ${s.title}${s.mathExample ? ` | المثال: ${s.mathExample}` : ""} — الهدف: ${s.goal}`
          )
        : []),
    ].join("\n");

    const requestedCount =
      plan.estimatedSlides && plan.estimatedSlides >= 3 && plan.estimatedSlides <= 60
        ? plan.estimatedSlides
        : undefined;

    await handleGenerateLesson(effectiveTopic, chosenFormat, planLines, requestedCount, mathDomain);
  };

  const handleProduceFromViralIdea = async (card: ViralIdeaCard) => {
    const resolvedCardDomain = resolveMathDomain(card.recommendedDomain);
    if (resolvedCardDomain !== "auto") {
      setMathDomain(resolvedCardDomain);
    }
    setFormatStyle(card.recommendedFormat);
    setTopicInput(card.title);

    const ideaBriefPlan = [
      `العنوان الإبداعي: ${card.title}`,
      `أسلوب الإخراج: ${card.archetypeLabel} (${card.recommendedFormat})`,
      `خطاف أول 3 ثوانٍ (يجب أن يفتتح الفيديو بقوة وصدمة بصرية): ${card.hook3Sec}`,
      `خطة الحركة والبصريات المقترحة: ${card.visualMotionPlan}`,
      `مسار القصة والتصاعد الدرامي:\n${card.storyBeats.map((b, i) => `${i + 1}. ${b}`).join("\n")}`,
      `سؤال وتحدي التعليقات في المشهد الختامي: ${card.commentBait}`,
      `البذرة الرياضية والتنفيذ الدقيق: ${card.promptSeed}`,
    ].join("\n\n");

    await handleGenerateLesson(
      card.title,
      card.recommendedFormat,
      ideaBriefPlan,
      card.estimatedSlides,
      resolvedCardDomain !== "auto" ? resolvedCardDomain : mathDomain
    );
  };

  const handleDiscussFromViralIdea = (card: ViralIdeaCard) => {
    const resolvedCardDomain = resolveMathDomain(card.recommendedDomain);
    if (resolvedCardDomain !== "auto") {
      setMathDomain(resolvedCardDomain);
    }
    setFormatStyle(card.recommendedFormat);
    setTopicInput(card.title);
    setPlanInput(
      `أعجبتني هذه الفكرة ونريد تطويرها قبل الإنتاج:\n«${card.title}»\nالخطاف: ${card.hook3Sec}\nالمسار: ${card.storyBeats.join(" ← ")}\nكيف نضبط المعادلات والمشاهد البصرية لها من الصفر؟`
    );
    setGenerateTab("discuss");
  };

  const handleStartNewBlankVideo = (targetScreen: ActiveScreen = "generate") => {
    const nowId = Date.now();
    const blankProject: MathProject = {
      id: `proj-${nowId}`,
      title: "فيديو جديد من الصفر",
      aspectRatio: activeAspectRatio,
      exportQuality: activeExportQuality,
      hashtags: "#رياضيات #تعليم #shorts",
      description: "",
      createdAt: new Date().toISOString(),
      brand: project.brand,
      slides: [
        {
          id: `slide-${nowId}-1`,
          layout: "hero_hook",
          theme: "light",
          kicker: "مقدمة الفيديو",
          title: "عنوان الفكرة الرئيسية",
          mainExpression: "",
          badgeText: "ابدأ من الصفر",
          narration: "",
          durationSec: 3.5,
          visualData: { hookStyle: "framed_card" },
        },
        {
          id: `slide-${nowId}-2`,
          layout: "live_solve",
          theme: "dark",
          kicker: "التأسيس والحل",
          title: "شرح القاعدة والمثال خطوة بخطوة",
          mainExpression: "",
          badgeText: "",
          narration: "",
          durationSec: 4.5,
        },
      ],
    };
    setProject(blankProject);
    resetHistory();
    setTopicInput("");
    setProblemImage(null);
    setPlanMessages([]);
    setPlanInput("");
    setActiveProposedPlan(null);
    setActiveSlideIndex(0);
    setThumbSlideIndex(0);
    setThumbPreviewUrl(null);
    setExportedUrl(null);
    setErrorMsg(null);
    setProductionMode("single");
    setActiveScreen(targetScreen);
    setGenerateTab("quick");
    setNoticeMsg("تم فتح مساحة عمل نظيفة لفيديو واحد جديد من الصفر.");
  };

  const handleGenerateSeries = async () => {
    const query = topicInput.trim();
    if (!query) {
      setErrorMsg("اكتب موضوع السلسلة أولاً لتوليد الحلقات المترابطة.");
      return;
    }
    const count = Math.max(2, Math.min(8, seriesCount));
    const perEpisodeSlides =
      slideCountMode === "auto"
        ? 10
        : slideCountMode === "custom"
          ? Math.max(4, Math.min(30, Number(customSlideCount) || 10))
          : Math.max(4, Math.min(30, Number(slideCountMode) || 10));

    const abortController = new AbortController();
    lessonAbortRef.current = abortController;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsGeneratingLesson(true);
    setSeriesProgress({ current: 1, total: count });

    const generatedProjects: MathProject[] = [];
    const coveredTitles: string[] = [];
    let rollingBrand: ChannelBrand = project.brand;
    try {
      for (let ep = 1; ep <= count; ep++) {
        if (abortController.signal.aborted) break;
        setSeriesProgress({ current: ep, total: count });
        setGenerationProgress({
          percent: Math.round(((ep - 1) / count) * 90 + 6),
          stage: `توليد الحلقة ${ep} من ${count}...`,
        });
        const prevContext =
          coveredTitles.length > 0
            ? ` الحلقات السابقة غطّت: (${coveredTitles.join(" | ")}) — ركّز هذه الحلقة على المرحلة التالية فقط دون تكرار.`
            : " هذه الحلقة الافتتاحية: ابدأ بالتأسيس من الصفر تماماً قبل الأمثلة.";
        const epTopic = `سلسلة تعليمية مترابطة حول (${query}) — الحلقة ${ep} من ${count}.${prevContext} قدّم جزءاً مستقلاً ومترابطاً بأمثلة جديدة.`;
        const payload = await requestLessonGeneration(
          epTopic,
          formatStyle,
          perEpisodeSlides,
          null,
          undefined,
          mathDomain,
          abortController.signal
        );
        if (payload.slides.length === 0) {
          throw new Error(`تعذّر توليد الحلقة ${ep}.`);
        }
        coveredTitles.push(payload.title || `الحلقة ${ep}`);
        const epExplicitPack =
          styleMode === "smart_unique" && selectedPackId !== "auto"
            ? buildBrandPatchForPresentationPack(rollingBrand, selectedPackId)
            : null;
        const epVisual =
          styleMode === "smart_unique" && !epExplicitPack
            ? generateUniqueVisualLook(rollingBrand, payload.visualDirection)
            : null;
        if (epExplicitPack) {
          rollingBrand = {
            ...rollingBrand,
            ...epExplicitPack.brandPatch,
          };
        } else if (epVisual) {
          rollingBrand = {
            ...rollingBrand,
            customTheme: epVisual.customTheme,
            visualStyle: epVisual.visualStyle,
            overlaySettings: {
              ...rollingBrand.overlaySettings,
              ...epVisual.overlayPatch,
            },
          };
        }
        const epSlideTheme = epExplicitPack
          ? epExplicitPack.suggestedSlideTheme
          : epVisual?.suggestedSlideTheme || null;
        const epSlides = epSlideTheme
          ? payload.slides.map((s) => ({ ...s, theme: epSlideTheme }))
          : payload.slides;

        const epProject: MathProject = {
          id: `proj-${Date.now()}-ep${ep}`,
          title: payload.title || `${query} (${ep}/${count})`,
          aspectRatio: activeAspectRatio,
          exportQuality: activeExportQuality,
          hashtags: payload.hashtags,
          description: payload.description,
          questionAnalysis: payload.questionAnalysis,
          createdAt: new Date(Date.now() + ep).toISOString(),
          brand: rollingBrand,
          slides: epSlides,
        };
        generatedProjects.push(epProject);
        await saveProjectToDb(epProject);
        if (cloudUser && cloudUser.emailVerified) {
          await saveProjectToCloud(cloudUser.uid, epProject).catch(() => {});
          setLastSyncedAt(new Date().toISOString());
        }
        setSavedProjects((prev) => [epProject, ...prev.filter((p) => p.id !== epProject.id)]);
      }

      if (generatedProjects.length > 0) {
        const firstEp = generatedProjects[0];
        setProject(firstEp);
        resetHistory();
        setActiveSlideIndex(0);
        setThumbSlideIndex(0);
        setThumbPreviewUrl(null);
        setExportedUrl(null);
        setNoticeMsg(
          `تم توليد وحفظ سلسلة من ${generatedProjects.length} حلقات مترابطة في مكتبتك${cloudUser ? " والسحابة" : " المحلية"} (بإمكانك التنقل بينها من القائمة الجانبية).`
        );
        setActiveScreen(window.innerWidth < 1024 ? "preview" : "editor");
      }
    } catch (err) {
      const e = err as { name?: string; message?: string };
      const isAborted =
        abortController.signal.aborted ||
        e?.name === "AbortError" ||
        (e?.message || "").includes("REQUEST_ABORTED");
      if (isAborted) {
        setNoticeMsg(
          generatedProjects.length > 0
            ? `تم إلغاء السلسلة مع حفظ ${generatedProjects.length} حلقات مكتملة.`
            : "تم إلغاء توليد السلسلة."
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? `${err.message}${generatedProjects.length > 0 ? ` (تم حفظ ${generatedProjects.length} حلقات)` : ""}`
            : "تعذّر إكمال توليد السلسلة."
        );
      }
    } finally {
      lessonAbortRef.current = null;
      setGenerationProgress(null);
      setIsGeneratingLesson(false);
      setSeriesProgress(null);
    }
  };

  const handleExtendLesson = async (extraCount = 4) => {
    if (isExtendingLesson || isGeneratingLesson) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsExtendingLesson(true);
    try {
      const outline = project.slides
        .map(
          (s, idx) =>
            `(${idx + 1}) ${s.title || s.kicker}: ${s.mainExpression || ""}${s.secondaryExpression ? ` => ${s.secondaryExpression}` : ""}`
        )
        .join(" | ")
        .slice(0, 1200);
      const extendTopic = `تمديد مباشر ومتصل للدرس الحالي «${project.title}» بإضافة ${extraCount} مشاهد جديدة تبدأ مباشرة بعد المشهد الأخير بدون تكرار المقدمة. المشاهد الحالية: ${outline}`;
      const extendPlan = [
        `المطلوب: توليد ${extraCount} مشاهد تكميلية تمتد بسلاسة بعد آخر مشهد (${project.slides[project.slides.length - 1]?.title || ""})`,
        `أكمل الشرح بمثال تطبيقي أعمق أو حالة خاصة مرتبطة بنفس الموضوع ثم تحقق سريع أو تمرين إضافي.`,
        `لا تُكرّر العنوان الافتتاحي أو الخطوات السابقة؛ اجعل المشاهد امتداداً مباشراً للدرس.`,
      ].join("\n");

      const payload = await requestLessonGeneration(
        extendTopic,
        formatStyle,
        Math.max(3, Math.min(12, extraCount)),
        null,
        extendPlan,
        mathDomain
      );

      if (payload.slides.length === 0) {
        throw new Error("لم يتم استلام مشاهد إضافية للتمديد.");
      }

      const startIdx = project.slides.length;
      const stampedExtras: MathSlide[] = payload.slides.map((s, i) => ({
        ...s,
        id: `slide-ext-${Date.now()}-${i}`,
      }));

      applySlidesWithHistory((prevSlides) => [...prevSlides, ...stampedExtras], false);
      setActiveSlideIndex(startIdx);
      setExportedUrl(null);
      setNoticeMsg(`تم تمديد الدرس بإضافة ${stampedExtras.length} مشاهد متصلة بنجاح.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تمديد الدرس.");
    } finally {
      setIsExtendingLesson(false);
    }
  };

  const handleVerifyCurrentLesson = async () => {
    if (isVerifyingLesson || isGeneratingLesson || project.slides.length === 0) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsVerifyingLesson(true);
    try {
      let result: {
        slides: MathSlide[];
        repairedCount: number;
        factCheck: CrossSlideFactCheckResult;
      };
      if (isStandaloneClientAiMode()) {
        result = await verifyLessonDirect({
          title: project.title,
          slides: project.slides,
          questionAnalysis: project.questionAnalysis as Record<string, unknown> | undefined,
          mathDomain,
          startFromZero,
        });
      } else {
        const res = await fetch("/api/verify-lesson", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: project.title,
            slides: project.slides,
            questionAnalysis: project.questionAnalysis,
            mathDomain,
            startFromZero,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok || !Array.isArray(data.slides)) {
          throw new Error(typeof data.error === "string" ? data.error : "تعذّر تدقيق الدرس بالذكاء.");
        }
        result = {
          slides: data.slides as MathSlide[],
          repairedCount: Number(data.repairedCount || 0),
          factCheck: data.factCheck as CrossSlideFactCheckResult,
        };
      }

      if (result.repairedCount > 0) {
        applySlidesWithHistory(() => result.slides, false);
        setExportedUrl(null);
      }

      const fc = result.factCheck;
      setProject((prev) => {
        const prevQa = prev.questionAnalysis;
        const nextQa: QuestionAnalysisSummary = {
          coreQuestion: prevQa?.coreQuestion || prev.title,
          mathDomain: prevQa?.mathDomain || String(mathDomain),
          ...(prevQa?.foundationalRule ? { foundationalRule: prevQa.foundationalRule } : {}),
          solvedStepsCheck: prevQa?.solvedStepsCheck || fc.verifiedSummary,
          exactFinalAnswer: prevQa?.exactFinalAnswer || "",
          ...(prevQa?.strictScopeRule ? { strictScopeRule: prevQa.strictScopeRule } : {}),
          workedExamples:
            fc.workedExamples && fc.workedExamples.length > 0
              ? fc.workedExamples
              : prevQa?.workedExamples,
          verificationBadges: {
            mathVerified: fc.mathVerified && result.repairedCount >= 0,
            fromZeroVerified: fc.fromZeroVerified,
            examplesVerified: fc.examplesVerified,
          },
          verificationNotes: [fc.verifiedSummary, ...(fc.verificationNotes || [])]
            .filter(Boolean)
            .slice(0, 6),
          verifiedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          slides: result.repairedCount > 0 ? result.slides : prev.slides,
          questionAnalysis: nextQa,
        };
      });

      const summaryParts = [
        fc.verifiedSummary || "اكتمل التدقيق الرياضي الشامل للدرس.",
        result.repairedCount > 0 ? `تم إصلاح ${result.repairedCount} مشهد تلقائياً.` : "جميع المشاهد سليمة.",
      ];
      setNoticeMsg(summaryParts.join(" "));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تدقيق المعلومات والأمثلة.");
    } finally {
      setIsVerifyingLesson(false);
      void refreshQuotaStatus();
    }
  };

  const handleImproveSlide = async (idx: number, mode: SlideImproveMode) => {
    const targetSlide = project.slides[idx];
    if (!targetSlide) return;

    const lessonContext = {
      slideIndex: idx,
      totalSlides: project.slides.length,
      projectDescription: project.description || "",
      mathDomain,
      neighborOutline: project.slides.map(
        (s, sIdx) =>
          `مشهد ${sIdx + 1} [${s.layout}]: ${s.title || ""}${s.mainExpression ? ` (${s.mainExpression})` : ""}`
      ),
    };

    setErrorMsg(null);
    setNoticeMsg(null);
    setIsImprovingSlide(true);
    try {
      let improved: MathSlide | undefined;
      if (isStandaloneClientAiMode()) {
        improved = await improveSlideDirect({
          slide: targetSlide,
          projectTitle: project.title,
          mode,
          lessonContext,
        });
      } else {
        const res = await fetch("/api/improve-slide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slide: targetSlide,
            projectTitle: project.title,
            mode,
            lessonContext,
          }),
        });
        const rawText = await res.text();
        let data: Record<string, unknown> = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          throw new Error("استجابة غير صالحة من خدمة التحسين.");
        }
        if (!res.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "تعذّر تحسين المشهد.");
        }
        improved = data.slide as MathSlide | undefined;
      }

      if (!improved) {
        throw new Error("لم تُستلم بيانات المشهد المحسّن.");
      }
      applySlidesWithHistory(
        (prevSlides) =>
          prevSlides.map((s, i) =>
            i === idx
              ? {
                  ...improved,
                  id: s.id,
                  audioBase64: mode === "rewrite_narration" ? undefined : s.audioBase64,
                  audioDurationSec: mode === "rewrite_narration" ? undefined : s.audioDurationSec,
                }
              : s
          ),
        false
      );
      setNoticeMsg("تم تحسين المشهد بالذكاء الاصطناعي بنجاح.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تحسين المشهد.");
    } finally {
      setIsImprovingSlide(false);
      void refreshQuotaStatus();
    }
  };

  const generateTtsForSlide = async (
    idx: number,
    slidesSnapshot?: MathSlide[],
    voiceNameOverride?: string
  ): Promise<MathSlide | null> => {
    const targetSlides = slidesSnapshot || project.slides;
    const slide = targetSlides[idx];
    if (!slide || !slide.narration.trim()) return null;
    const chosenVoiceName = voiceNameOverride || slide.voiceOverride || project.brand.voiceName;

    let audioBase64 = "";
    if (isStandaloneClientAiMode()) {
      const ttsRes = await generateTtsDirect({
        text: slide.narration,
        voiceName: chosenVoiceName,
      });
      audioBase64 = ttsRes.audioBase64;
    } else {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: slide.narration,
          voiceName: chosenVoiceName,
        }),
      });
      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error("استجابة غير صالحة من خدمة الصوت. حاول مجدداً.");
      }
      if (!res.ok) {
        const err = new Error(
          typeof data.error === "string" ? data.error : "فشل توليد الصوت."
        ) as Error & { status?: number; retryAfterSec?: number };
        err.status = res.status;
        if (typeof data.retryAfterSec === "number") {
          err.retryAfterSec = data.retryAfterSec;
        }
        throw err;
      }
      audioBase64 = String(data.audioBase64 || "");
    }

    const analyzed = await analyzeAndPolishSlideAudio(audioBase64, "audio/wav", {
      trimSilence: project.brand.audioSettings?.autoTrimSilence !== false,
    });
    return {
      ...slide,
      audioBase64: analyzed.base64,
      audioMimeType: analyzed.mimeType,
      audioSource: "tts",
      audioDurationSec: Math.max(2.0, analyzed.durationSec + 0.35),
      audioEnergyProfile: analyzed.energyProfile,
      audioSpeechRange: analyzed.speechRange,
    };
  };

  const handleGenerateSlideTts = async (idx: number) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setTtsLoadingIdx(idx);
    try {
      const updated = await generateTtsForSlide(idx);
      if (updated) {
        setProject((prev) => ({
          ...prev,
          slides: prev.slides.map((s, i) => (i === idx ? updated : s)),
        }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء توليد الصوت.");
    } finally {
      setTtsLoadingIdx(null);
      void refreshQuotaStatus();
    }
  };

  const handleCancelTtsBatch = () => {
    ttsCancelRef.current = true;
  };

  const runBatchedTts = async (targetIndices: number[], mode: "all" | "missing") => {
    if (targetIndices.length === 0) {
      setNoticeMsg("جميع المشاهد تحتوي على تعليق صوتي بالفعل.");
      return;
    }

    setErrorMsg(null);
    setNoticeMsg(null);
    ttsCancelRef.current = false;
    setTtsLoadingIdx(mode);
    setTtsBatchProgress({ done: 0, total: targetIndices.length });

    const snapshot = [...project.slides];
    let cursor = 0;
    let completed = 0;
    let succeeded = 0;
    let firstError: unknown = null;
    const concurrency = Math.min(2, targetIndices.length);

    const worker = async (workerOffset: number) => {
      if (workerOffset > 0) {
        await new Promise((r) => setTimeout(r, workerOffset * 260));
      }
      while (!ttsCancelRef.current && !firstError) {
        const nextIdxPos = cursor++;
        if (nextIdxPos >= targetIndices.length) break;
        const slideIdx = targetIndices[nextIdxPos];
        try {
          let updated: MathSlide | null = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              updated = await generateTtsForSlide(
                slideIdx,
                snapshot,
                snapshot[slideIdx]?.voiceOverride || project.brand.voiceName
              );
              break;
            } catch (slideErr) {
              const e = slideErr as Error & { status?: number; retryAfterSec?: number };
              const isRateLimit = e?.status === 429 || (e?.message || "").includes("429") || (e?.message || "").includes("حد الطلبات");
              const waitSec = Math.min(Math.max(e?.retryAfterSec || 10, 4), 22);
              if (isRateLimit && attempt < 2 && !ttsCancelRef.current && waitSec <= 22) {
                setNoticeMsg(`ضغط حصة الدقيقة (RPM) — انتظار تلقائي ${waitSec}ث لإكمال الصوت...`);
                await new Promise((r) => setTimeout(r, waitSec * 1000));
                continue;
              }
              throw slideErr;
            }
          }
          if (updated) {
            succeeded++;
            setProject((prev) => ({
              ...prev,
              slides: prev.slides.map((s, i) => (i === slideIdx ? updated : s)),
            }));
          }
          await new Promise((r) => setTimeout(r, 180));
        } catch (err) {
          if (!firstError) firstError = err;
          break;
        } finally {
          completed++;
          setTtsBatchProgress({ done: completed, total: targetIndices.length });
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: concurrency }, (_, idx) => worker(idx)));
      if (firstError) {
        setErrorMsg(firstError instanceof Error ? firstError.message : "توقف توليد الصوت بسبب خطأ.");
      } else if (ttsCancelRef.current) {
        setNoticeMsg(`تم إيقاف التوليد بعد إنجاز ${succeeded} مشاهد.`);
      } else {
        setNoticeMsg(
          mode === "missing"
            ? `تم توليد التعليق الصوتي لـ ${succeeded} مشاهد ناقصة.`
            : "اكتمل توليد التعليق الصوتي لجميع المشاهد."
        );
      }
    } finally {
      setTtsLoadingIdx(null);
      setTtsBatchProgress(null);
      ttsCancelRef.current = false;
      void refreshQuotaStatus();
    }
  };

  const handleGenerateMissingTts = async () => {
    const missing = project.slides
      .map((s, idx) => (!s.audioBase64 && s.narration.trim() ? idx : -1))
      .filter((idx) => idx >= 0);
    await runBatchedTts(missing, "missing");
  };

  const handleGenerateAllTts = async () => {
    const allIndices = project.slides
      .map((s, idx) => (s.narration.trim() ? idx : -1))
      .filter((idx) => idx >= 0);
    await runBatchedTts(allIndices, "all");
  };

  const handleUpdateSlide = (idx: number, patch: Partial<MathSlide>) => {
    applySlidesWithHistory(
      (prevSlides) => prevSlides.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
      true
    );
  };

  const handleAutoFixAllSlides = () => {
    applySlidesWithHistory((prevSlides) => autoFixAllSlides(prevSlides), false);
    setNoticeMsg("تم إصلاح التنسيقات والحسابات التلقائية في الدرس.");
  };

  const handleUnifyTheme = (theme: SlideTheme) => {
    applySlidesWithHistory(
      (prevSlides) => prevSlides.map((s) => ({ ...s, theme })),
      false
    );
    const themeName =
      theme === "light"
        ? "الفاتح"
        : theme === "dark"
          ? "الداكن"
          : theme === "navy"
            ? "الكحلي"
            : "السبورة";
    setNoticeMsg(`تم توحيد ثيم جميع المشاهد إلى الثيم ${themeName}.`);
  };

  const handleBalancePacing = () => {
    applySlidesWithHistory(
      (prevSlides) => balanceLessonPacing(prevSlides, project.brand.audioSettings),
      false
    );
    setNoticeMsg("تمت موازنة مدد وإيقاع جميع المشاهد تلقائياً وفق النص والصوت.");
  };

  const handleAddSlide = () => {
    const nextNum = project.slides.length + 1;
    const newSlide: MathSlide = {
      id: `slide-${Date.now()}`,
      layout: "step_equation",
      theme: project.slides[activeSlideIndex]?.theme === "light" ? "dark" : "light",
      kicker: `المشهد ${nextNum}`,
      title: `عنوان المشهد ${nextNum}`,
      mainExpression: "",
      secondaryExpression: "",
      accentPart: "",
      badgeText: "",
      narration: "",
      durationSec: 4,
    };
    const nextLength = project.slides.length + 1;
    applySlidesWithHistory((prevSlides) => [...prevSlides, newSlide], false);
    setActiveSlideIndex(nextLength - 1);
  };

  const handleDuplicateSlide = (idx: number) => {
    const src = project.slides[idx];
    if (!src) return;
    const cloned: MathSlide = {
      ...src,
      id: `slide-${Date.now()}-copy`,
      title: src.title ? `${src.title} (نسخة)` : "نسخة مشهد",
      steps: src.steps ? src.steps.map((st) => ({ ...st })) : undefined,
      stripItems: src.stripItems ? src.stripItems.map((it) => ({ ...it })) : undefined,
      visualData: src.visualData
        ? {
            ...src.visualData,
            traditionalLines: src.visualData.traditionalLines
              ? [...src.visualData.traditionalLines]
              : undefined,
            morphStages: src.visualData.morphStages
              ? src.visualData.morphStages.map((ms) => ({ ...ms }))
              : undefined,
          }
        : undefined,
    };
    applySlidesWithHistory((prevSlides) => {
      const next = [...prevSlides];
      next.splice(idx + 1, 0, cloned);
      return next;
    }, false);
    setActiveSlideIndex(idx + 1);
    setNoticeMsg("تم تكرار المشهد بنجاح.");
  };

  const handleDeleteSlide = (idx: number) => {
    if (project.slides.length <= 1) return;
    const remainingCount = project.slides.length - 1;
    applySlidesWithHistory((prevSlides) => prevSlides.filter((_, i) => i !== idx), false);
    setActiveSlideIndex(Math.max(0, Math.min(idx, remainingCount - 1)));
  };

  const handleMoveSlide = (from: number, to: number) => {
    if (to < 0 || to >= project.slides.length) return;
    applySlidesWithHistory((prevSlides) => {
      const next = [...prevSlides];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    }, false);
    setActiveSlideIndex(to);
  };

  const handleSeekMorphRow = (stageIndex: number, totalStages: number) => {
    const activeSlide = project.slides[activeSlideIndex];
    if (!activeSlide) return;
    const duration = Math.max(1.5, activeSlide.audioDurationSec || activeSlide.durationSec || 4);
    let targetProgress = 0.5;
    if (activeSlide.layout === "live_solve" || activeSlide.layout === "long_division") {
      const count = Math.max(1, totalStages);
      targetProgress = Math.min(0.92, 0.08 + ((stageIndex + 0.82) / count) * 0.82);
    } else {
      const transitions = Math.max(1, totalStages - 1);
      targetProgress =
        stageIndex <= 0 ? 0.08 : Math.min(0.96, (stageIndex - 1 + 0.84) / transitions);
    }
    setSeekSignal({
      slideIndex: activeSlideIndex,
      timeSec: targetProgress * duration,
      nonce: Date.now() + Math.random(),
    });
  };

  const customMusicInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingCustomMusic, setIsUploadingCustomMusic] = useState(false);

  const handleUpdateAudioSettings = (patch: Partial<AudioSettings>) => {
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        audioSettings: { ...prev.brand.audioSettings, ...patch },
      },
    }));
  };

  const handleUploadCustomMusic = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsUploadingCustomMusic(true);
    try {
      const payload = await blobToAudioPayload(file);
      handleUpdateAudioSettings({
        musicEnabled: true,
        customMusicBase64: payload.base64,
        customMusicName: file.name,
      });
      setNoticeMsg(`تم رفع الملف الصوتي للخلفية: ${file.name}`);
    } catch {
      setErrorMsg("تعذّر قراءة الملف الصوتي للخلفية. تأكد أنه بصيغة MP3 أو WAV أو M4A.");
    } finally {
      setIsUploadingCustomMusic(false);
    }
  };

  const handleUpdateOverlaySettings = (patch: Partial<OverlaySettings>) => {
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        overlaySettings: { ...prev.brand.overlaySettings, ...patch },
      },
    }));
  };

  const handleLoadDemoProject = (demoId: DemoProjectId) => {
    const base = project.brand;
    const next =
      demoId === "circumcenter"
        ? createCircumcenterDemoProject(base)
        : demoId === "algebra"
          ? createAlgebraDemoProject(base)
          : demoId === "calculus"
            ? createCalculusDemoProject(base)
            : demoId === "fractions"
              ? createFractionsDemoProject(base)
              : create3DDemoProject(base);
    setProject(next);
    setActiveSlideIndex(demoId === "circumcenter" ? 1 : 0);
    setActiveScreen("editor");
    setSeekSignal({ slideIndex: demoId === "circumcenter" ? 1 : 0, timeSec: 0, nonce: Date.now() });
    const report = validateProjectForExport(next);
    setValidationReport(report);
    setNoticeMsg(`تم تحميل مشروع الاختبار الموثّق: ${next.title}`);
    setErrorMsg(null);
  };

  const handleRunValidation = () => {
    const report = validateProjectForExport(project);
    setValidationReport(report);
    if (report.ok) {
      setNoticeMsg("جميع الفحوصات الرياضية والهندسية ناجحة ✓");
      setErrorMsg(null);
    } else {
      setErrorMsg(`تم اكتشاف ${report.errorCount} خطأ رياضي يمنع التصدير حتى يتم تصحيحه.`);
    }
    return report;
  };

  const handleSelectGeoCase = (caseId: string) => {
    const cur = project.slides[activeSlideIndex];
    const gc = cur?.visualData?.geometryConstruction;
    if (!cur || cur.layout !== "geometry_construction" || !gc) return;
    const target = gc.cases?.find((c) => c.id === caseId);
    if (!target) return;
    const nextNodes = gc.nodes.map((n) => {
      const nextPt = target.vertices?.[n.id];
      if (!nextPt) return n;
      return { ...n, x: nextPt.x, y: nextPt.y };
    });
    handleUpdateSlide(activeSlideIndex, {
      visualData: {
        ...cur.visualData,
        geometryConstruction: {
          ...gc,
          activeCaseId: caseId,
          nodes: nextNodes,
        },
      },
    });
    setSeekSignal({ slideIndex: activeSlideIndex, timeSec: 0, nonce: Date.now() });
  };

  const handleUpdateGeoVertex = (nodeId: string, x: number, y: number) => {
    const cur = project.slides[activeSlideIndex];
    const gc = cur?.visualData?.geometryConstruction;
    if (!cur || !gc) return;
    const nextNodes = gc.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n));
    const nextCases = gc.cases?.map((c) =>
      c.id === gc.activeCaseId ? { ...c, vertices: { ...c.vertices, [nodeId]: { x, y } } } : c
    );
    handleUpdateSlide(activeSlideIndex, {
      visualData: {
        ...cur.visualData,
        geometryConstruction: { ...gc, nodes: nextNodes, cases: nextCases },
      },
    });
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
    setExportStatus("تم إلغاء التصدير...");
  };

  const handleExportVideo = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);

    // Mandatory pre-export mathematical validation gate
    const report = validateProjectForExport(project);
    setValidationReport(report);
    if (!report.canExport) {
      setShowFactoryPanel(true);
      setErrorMsg(
        `تم إيقاف التصدير لوجود ${report.errorCount} خطأ رياضي غير محلول. راجع تقرير الفحص.`
      );
      return;
    }

    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("تحضير لوحة التصيير...");
    if (window.innerWidth < 1024) {
      setActiveScreen("export");
    }

    const { job: exportJob } = await jobManager.createJob({
      projectId: project.id,
      projectTitle: project.title || "فيديو رياضيات",
      userId: cloudUser?.uid ?? null,
      jobType: "video_export",
      totalScenes: project.slides.length,
      initialStage: 11,
      idempotencyKey: `export:${project.id}`,
    });
    await jobManager.updateJob(exportJob.jobId, {
      status: "RUNNING",
      currentStage: 11,
      stageLabel: "تصيير وبناء الفيديو",
      progress: 0,
      completedScenes: 0,
      totalScenes: project.slides.length,
    });
    void backgroundBridge.startForegroundJob(exportJob);

    const exportStartMs = Date.now();
    try {
      const result = await exportProjectVideo(
        project,
        (pct, msg) => {
          setExportProgress(pct);
          setExportStatus(msg);
          const safePct = Math.max(0, Math.min(97, Math.round(pct)));
          const approxScenes =
            project.slides.length > 0
              ? Math.min(project.slides.length, Math.floor((safePct / 100) * project.slides.length))
              : 0;
          void jobManager.updateJob(exportJob.jobId, {
            progress: safePct,
            stageLabel: msg.slice(0, 120),
            completedScenes: approxScenes,
            totalScenes: project.slides.length,
          });
        },
        { signal: controller.signal }
      );
      const exportDurationMs = Date.now() - exportStartMs;
      const safeName = (project.title || "math-short").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 40);
      const filename = `${safeName}.${result.extension}`;

      // Stage 13: Verify real file integrity before reporting success
      if (!result.blob || result.blob.size < 1024) {
        throw new Error("EXPORT_INTEGRITY_FAILED: ملف الفيديو الناتج فارغ أو تالف.");
      }
      console.info("[telemetry] video_export", {
        projectId: project.id,
        slides: project.slides.length,
        exportDurationMs,
        bytes: result.blob.size,
      });
      await jobManager.saveCheckpoint(exportJob.jobId, 13, "integrity_check", {
        bytes: result.blob.size,
        extension: result.extension,
        exportDurationMs,
      });

      setExportProgress(98);
      setExportStatus("جارٍ حفظ الفيديو على الجهاز...");
      const mode = await saveOrDownloadBlob(
        result.blob,
        filename,
        project.title || "فيديو رياضيات",
        (frac) => {
          setExportProgress(Math.min(99, 98 + Math.round(frac)));
          setExportStatus(`جارٍ حفظ الملف على الجهاز (${Math.round(frac * 100)}%)...`);
        }
      );

      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(result.blob);
      setExportedUrl(url);
      setExportedFilename(filename);
      setExportProgress(100);
      setExportStatus("اكتمل التصدير بنجاح!");
      await jobManager.updateJob(exportJob.jobId, {
        status: "COMPLETED",
        currentStage: 14,
        progress: 100,
        completedScenes: project.slides.length,
        totalScenes: project.slides.length,
        outputPath: filename,
        outputBytes: result.blob.size,
        stageLabel: "اكتمل التصدير بنجاح",
      });
      setNoticeMsg(
        mode === "native"
          ? "تم تجهيز الفيديو — اختر حفظ في الملفات أو المشاركة من القائمة."
          : "تم تصدير الفيديو بالخيارات التي حددتها بنجاح."
      );
    } catch (err) {
      if (err instanceof Error && err.message === "EXPORT_CANCELLED") {
        await jobManager.cancelJob(exportJob.jobId);
        setNoticeMsg("تم إلغاء تصدير الفيديو.");
        setExportStatus("ملغي");
      } else {
        await jobManager.recordStageFailure(exportJob.jobId, 11, err);
        setErrorMsg(err instanceof Error ? err.message : "فشل تصدير الفيديو.");
      }
    } finally {
      exportAbortRef.current = null;
      setIsExporting(false);
    }
  };

  const handlePrepareMissingTtsAndExport = async () => {
    if (isExporting || isPreparingMissingTtsAndExport || ttsLoadingIdx !== null) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsPreparingMissingTtsAndExport(true);
    if (window.innerWidth < 1024) {
      setActiveScreen("export");
    }

    let projectToExport = project;
    try {
      const missingCount = project.slides.filter((s) => s.narration.trim() && !s.audioBase64).length;
      if (missingCount > 0 && project.brand.audioSettings?.includeTts !== false) {
        const ttsRes = await synthesizeTtsForSlidesBatch(
          project.slides,
          project.brand.voiceName,
          project.brand.audioSettings
        );
        if (ttsRes.errorMessage && ttsRes.generatedCount === 0) {
          throw new Error(ttsRes.errorMessage);
        }
        projectToExport = { ...project, slides: ttsRes.slides };
        setProject(projectToExport);
        saveProjectToDb(projectToExport).catch(() => {});
      }

      const controller = new AbortController();
      exportAbortRef.current = controller;
      setIsExporting(true);
      setExportProgress(0);
      setExportStatus("تحضير لوحة التصيير...");
      const result = await exportProjectVideo(
        projectToExport,
        (pct, msg) => {
          setExportProgress(pct);
          setExportStatus(msg);
        },
        { signal: controller.signal }
      );
      const safeName = (projectToExport.title || "math-short").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 40);
      const filename = `${safeName}.${result.extension}`;

      setExportProgress(98);
      setExportStatus("جارٍ حفظ الفيديو على الجهاز...");
      const mode = await saveOrDownloadBlob(
        result.blob,
        filename,
        projectToExport.title || "فيديو رياضيات",
        (frac) => {
          setExportProgress(Math.min(99, 98 + Math.round(frac)));
          setExportStatus(`جارٍ حفظ الملف على الجهاز (${Math.round(frac * 100)}%)...`);
        }
      );

      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(result.blob);
      setExportedUrl(url);
      setExportedFilename(filename);
      setExportProgress(100);
      setExportStatus("اكتمل التصدير بنجاح!");
      setNoticeMsg(
        mode === "native"
          ? "تم توليد الأصوات الناقصة وتجهيز الفيديو — اختر حفظ في الملفات أو المشاركة."
          : "تم توليد الأصوات الناقصة وتصدير الفيديو بنجاح."
      );
    } catch (err) {
      if (err instanceof Error && err.message === "EXPORT_CANCELLED") {
        setNoticeMsg("تم إلغاء تصدير الفيديو.");
        setExportStatus("ملغي");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "تعذّر توليد الصوت وتصدير الفيديو.");
      }
    } finally {
      exportAbortRef.current = null;
      setIsPreparingMissingTtsAndExport(false);
      setIsExporting(false);
    }
  };

  const handleExportCarousel = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("تصيير صور الشرائح PNG...");
    try {
      const res = await exportProjectCarouselImages(project, (pct, msg) => {
        setExportProgress(pct);
        setExportStatus(msg);
      });
      setCarouselResult(res);
      setShowCarouselModal(true);
      setNoticeMsg(`تم تجهيز ${res.images.length} صورة PNG عالية الدقة جاهزة للمنشورات.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير سلسلة الصور.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportScriptInstant = () => {
    const raw = scriptImportText.trim();
    if (!raw) {
      setErrorMsg("ألصق نص الشرح أو المسألة أولاً.");
      return;
    }
    const parsed = parseScriptTextToSlides({
      rawText: raw,
      titleHint: scriptImportTitle.trim() || undefined,
      startFromZero,
      baseTheme: project.slides[0]?.theme || "light",
    });
    if (parsed.slides.length === 0) {
      setErrorMsg("لم يتم العثور على فقرات صالحة لتحويلها إلى مشاهد.");
      return;
    }
    const nextProj = applyImportedSlidesToProject(project, parsed);
    setProject(nextProj);
    resetHistory();
    setActiveSlideIndex(0);
    setThumbSlideIndex(0);
    setThumbPreviewUrl(null);
    setExportedUrl(null);
    setShowScriptImportModal(false);
    setActiveScreen("editor");
    setNoticeMsg(`تم تقسيم النص فوراً إلى ${nextProj.slides.length} مشاهد بدون استهلاك حصة ذكاء.`);
  };

  const handleImportScriptWithAi = async () => {
    const raw = scriptImportText.trim();
    if (!raw) {
      setErrorMsg("ألصق نص الشرح أو المسألة أولاً.");
      return;
    }
    const { topic, approvedPlan, suggestedSlideCount } = buildScriptAiApprovedPlan({
      rawText: raw,
      titleHint: scriptImportTitle.trim() || undefined,
      startFromZero,
    });
    setTopicInput(topic);
    setShowScriptImportModal(false);
    await handleGenerateLesson(topic, formatStyle, approvedPlan, suggestedSlideCount, mathDomain);
  };

  const handleExportPdf = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("تحضير ملف PDF...");
    if (window.innerWidth < 1024) {
      setActiveScreen("export");
    }
    try {
      const result = await exportProjectPdf(project, (pct, msg) => {
        setExportProgress(pct);
        setExportStatus(msg);
      });
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(result.blob);
      const safeName = (project.title || "math-lesson").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 40);
      const filename = `${safeName}.${result.extension}`;
      setExportedUrl(url);
      setExportedFilename(filename);

      const mode = await saveOrDownloadBlob(result.blob, filename, project.title || "ملخص رياضيات PDF");
      setNoticeMsg(
        mode === "native"
          ? "تم تجهيز ملف PDF — اختر حفظ في الملفات أو المشاركة من القائمة."
          : "تم تصدير ملف PDF مع ورقة الملخص والشرح بنجاح."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير ملف PDF.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportWorksheetPdf = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("تجهيز ورقة العمل ونموذج الإجابة...");
    if (window.innerWidth < 1024) {
      setActiveScreen("export");
    }
    try {
      const result = await exportProjectWorksheetPdf(project, (pct, msg) => {
        setExportProgress(pct);
        setExportStatus(msg);
      });
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(result.blob);
      const safeName = (project.title || "math-lesson").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 40);
      const filename = `${safeName}-worksheet.${result.extension}`;
      setExportedUrl(url);
      setExportedFilename(filename);

      const mode = await saveOrDownloadBlob(
        result.blob,
        filename,
        `ورقة عمل — ${project.title || "الرياضيات"}`
      );
      setNoticeMsg(
        mode === "native"
          ? "تم تجهيز ورقة العمل ونموذج الإجابة PDF — اختر حفظ أو مشاركة."
          : "تم تصدير ورقة عمل الطالب ونموذج الإجابة للمعلم (PDF) بنجاح."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير ورقة العمل.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPptx = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("تحضير عرض PowerPoint...");
    if (window.innerWidth < 1024) {
      setActiveScreen("export");
    }
    try {
      const result = await exportProjectPptx(project, (pct, msg) => {
        setExportProgress(pct);
        setExportStatus(msg);
      });
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
      const url = URL.createObjectURL(result.blob);
      const safeName = (project.title || "math-lesson").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 40);
      const filename = `${safeName}.${result.extension}`;
      setExportedUrl(url);
      setExportedFilename(filename);

      const mode = await saveOrDownloadBlob(result.blob, filename, project.title || "عرض رياضيات PowerPoint");
      setNoticeMsg(
        mode === "native"
          ? "تم تجهيز عرض PowerPoint — اختر حفظ في الملفات أو المشاركة من القائمة."
          : "تم تصدير عرض PowerPoint (.pptx) مع ملاحظات المعلم بنجاح."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير عرض PowerPoint.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDragLogo = (customX: number, customY: number) => {
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        overlaySettings: { ...prev.brand.overlaySettings, showHeader: true },
        logoSettings: {
          ...resolveLogoSettings(prev.brand),
          position: "custom",
          customX,
          customY,
        },
      },
    }));
  };

  const handleSaveToLibrary = async () => {
    const existingIdx = savedProjects.findIndex((p) => p.id === project.id);
    const updated =
      existingIdx >= 0
        ? savedProjects.map((p, i) => (i === existingIdx ? project : p))
        : [project, ...savedProjects];
    setSavedProjects(updated);
    await saveProjectToDb(project);
    if (cloudUser && cloudUser.emailVerified) {
      setIsSyncingCloud(true);
      try {
        const res = await saveProjectToCloud(cloudUser.uid, project);
        setLastSyncedAt(new Date().toISOString());
        setNoticeMsg(
          res.skippedOversizedCount > 0
            ? `تم حفظ المشروع في حسابك (${cloudUser.email}) ومكتبتك المحلية (تم تخطي ${res.skippedOversizedCount} ملف صوتي كبير جداً للسحابة).`
            : `تم حفظ المشروع بالكامل (مع الصوت والشعار) في حسابك (${cloudUser.email}) ومكتبتك المحلية.`
        );
      } catch {
        setNoticeMsg("تم الحفظ محلياً، وتعذّر الوصول للسحابة مؤقتاً.");
      } finally {
        setIsSyncingCloud(false);
      }
    } else {
      setNoticeMsg("تم حفظ المشروع بالكامل في مكتبتك المحلية (سجّل بحساب Google لمزامنته بالسحابة).");
    }
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProject((prev) => ({
          ...prev,
          brand: { ...prev.brand, avatarDataUrl: reader.result as string },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below for Android WebView / restricted contexts
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const copyYoutubeMeta = () => {
    const text = `${project.title}\n\n${project.description}\n\n${project.hashtags}`;
    void copyTextToClipboard(text).then((ok) => {
      if (ok) setNoticeMsg("تم نسخ عنوان ووصف ووسوم اليوتيوب.");
      else setErrorMsg("تعذّر النسخ للحافظة على هذا الجهاز.");
    });
  };

  const handleCopyPublishingPack = () => {
    const pack = buildPublishingPack(project);
    void copyTextToClipboard(pack).then((ok) => {
      if (ok) setNoticeMsg("تم نسخ باقة النشر الكاملة (الوصف + الفصول الزمنية + القوانين + الوسوم).");
      else setErrorMsg("تعذّر النسخ للحافظة على هذا الجهاز.");
    });
  };

  const handleSaveBrandKit = () => {
    const currentTheme = project.slides[activeSlideIndex]?.theme || project.slides[0]?.theme;
    const saved = saveChannelBrandKit(project.brand, currentTheme);
    if (saved) {
      setHasSavedBrandKit(true);
      if (cloudUser && cloudUser.emailVerified) {
        saveUserSettingToCloud(
          cloudUser.uid,
          "brand_kit",
          buildBrandKitCloudPayload(project.brand, currentTheme)
        )
          .then(() => setLastSyncedAt(new Date().toISOString()))
          .catch(() => {});
        setNoticeMsg(`تم حفظ هوية القناة وألوانها والصوت في حسابك (${cloudUser.email}) وللمشاريع القادمة.`);
      } else {
        setNoticeMsg("تم حفظ شعار القناة وألوانها والصوت كهوية دائمة للمشاريع القادمة.");
      }
    } else {
      setErrorMsg("تعذّر حفظ هوية القناة في الذاكرة المحلية.");
    }
  };

  const handleLoadBrandKit = () => {
    const kit = loadChannelBrandKit();
    if (!kit) {
      setErrorMsg("لا توجد هوية قناة محفوظة بعد.");
      return;
    }
    setProject((prev) => ({
      ...prev,
      brand: {
        ...prev.brand,
        ...kit.brand,
        audioSettings: {
          ...prev.brand.audioSettings,
          ...(kit.brand.audioSettings || {}),
        },
        overlaySettings: {
          ...prev.brand.overlaySettings,
          ...(kit.brand.overlaySettings || {}),
        },
        logoSettings: kit.brand.logoSettings || prev.brand.logoSettings,
      },
      slides: kit.defaultTheme
        ? prev.slides.map((s) => ({ ...s, theme: kit.defaultTheme! }))
        : prev.slides,
    }));
    setNoticeMsg("تم تطبيق هوية القناة المحفوظة على المشروع الحالي.");
  };

  const setNotationMode = (mode: NotationMode) => {
    setProject((prev) => ({
      ...prev,
      brand: { ...prev.brand, notationMode: mode },
    }));
  };

  const handleExportBackup = async () => {
    try {
      await exportProjectAsJson(project);
      setNoticeMsg("تم تصدير النسخة الاحتياطية للمشروع (JSON).");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تصدير النسخة الاحتياطية.");
    }
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const rawText = await file.text();
      const imported = parseImportedProjectJson(rawText, project.brand);
      setProject(imported);
      resetHistory();
      setActiveSlideIndex(0);
      setThumbSlideIndex(0);
      setThumbPreviewUrl(null);
      setExportedUrl(null);
      setActiveScreen("editor");
      setNoticeMsg(`تم استيراد المشروع «${imported.title}» (${imported.slides.length} مشاهد).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر استيراد ملف المشروع.");
    }
  };

  const handleGenerateThumbnail = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsGeneratingThumb(true);
    try {
      const res = await generateSlideThumbnail(project, thumbSlideIndex, {
        headlineOverlay: thumbHeadline,
      });
      setThumbPreviewUrl(res.dataUrl);
      setThumbFilename(res.filename);
      setNoticeMsg("تم توليد الصورة المصغّرة PNG بدقة عالية.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر توليد الصورة المصغّرة.");
    } finally {
      setIsGeneratingThumb(false);
    }
  };

  const handleDownloadThumbnail = async () => {
    if (!thumbPreviewUrl) return;
    try {
      await saveOrDownloadDataUrl(thumbPreviewUrl, thumbFilename, "صورة الغلاف PNG");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر حفظ الصورة المصغّرة.");
    }
  };

  const handleExportPlayableQuiz = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const { html, filename } = exportPlayableQuizHtml(project);
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      await saveOrDownloadBlob(blob, filename, `${project.title || "اختبار تفاعلي"} HTML5`);
      setNoticeMsg("تم تصدير الاختبار التفاعلي HTML5 بنجاح (يعمل مباشرة على أي متصفح وهاتف بدون إنترنت).");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر تصدير الاختبار التفاعلي.");
    }
  };

  const handleOpenShortsRepurposer = () => {
    const shorts = repurposeProjectToShorts(project);
    setRepurposedShorts(shorts);
    setShowShortsModal(true);
  };

  const handleGenerateAbHooks = async () => {
    setErrorMsg(null);
    setIsLoadingAbHooks(true);
    setShowAbHooksModal(true);
    try {
      const s0 = project.slides[0];
      const payload = {
        title: project.title,
        topic: topicInput.trim() || project.title,
        mainExpression: s0?.mainExpression || "",
        narration: s0?.narration || "",
      };
      let hooks: AbHookVariant[] = [];
      if (isStandaloneClientAiMode()) {
        hooks = await generateAbHooksDirect(payload);
      } else {
        const res = await fetch("/api/generate-hooks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as { hooks?: AbHookVariant[]; error?: string };
        if (!res.ok) throw new Error(data.error || "تعذّر توليد خطافات A/B.");
        hooks = Array.isArray(data.hooks) ? data.hooks : [];
      }
      if (hooks.length > 0) {
        setProject((prev) => ({ ...prev, abHooks: hooks }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر توليد خطافات A/B.");
    } finally {
      setIsLoadingAbHooks(false);
      void refreshQuotaStatus();
    }
  };

  const handleApplyAbHook = (hook: AbHookVariant) => {
    applySlidesWithHistory(
      (prevSlides) =>
        prevSlides.map((s, i) =>
          i === 0
            ? {
                ...s,
                title: hook.title || s.title,
                kicker: hook.kicker || s.kicker,
                mainExpression: hook.mainExpression || s.mainExpression,
                badgeText: hook.badgeText || s.badgeText,
                narration: hook.narration || s.narration,
                audioBase64: undefined,
                audioMimeType: undefined,
                audioSource: undefined,
                audioDurationSec: undefined,
              }
            : s
        ),
      false
    );
    setActiveSlideIndex(0);
    setShowAbHooksModal(false);
    setNoticeMsg(`تم تطبيق الخطاف «${hook.styleLabel}» على المشهد الافتتاحي.`);
  };

  const handleDownloadSrt = async () => {
    setErrorMsg(null);
    try {
      const ok = await downloadProjectSrt(project);
      if (ok) {
        setNoticeMsg("تم تحميل ملف الترجمة المتزامن (.srt).");
      } else {
        setErrorMsg("لا يوجد نص تعليق صوتي في المشاهد لتصدير الترجمة.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر حفظ ملف الترجمة.");
    }
  };

  const handleGenerateYoutubeGrowth = async () => {
    if (isGeneratingGrowth) return;
    setErrorMsg(null);
    setNoticeMsg(null);
    setIsGeneratingGrowth(true);
    try {
      const slideDigest = project.slides.map((s, idx) => ({
        index: idx,
        title: s.title,
        mainExpression: s.mainExpression,
        narration: s.narration,
      }));
      let pack: YoutubeGrowthPack | null = null;
      if (isStandaloneClientAiMode()) {
        pack = await generateYoutubeGrowthDirect({
          title: project.title,
          description: project.description,
          hashtags: project.hashtags,
          slides: slideDigest,
        });
      } else {
        const res = await fetch("/api/youtube-growth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: project.title,
            description: project.description,
            hashtags: project.hashtags,
            slides: slideDigest,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          pack?: YoutubeGrowthPack;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "تعذّر توليد باقة نمو يوتيوب.");
        if (data.pack) pack = data.pack;
      }
      if (pack) {
        handleUpdateVisualStyle({ youtubeGrowth: pack });
        setNoticeMsg("تم توليد باقة نمو يوتيوب (3 عناوين A/B + وسوم SEO + استفتاء + ترجمة إنجليزية).");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر توليد باقة نمو يوتيوب.");
    } finally {
      setIsGeneratingGrowth(false);
      void refreshQuotaStatus();
    }
  };

  const handleDownloadEnglishSrt = async () => {
    const segments = project.brand.visualStyle?.youtubeGrowth?.englishSegments;
    if (!segments || segments.length === 0) {
      setErrorMsg("اضغط أولاً على «توليد باقة نمو يوتيوب» لتجهيز الترجمة الإنجليزية.");
      return;
    }
    setErrorMsg(null);
    try {
      const ok = await downloadProjectEnglishSrt(project, segments);
      if (ok) {
        setNoticeMsg("تم تحميل ملف الترجمة الإنجليزية المتزامن (_en.srt).");
      } else {
        setErrorMsg("لا توجد نصوص كافية لتصدير الترجمة الإنجليزية.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذّر حفظ ملف الترجمة الإنجليزية.");
    }
  };

  const testSfx = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    playSfxDing(ctx, ctx.destination, ctx.currentTime + 0.02, 0.22);
    setTimeout(() => ctx.close().catch(() => {}), 800);
  };

  const audioSettings = project.brand.audioSettings || {
    includeTts: true,
    sfxEnabled: false,
    musicEnabled: false,
    musicVolume: 0.12,
  };

  const overlaySettings = project.brand.overlaySettings || {
    showHeader: true,
    showCounter: true,
    showSlideTitle: true,
    showKicker: true,
    slideHeaderAlign: "right" as SlideHeaderAlign,
    showCaptions: true,
    showProgressBar: true,
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col overflow-x-clip">
      {/* Sticky Top App Bar (48px mobile / 56px desktop) */}
      <header className="sticky top-0 z-30 h-12 lg:h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-2.5 sm:px-6 shrink-0">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-2 lg:gap-8">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSidebarRequestedSection(null);
                setIsSidebarOpen(true);
              }}
              aria-label="فتح القائمة الجانبية"
              className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] -mr-1 flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveScreen("generate");
              }}
              className="text-sm sm:text-lg font-display font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            >
              مسار الرياضيات
            </a>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveScreen("generate")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "generate" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              توليد بالذكاء
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen("editor")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "editor" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              محرر المشاهد ({project.slides.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen("preview")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "preview" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              المعاينة
            </button>
            <button
              type="button"
              onClick={() => setActiveScreen("export")}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 ${
                activeScreen === "export" ? "text-slate-900 border-b-2 border-[#DC2626] font-semibold" : ""
              }`}
            >
              الدمج والتصدير
            </button>
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsQuotaModalOpen(true)}
              title="عداد الحصص المجانية وحالة المفاتيح"
              className={`min-h-[40px] lg:min-h-[40px] flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                quotaStatus && quotaStatus.uniqueKeysCount === 0
                  ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                  : quotaStatus &&
                      quotaStatus.pools.ai.readyKeys === 0 &&
                      quotaStatus.pools.tts.readyKeys === 0
                    ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              <Activity className="w-3.5 h-3.5 shrink-0 text-[#0284C7]" />
              <span className="hidden sm:inline">الحصص</span>
              {quotaStatus && (
                <span className="font-mono-num text-[11px] text-slate-600">
                  {quotaStatus.pools.ai.readyKeys}/{quotaStatus.pools.ai.totalKeys}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setJobsModalTab(activeJobCount > 0 ? "jobs" : unreadNotifCount > 0 ? "notifications" : "jobs");
                setShowJobsModal(true);
              }}
              title="مركز المهام والإشعارات"
              aria-label="مركز المهام والإشعارات"
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center px-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
            >
              <Bell className={`w-4 h-4 ${activeJobCount > 0 ? "text-sky-600" : "text-slate-600"}`} />
              {(unreadNotifCount > 0 || activeJobCount > 0) && (
                <span
                  className={`absolute -top-1 -left-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white ${
                    activeJobCount > 0 ? "bg-sky-600" : "bg-rose-600"
                  }`}
                >
                  {activeJobCount > 0 ? activeJobCount : unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setValidationReport(validateProjectForExport(project));
                setShowFactoryPanel(true);
              }}
              title="مختبر الهندسة والاختبارات"
              className="min-h-[40px] flex items-center gap-1 px-2.5 rounded-xl border border-sky-200 bg-sky-50 text-sky-900 text-xs font-bold hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5 shrink-0 text-sky-600" />
              <span className="hidden sm:inline">
                {project.brand.visualStyle?.studioLanguage === "en" ? "Math Lab" : "مختبر الهندسة"}
              </span>
            </button>
            {authReady && (
              cloudUser ? (
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(true)}
                  title={`مسجل بحساب ${cloudUser.email || ""}`}
                  className="min-h-[40px] lg:min-h-[40px] flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 max-w-[125px] sm:max-w-[180px]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span dir="ltr" className="truncate">
                    {isSyncingCloud ? "مزامنة..." : (cloudUser.email || "متصل")}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSigningInGoogle}
                  onClick={handleSignInGoogle}
                  className="min-h-[40px] lg:min-h-[40px] flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-xl border border-sky-200 bg-sky-50 text-[#0284C7] text-xs font-bold hover:bg-sky-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {isSigningInGoogle ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="sm:hidden">{isSigningInGoogle ? "دخول..." : "دخول"}</span>
                  <span className="hidden sm:inline">{isSigningInGoogle ? "جارٍ الدخول..." : "تسجيل الدخول"}</span>
                </button>
              )
            )}
            <div className="relative shrink-0" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setIsExportMenuOpen((open) => !open)}
                disabled={isExporting}
                aria-expanded={isExportMenuOpen}
                aria-haspopup="menu"
                className="min-h-[40px] lg:min-h-[40px] flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{isExporting ? `${exportProgress}%` : "تصدير"}</span>
                {!isExporting && <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />}
              </button>

              {isExportMenuOpen && !isExporting && (
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-[calc(100vw-24px)] max-w-[276px] rounded-2xl bg-white border border-slate-200 shadow-xl p-1.5 z-50 flex flex-col gap-1 text-right"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      void handleExportVideo();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors text-right"
                  >
                    <Film className="w-4 h-4 text-[#DC2626] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">تصدير فيديو (MP4)</div>
                      <div className="text-[11px] text-slate-500 truncate">فيديو كامل بالصوت والموشن</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      void handleExportPdf();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors text-right"
                  >
                    <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">تصدير ملف PDF</div>
                      <div className="text-[11px] text-slate-500 truncate">شرائح عالية الدقة + ورقة الملخص</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      void handleExportWorksheetPdf();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors text-right"
                  >
                    <ClipboardCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">ورقة عمل وتدريبات + حلول (PDF)</div>
                      <div className="text-[11px] text-slate-500 truncate">نسخة طالب للطباعة + دليل إجابات المعلم</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      void handleExportPptx();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors text-right"
                  >
                    <Presentation className="w-4 h-4 text-amber-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">عرض PowerPoint (.pptx)</div>
                      <div className="text-[11px] text-slate-500 truncate">شرائح جاهزة + ملاحظات المعلم</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      void handleExportCarousel();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors text-right"
                  >
                    <Images className="w-4 h-4 text-violet-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">سلسلة صور PNG (Carousel)</div>
                      <div className="text-[11px] text-slate-500 truncate">صور منفصلة لإنستغرام وفيسبوك</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      void handleExportPlayableQuiz();
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors text-right"
                  >
                    <Sparkles className="w-4 h-4 text-[#0284C7] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">اختبار ويب تفاعلي (HTML5)</div>
                      <div className="text-[11px] text-slate-500 truncate">صفحة تفاعلية للطلاب للحل والمشاركة</div>
                    </div>
                  </button>

                  <div className="my-0.5 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      setActiveScreen("export");
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-700 transition-colors text-right"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="text-xs font-semibold">فتح صفحة الدمج والتصدير الكاملة</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Collapsible Studio Sidebar Drawer */}
      <StudioSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        project={project}
        savedProjects={savedProjects}
        onLoadPreset={(preset) => {
          setProject({ ...preset, brand: project.brand });
          resetHistory();
          setActiveSlideIndex(0);
          setExportedUrl(null);
          setActiveScreen("editor");
          setNoticeMsg(`تم فتح القالب «${preset.title}».`);
        }}
        onLoadSaved={(sp) => {
          const healedSlides = sp.slides.map((s) =>
            s.layout === "animated_diagram" &&
            detectAnimatedDiagramContextMismatch({
              title: s.title,
              kicker: s.kicker,
              mainExpression: s.mainExpression,
              secondaryExpression: s.secondaryExpression,
              narration: s.narration,
              steps: s.steps,
              animatedDiagram: s.visualData?.animatedDiagram,
            }).mismatch
              ? autoFixSlide(s)
              : s
          );
          const loadedProject: MathProject = {
            ...sp,
            slides: healedSlides,
            brand: {
              ...project.brand,
              ...sp.brand,
              audioSettings: sp.brand?.audioSettings || project.brand.audioSettings,
              overlaySettings: sp.brand?.overlaySettings || project.brand.overlaySettings,
              notationMode: sp.brand?.notationMode || project.brand.notationMode,
              logoSettings: sp.brand?.logoSettings || project.brand.logoSettings,
            },
          };
          setProject(loadedProject);
          resetHistory();
          setActiveSlideIndex(0);
          setExportedUrl(null);
          setActiveScreen("editor");
          setNoticeMsg(`تم تحميل المشروع «${sp.title}».`);

          const needsCloudMedia =
            cloudUser &&
            cloudUser.emailVerified &&
            !hydratedMediaIdsRef.current.has(sp.id) &&
            (loadedProject.slides.some((s) => !s.audioBase64) || !loadedProject.brand.audioSettings?.customMusicBase64);

          if (needsCloudMedia && cloudUser) {
            hydratedMediaIdsRef.current.add(sp.id);
            hydrateProjectMediaFromCloud(cloudUser.uid, loadedProject)
              .then((hydrated) => {
                setProject((curr) => (curr.id === hydrated.id ? hydrated : curr));
                setSavedProjects((prev) =>
                  prev.map((item) => (item.id === hydrated.id ? hydrated : item))
                );
                saveProjectToDb(hydrated).catch(() => {});
              })
              .catch(() => {});
          }
        }}
        onDeleteSaved={handleDeleteSavedProject}
        onSaveCurrent={handleSaveToLibrary}
        onStartNewBlank={() => {
          handleStartNewBlankVideo("generate");
          setIsSidebarOpen(false);
        }}
        onUpdateBrand={handleUpdateBrand}
        requestedSection={sidebarRequestedSection}
        sectionNonce={sidebarSectionNonce}
        onUpdateProjectMeta={(patch) => setProject((prev) => ({ ...prev, ...patch }))}
        onAvatarUpload={handleAvatarUpload}
        onCopyYoutubeMeta={copyYoutubeMeta}
        onSetNotationMode={setNotationMode}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        hasSavedBrandKit={hasSavedBrandKit}
        onSaveBrandKit={handleSaveBrandKit}
        onLoadBrandKit={handleLoadBrandKit}
        onBalancePacing={handleBalancePacing}
        onCopyPublishingPack={handleCopyPublishingPack}
        cloudUser={
          cloudUser
            ? {
                email: cloudUser.email,
                displayName: cloudUser.displayName,
                photoURL: cloudUser.photoURL,
              }
            : null
        }
        authReady={authReady}
        isSigningInGoogle={isSigningInGoogle}
        isSyncingCloud={isSyncingCloud}
        lastSyncedAt={lastSyncedAt}
        authFeedback={authToast}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onSyncAllToCloud={handleSyncAllToCloud}
      />

      {authToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-24px)] max-w-lg shadow-lg rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs font-semibold backdrop-blur ${
            authToast.kind === "error"
              ? "border-red-200 bg-red-50/95 text-red-900"
              : authToast.kind === "success"
                ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                : "border-amber-200 bg-amber-50/95 text-amber-900"
          }`}
        >
          <span className="leading-relaxed">{authToast.text}</span>
          <button
            type="button"
            onClick={() => setAuthToast(null)}
            aria-label="إغلاق التنبيه"
            className="p-1 rounded-md opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 pt-4 pb-20 lg:py-6 flex flex-col gap-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-800 truncate max-w-[190px] sm:max-w-md">
              {project.title}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num shrink-0">{project.slides.length} مشاهد</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleStartNewBlankVideo(activeScreen === "editor" ? "editor" : "generate")
              }
              disabled={isGeneratingLesson}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#DC2626]" />
              <span>فيديو جديد من الصفر</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap shrink-0"
            >
              المكتبة وإعدادات القناة
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {topicInput.trim() && (
              <button
                type="button"
                onClick={() => handleGenerateLesson()}
                disabled={isGeneratingLesson}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                إعادة المحاولة
              </button>
            )}
          </div>
        )}

        {noticeMsg && (
          <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
            <span>{noticeMsg}</span>
            <button
              type="button"
              onClick={() => setNoticeMsg(null)}
              className="text-sky-700 font-semibold hover:underline shrink-0"
            >
              إخفاء
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
          <div
            className={`${
              activeScreen === "preview" ? "lg:col-span-12" : "lg:col-span-7"
            } flex flex-col gap-4 min-w-0`}
          >
            {/* SCREEN 1: AI GENERATOR */}
            {activeScreen === "generate" && (
              <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col gap-4 min-w-0">
                <div className="flex flex-col gap-1">
                  <h1 className="text-lg sm:text-xl font-display font-bold text-[#0F172A]">
                    أنشئ درس رياضيات متكامل بالذكاء الاصطناعي
                  </h1>
                  <p className="text-xs text-slate-500">
                    اختر توليداً مباشراً أو ناقش الفكرة مع الذكاء لبناء خطة دقيقة قبل إنتاج الفيديو
                  </p>
                </div>

                {/* Mode Switcher: Viral Idea Studio vs Quick Generate vs Discuss & Plan */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setGenerateTab("ideas")}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      generateTab === "ideas"
                        ? "bg-white text-[#0F172A] shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                    <span>مولد الأفكار الخرافية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGenerateTab("quick")}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      generateTab === "quick"
                        ? "bg-white text-[#0F172A] shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#DC2626]" />
                    <span>توليد سريع مباشر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGenerateTab("discuss")}
                    className={`min-h-[42px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      generateTab === "discuss"
                        ? "bg-white text-[#0F172A] shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>محادثة مفتوحة ونقاش</span>
                  </button>
                </div>

                <input
                  ref={problemImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handleProblemImageUpload(e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />

                {/* Strict Math Branch Partitioning Bar */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Layers className="w-3.5 h-3.5 text-[#0F172A] shrink-0" />
                      <span className="text-xs font-bold text-slate-800">
                        تحديد قسم الرياضيات (لمنع خلط الدروس والرسوم)
                      </span>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 whitespace-nowrap">
                      {getMathDomainSpec(mathDomain).badge}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center min-w-0">
                    <select
                      value={mathDomain}
                      onChange={(e) => setMathDomain(resolveMathDomain(e.target.value))}
                      aria-label="اختيار قسم الرياضيات"
                      className="sm:col-span-6 w-full min-w-0 min-h-[44px] sm:min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-900"
                    >
                      {MATH_DOMAIN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="sm:col-span-6 text-[11px] text-slate-600 leading-relaxed">
                      {getMathDomainSpec(mathDomain).shortDesc}
                    </p>
                  </div>
                </div>

                {generateTab === "ideas" && (
                  <IdeaStudioPanel
                    mathDomain={mathDomain}
                    gradeLevel={gradeLevel}
                    aspectRatio={activeAspectRatio}
                    startFromZero={startFromZero}
                    onChangeStartFromZero={setStartFromZero}
                    isGeneratingLesson={isGeneratingLesson}
                    onProduceIdea={(card) => {
                      void handleProduceFromViralIdea(card);
                    }}
                    onDiscussIdea={handleDiscussFromViralIdea}
                    onQuotaRefresh={() => {
                      void refreshQuotaStatus();
                    }}
                  />
                )}

                {generateTab === "discuss" && (
                  <div className="flex flex-col gap-3">
                    <label className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 cursor-pointer">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={startFromZero}
                          onChange={(e) => setStartFromZero(e.target.checked)}
                          className="accent-emerald-700 w-4 h-4 shrink-0"
                        />
                        <span className="text-xs font-bold text-emerald-950">
                          ابدأ الشرح من الصفر (تأسيس القاعدة والرموز أولاً للمبتدئين)
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-800 shrink-0">
                        {startFromZero ? "مفعّل" : "مختصر"}
                      </span>
                    </label>

                    {/* Starter Prompt Ideas */}
                    {planMessages.length === 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-2.5">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-bold text-slate-800">
                            محادثة مفتوحة ضمن ({getMathDomainSpec(mathDomain).badge})
                          </span>
                          <span className="text-[11px] text-slate-500">
                            ناقش الذكاء بحرية حتى تتفقا على القاعدة وطريقة العرض — لن يبدأ بصناعة الفيديو إلا عندما تتفق معه وتقول له «نفّذ» أو تضغط زر الاعتماد.
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            "شو اقتراحك اليوم لفيديو جديد بعرض وموشن مميز؟",
                            "بدي نشرح قاعدة من الصفر للمبتدئين قبل حل أي مثال",
                            ...getMathDomainSpec(mathDomain).starterIdeas,
                          ].map((starter) => (
                            <button
                              key={starter}
                              type="button"
                              disabled={isPlanningChat}
                              onClick={() => handleSendPlanMessage(starter)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-sky-50 hover:border-sky-200 text-right transition-colors"
                            >
                              {starter}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Conversation Transcript */}
                    {planMessages.length > 0 && (
                      <div className="max-h-[340px] overflow-y-auto flex flex-col gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                        {planMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}
                          >
                            <div
                              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                                msg.role === "user"
                                  ? "bg-[#0F172A] text-white"
                                  : "bg-white border border-slate-200 text-slate-800"
                              }`}
                            >
                              {msg.text}
                            </div>
                          </div>
                        ))}
                        {isPlanningChat && (
                          <div className="flex justify-end">
                            <div className="rounded-xl px-3.5 py-2 bg-white border border-slate-200 text-xs text-slate-500">
                              جارٍ قراءة رسالتك والرد عليك...
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Plan Composer */}
                    <div className="flex flex-col gap-2 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                          <button
                            type="button"
                            onClick={() => problemImageInputRef.current?.click()}
                            className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                          >
                            <Camera className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>{problemImage ? "تغيير صورة المسألة" : "إرفاق صورة مسألة للنقاش"}</span>
                          </button>
                          <select
                            value={formatStyle}
                            onChange={(e) => setFormatStyle(e.target.value as VideoFormatStyle)}
                            aria-label="تفضيل أسلوب الفيديو"
                            className="w-full sm:w-auto max-w-full min-w-0 min-h-[44px] sm:min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700"
                          >
                            {FORMAT_STYLE_OPTIONS.map((f) => (
                              <option key={f.value} value={f.value}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {planMessages.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPlanningChat || isGeneratingLesson}
                              onClick={() =>
                                handleSendPlanMessage(
                                  "ممتاز، لخّص الآن ما اتفقنا عليه في خطة واضحة تبدأ بشرح القاعدة الأساسية قبل التنفيذ.",
                                  { forceBuildPlan: true }
                                )
                              }
                              className="min-h-[44px] sm:min-h-[34px] px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              صياغة خطة مما اتفقنا عليه
                            </button>
                            <button
                              type="button"
                              disabled={isPlanningChat || isGeneratingLesson}
                              onClick={() => {
                                setPlanMessages([]);
                                setActiveProposedPlan(null);
                              }}
                              className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50"
                            >
                              بدء نقاش جديد
                            </button>
                          </div>
                        )}
                      </div>

                      {problemImage && (
                        <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-sky-50 border border-sky-200">
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={problemImage.previewUrl}
                              alt="صورة المسألة"
                              className="w-9 h-9 rounded-lg object-cover border border-sky-200 shrink-0 bg-white"
                            />
                            <span className="text-[11px] font-bold text-sky-900 truncate">
                              {problemImage.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setProblemImage(null)}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center p-1 text-sky-700 hover:bg-sky-100 rounded-lg"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="flex gap-2 items-end min-w-0">
                        <textarea
                          rows={2}
                          value={planInput}
                          onChange={(e) => setPlanInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendPlanMessage();
                            }
                          }}
                          placeholder="احكِ مع الذكاء بشكل طبيعي... مثلاً: شو رأيك نشرح قاعدة المتراجحات من الصفر؟ وإذا اتفقنا اكتب له: نفّذ"
                          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                        <button
                          type="button"
                          disabled={isPlanningChat || isGeneratingLesson}
                          onClick={() => handleSendPlanMessage()}
                          className="min-h-[44px] px-4 rounded-xl bg-[#0284C7] text-white text-xs font-bold hover:bg-sky-700 disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>إرسال</span>
                        </button>
                      </div>
                    </div>

                    {/* Interactive Proposed Plan Card */}
                    {activeProposedPlan && (
                      <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4 flex flex-col gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[11px] font-bold text-emerald-700">
                              الخطة المتفق عليها ({activeProposedPlan.estimatedSlides} مشاهد ·{" "}
                              {FORMAT_STYLE_OPTIONS.find((f) => f.value === activeProposedPlan.formatStyle)
                                ?.label || activeProposedPlan.formatStyle}
                              )
                            </span>
                            <h3 className="text-sm font-display font-bold text-slate-900">
                              {activeProposedPlan.title}
                            </h3>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isAuditingPlan || isPlanningChat || isGeneratingLesson}
                              onClick={handleAuditProposedPlan}
                              className="min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-emerald-300 bg-white text-emerald-900 text-xs font-bold hover:bg-emerald-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <ShieldCheck className="w-4 h-4 text-emerald-700" />
                              <span>{isAuditingPlan ? "جارٍ تدقيق الخطة..." : "تدقيق وتعميق الخطة"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isGeneratingLesson || isAuditingPlan}
                              onClick={() => handleApproveAndGeneratePlan(activeProposedPlan)}
                              className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>
                                {isGeneratingLesson
                                  ? "جارٍ إنتاج الفيديو من الخطة..."
                                  : "نفّذ الخطة واصنع الفيديو الآن"}
                              </span>
                            </button>
                          </div>
                        </div>

                        {activeProposedPlan.audit && (
                          <div className="rounded-xl border border-sky-200 bg-white/95 px-3 py-2.5 flex flex-col gap-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>تقرير مدقّق الخطة الذكي</span>
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                                <span
                                  className={`px-2 py-0.5 rounded-md border ${
                                    activeProposedPlan.audit.mathAccuracyOk
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                      : "bg-amber-50 border-amber-200 text-amber-800"
                                  }`}
                                >
                                  {activeProposedPlan.audit.mathAccuracyOk ? "✓ دقة الرياضيات" : "! بحاجة لمراجعة"}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border ${
                                    activeProposedPlan.audit.startsFromZeroOk
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                      : "bg-amber-50 border-amber-200 text-amber-800"
                                  }`}
                                >
                                  {activeProposedPlan.audit.startsFromZeroOk ? "✓ يبدأ من الصفر" : "! أضف تمهيداً"}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border ${
                                    activeProposedPlan.audit.hasWorkedExamplesOk
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                      : "bg-amber-50 border-amber-200 text-amber-800"
                                  }`}
                                >
                                  ✓ أمثلة محلولة ({activeProposedPlan.audit.examplesCount})
                                </span>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-700 leading-relaxed">
                              {activeProposedPlan.audit.summaryVerdict}
                            </p>
                            {activeProposedPlan.audit.correctionsMade.length > 0 && (
                              <div className="text-[11px] text-sky-900 bg-sky-50/80 border border-sky-100 rounded-lg px-2.5 py-1.5 flex flex-col gap-0.5">
                                <span className="font-bold">تصحيحات نفّذها المدقّق تلقائياً:</span>
                                {activeProposedPlan.audit.correctionsMade.map((c, cIdx) => (
                                  <span key={cIdx}>• {c}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {activeProposedPlan.ruleSummary && (
                          <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2 text-xs text-slate-800 leading-relaxed">
                            <span className="font-bold text-emerald-800">القاعدة التي سنشرحها أولاً من الصفر: </span>
                            {activeProposedPlan.ruleSummary}
                          </div>
                        )}

                        {Array.isArray(activeProposedPlan.workedExamples) &&
                          activeProposedPlan.workedExamples.length > 0 && (
                            <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2 text-xs text-slate-800 flex flex-col gap-1">
                              <span className="font-bold text-emerald-800">
                                الأمثلة التطبيقية المحقّقة ({activeProposedPlan.workedExamples.length}):
                              </span>
                              <div className="flex flex-col gap-1 text-[11px] text-slate-700">
                                {activeProposedPlan.workedExamples.map((ex, exIdx) => (
                                  <div key={exIdx} className="flex items-start gap-1.5">
                                    <span className="font-mono-num font-bold text-emerald-700">
                                      {exIdx + 1}.
                                    </span>
                                    <span dir="auto">{ex}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                        <p className="text-xs text-slate-700 leading-relaxed">
                          {activeProposedPlan.summary}
                        </p>

                        {Array.isArray(activeProposedPlan.slides) && activeProposedPlan.slides.length > 0 && (
                          <div className="flex flex-col gap-1.5">
                            {activeProposedPlan.slides.map((s, idx) => (
                              <div
                                key={idx}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-emerald-100 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono-num font-bold text-emerald-700 shrink-0">
                                    {String(s.index || idx + 1).padStart(2, "0")}
                                  </span>
                                  <span className="font-bold text-slate-800 truncate">{s.title}</span>
                                  {s.mathExample && (
                                    <span
                                      dir="ltr"
                                      className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
                                    >
                                      {s.mathExample}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-500">
                                  [{s.layoutHint}] — {s.goal}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {generateTab === "quick" && (
                <div className="flex flex-col gap-3">
                  {project.title === "فيديو جديد من الصفر" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                      <span className="font-medium text-slate-700">
                        مساحة مشروع فارغ جاهزة — ولّد بالذكاء أو افتح المحرر للبناء يدوياً
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveScreen("editor")}
                        className="font-bold text-[#0284C7] hover:underline whitespace-nowrap"
                      >
                        افتح المحرّر اليدوي ←
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700">موضوع الدرس أو المسألة</label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowScriptImportModal(true)}
                          className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5 text-violet-600" />
                          <span>استيراد نص جاهز</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => problemImageInputRef.current?.click()}
                          className="min-h-[44px] sm:min-h-[34px] flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>{problemImage ? "تغيير صورة المسألة" : "حل من صورة مسألة"}</span>
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={topicInput}
                      onChange={(e) => setTopicInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleGenerateLesson();
                        }
                      }}
                      placeholder="مثلاً: شرح نظرية فيثاغورس من الصفر، أو حل معادلة (x+3)² = 25، أو ارفع صورة مسألة من الكتاب..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    {inferredTopicDomain && inferredTopicDomain !== "auto" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
                        <span>
                          القسم المكتشف تلقائياً للموضوع:{" "}
                          <strong className="font-bold">
                            {getMathDomainSpec(inferredTopicDomain).badge}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setMathDomain(inferredTopicDomain)}
                          className="font-bold text-[#0284C7] hover:underline whitespace-nowrap"
                        >
                          تثبيت هذا القسم
                        </button>
                      </div>
                    )}
                    {problemImage && (
                      <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={problemImage.previewUrl}
                            alt="صورة المسألة المرفوعة"
                            className="w-12 h-12 rounded-lg object-cover border border-sky-200 shrink-0 bg-white"
                          />
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-sky-950 truncate">{problemImage.name}</span>
                            <span className="text-[11px] text-sky-700">
                              سيتم قراءة المسألة من الصورة وحلّها خطوة بخطوة مجاناً
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProblemImage(null)}
                          aria-label="إزالة صورة المسألة"
                          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-lg text-sky-700 hover:bg-sky-100 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-slate-600">مقاس وأبعاد الفيديو</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ASPECT_RATIO_OPTIONS.map((opt) => {
                        const selected = activeAspectRatio === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleChangeAspectRatio(opt.value)}
                            className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-center transition-colors flex flex-col items-center justify-center gap-0.5 ${
                              selected
                                ? "bg-[#0F172A] text-white border-[#0F172A]"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <span className="text-xs font-bold whitespace-nowrap">{opt.shortLabel}</span>
                            <span
                              className={`text-[10px] font-mono-num ${
                                selected ? "text-slate-300" : "text-slate-400"
                              }`}
                            >
                              {opt.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 min-w-0">
                    <div className="flex flex-col gap-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-600">أسلوب الفيديو</label>
                      <select
                        value={formatStyle}
                        onChange={(e) => setFormatStyle(e.target.value as VideoFormatStyle)}
                        className="w-full min-w-0 min-h-[44px] sm:min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        {FORMAT_STYLE_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-600">الألوان والمظهر</label>
                      <select
                        value={styleMode}
                        onChange={(e) => setStyleMode(e.target.value as StyleMode)}
                        className="w-full min-w-0 min-h-[44px] sm:min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="smart_unique">تنويع ذكي تلقائي (ستايل فريد لكل فيديو)</option>
                        <option value="alternating">متناوب (فاتح + داكن)</option>
                        <option value="light">فاتح بالكامل</option>
                        <option value="dark">داكن بالكامل</option>
                        <option value="navy">كحلي بالكامل</option>
                        <option value="chalkboard">سبورة خضراء بالكامل</option>
                        <option value="paper">ورقي إبداعي (ستايل الريلز المتكامل)</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      <label className="text-xs font-semibold text-slate-600">عدد المشاهد</label>
                      <select
                        value={slideCountMode}
                        onChange={(e) => setSlideCountMode(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[42px] px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-mono-num"
                      >
                        <option value="auto">تلقائي (حتى يكتمل الشرح)</option>
                        <option value="6">6 مشاهد</option>
                        <option value="8">8 مشاهد</option>
                        <option value="10">10 مشاهد</option>
                        <option value="12">12 مشهداً</option>
                        <option value="15">15 مشهداً</option>
                        <option value="20">20 مشهداً</option>
                        <option value="30">30 مشهداً</option>
                        <option value="40">40 مشهداً</option>
                        <option value="50">50 مشهداً</option>
                        <option value="80">80 مشهداً</option>
                        <option value="custom">عدد مخصص...</option>
                      </select>
                    </div>
                  </div>

                  {/* Upfront Presentation & Animation Style Gallery + Anti-Repetition Lab */}
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-[#DC2626]" />
                          <span>طريقة العرض والأنيميشن ({PRESENTATION_STYLE_PACKS.length} حزمة جاهزة)</span>
                        </span>
                        <span className="text-[11px] text-slate-500 truncate">
                          {styleMode === "smart_unique" && selectedPackId === "auto"
                            ? "الوضع الحالي: تنوع ذكي تلقائي يبتكر أسلوباً مختلفاً لكل فيديو"
                            : `الوضع الحالي: ${
                                PRESENTATION_STYLE_PACKS.find((p) => p.id === selectedPackId)?.name ||
                                "أسلوب مخصّص"
                              } · ${
                                STAGE_MOTION_OPTIONS.find(
                                  (m) => m.id === (project.brand.visualStyle?.motionStyle || "smooth_glide")
                                )?.label || "حركة متزنة"
                              }`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {selectedPackId !== "auto" && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPackId("auto");
                              setStyleMode("smart_unique");
                              setNoticeMsg("تم تفعيل الاختيار الذكي التلقائي للأسلوب عند التوليد.");
                            }}
                            className="min-h-[44px] sm:min-h-[34px] px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-sky-900 text-[11px] font-bold hover:bg-sky-100 transition-colors whitespace-nowrap"
                          >
                            تلقائي عند التوليد
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={openVisualLabSidebar}
                          className="min-h-[44px] sm:min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 text-[11px] font-bold hover:bg-slate-100 transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <Palette className="w-3.5 h-3.5" />
                          <span>الخلفيات والخطوط</span>
                        </button>
                      </div>
                    </div>

                    <PresentationStyleGallery
                      brand={project.brand}
                      onSelectPack={(packId) => {
                        const res = buildBrandPatchForPresentationPack(project.brand, packId);
                        if (res) {
                          handleUpdateBrand(res.brandPatch);
                          setSelectedPackId(res.pack.id);
                          setStyleMode("smart_unique");
                          setNoticeMsg(`تم اختيار أسلوب العرض: ${res.pack.name}`);
                        }
                      }}
                      onStepPack={(delta: 1 | -1, category: PresentationStyleCategory) => {
                        const res = stepPresentationStylePack(project.brand, delta, category);
                        handleUpdateBrand(res.brandPatch);
                        setSelectedPackId(res.pack.id);
                        setStyleMode("smart_unique");
                      }}
                      onRandomLook={() => {
                        const bundle = generateUniqueVisualLook(project.brand);
                        handleUpdateBrand({
                          customTheme: bundle.customTheme,
                          visualStyle: bundle.visualStyle,
                          overlaySettings: {
                            ...project.brand.overlaySettings,
                            ...bundle.overlayPatch,
                          },
                        });
                        setSelectedPackId("auto");
                        setStyleMode("smart_unique");
                        setNoticeMsg(`تم تطبيق مظهر فريد: ${bundle.labelSummary}`);
                      }}
                      onChangeMotionStyle={(motionStyle: StageMotionPreset) => {
                        handleUpdateBrand({
                          visualStyle: {
                            ...project.brand.visualStyle,
                            presentationPackId: undefined,
                            motionStyle,
                          },
                        });
                      }}
                      onChangeCameraMotion={(cameraMotion: CameraMotionMode) => {
                        handleUpdateBrand({
                          visualStyle: {
                            ...project.brand.visualStyle,
                            cameraMotion,
                          },
                        });
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-600">المرحلة الدراسية المستهدفة</label>
                      <select
                        value={gradeLevel}
                        onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="general">عام (مناسب للجميع)</option>
                        <option value="elementary">ابتدائي (تبسيط حسي وأرقام صغيرة)</option>
                        <option value="middle">متوسط (جبر وهندسة تأسيسية)</option>
                        <option value="high">ثانوي / قدرات وتحصيلي</option>
                        <option value="university">جامعي / تفاضل وتكامل متقدم</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-600">دقة التحقق الرياضي</label>
                      <select
                        value={accuracyMode}
                        onChange={(e) => setAccuracyMode(e.target.value as MathAccuracyMode)}
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="standard">توليد سريع قياسي</option>
                        <option value="deep">تدقيق رياضي عميق (Thinking)</option>
                      </select>
                    </div>
                  </div>

                  {slideCountMode === "auto" && (
                    <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-[11px] font-medium text-sky-900">
                      وضع الشرح الكامل غير المحدود: سيولّد الذكاء الاصطناعي كل المشاهد اللازمة حتى يكتمل شرح المفهوم من الصفر للاحتراف.
                    </div>
                  )}

                  {slideCountMode === "custom" && (
                    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <label htmlFor="custom-slide-count" className="font-semibold text-slate-700">
                        اكتب عدد المشاهد المطلوب (من 3 إلى 120):
                      </label>
                      <input
                        id="custom-slide-count"
                        type="number"
                        min={3}
                        max={120}
                        value={customSlideCount}
                        onChange={(e) => setCustomSlideCount(Math.max(3, Math.min(120, Number(e.target.value) || 3)))}
                        className="w-24 min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-center font-mono-num font-bold"
                      />
                    </div>
                  )}

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-start sm:items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={startFromZero}
                        onChange={(e) => setStartFromZero(e.target.checked)}
                        className="accent-emerald-700 w-4 h-4 mt-0.5 sm:mt-0 shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-emerald-950">
                          ابدأ الشرح من الصفر (تأسيس كامل قبل أي مثال)
                        </span>
                        <span className="text-[11px] text-emerald-800/90 leading-snug">
                          يعرّف الرموز والقاعدة الأساسية والحدس أولاً دون افتراض معرفة مسبقة
                        </span>
                      </div>
                    </label>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-emerald-200 shrink-0">
                      <button
                        type="button"
                        onClick={() => setProductionMode("single")}
                        className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                          productionMode === "single"
                            ? "bg-[#0F172A] text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        فيديو واحد
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductionMode("series")}
                        className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                          productionMode === "series"
                            ? "bg-[#0F172A] text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        سلسلة حلقات
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
                    <label className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeVisualDiagrams}
                        onChange={(e) => setIncludeVisualDiagrams(e.target.checked)}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>إدراج رسوم هندسية وبيانية</span>
                    </label>
                    <label className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeChallengeOutro}
                        onChange={(e) => setIncludeChallengeOutro(e.target.checked)}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>إضافة مشهد تحدي ختامي</span>
                    </label>
                    <label className="flex items-center gap-2 min-h-[36px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoGenerateTts}
                        onChange={(e) => setAutoGenerateTts(e.target.checked)}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span>توليد التعليق الصوتي وموازنة الإيقاع تلقائياً</span>
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                    {productionMode === "single" ? (
                      <button
                        type="button"
                        onClick={() => handleGenerateLesson()}
                        disabled={isGeneratingLesson}
                        className="flex-1 min-w-0 min-h-[48px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {isGeneratingLesson && !seriesProgress
                            ? slideCountMode === "auto"
                              ? "جارٍ بناء الفيديو الواحد من الصفر..."
                              : "جارٍ بناء الفيديو..."
                            : "توليد فيديو واحد الآن"}
                        </span>
                      </button>
                    ) : (
                      <div className="flex-1 flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-1.5 min-w-0">
                        <select
                          value={seriesCount}
                          onChange={(e) => setSeriesCount(Number(e.target.value))}
                          disabled={isGeneratingLesson}
                          aria-label="عدد حلقات السلسلة"
                          className="min-h-[44px] px-3 text-xs font-bold rounded-lg bg-white border border-slate-200 font-mono-num min-w-0"
                        >
                          <option value={2}>حلقتان (2 فيديوهات)</option>
                          <option value={3}>3 حلقات</option>
                          <option value={4}>4 حلقات</option>
                          <option value={5}>5 حلقات</option>
                          <option value={6}>6 حلقات</option>
                          <option value={8}>8 حلقات</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleGenerateSeries}
                          disabled={isGeneratingLesson}
                          className="flex-1 min-h-[44px] px-4 rounded-lg bg-[#0F172A] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          {seriesProgress
                            ? `جارٍ توليد الحلقة ${seriesProgress.current} من ${seriesProgress.total}...`
                            : `توليد سلسلة من ${seriesCount} حلقات`}
                        </button>
                      </div>
                    )}

                    {isGeneratingLesson && (
                      <button
                        type="button"
                        onClick={handleCancelLessonGeneration}
                        className="min-h-[48px] px-4 rounded-xl border border-red-300 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 transition-colors flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                      >
                        <X className="w-4 h-4" />
                        <span>إلغاء</span>
                      </button>
                    )}
                  </div>

                  {isGeneratingLesson && generationProgress && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 truncate">
                          {generationProgress.stage}
                        </span>
                        <span className="font-mono-num font-bold text-[#DC2626] shrink-0">
                          {generationProgress.percent}%
                        </span>
                      </div>
                      <progress
                        value={Math.max(4, Math.min(100, generationProgress.percent))}
                        max={100}
                        className="w-full h-2 rounded-full overflow-hidden bg-slate-200 accent-[#DC2626] [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-value]:bg-[#DC2626] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:transition-all [&::-moz-progress-bar]:bg-[#DC2626]"
                      />
                    </div>
                  )}
                </div>
                )}

                {generateTab === "quick" && (
                  <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPresetTopics((v) => !v)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${showPresetTopics ? "rotate-180" : ""}`}
                        />
                        <span>
                          أمثلة سريعة للاستلهام (اختياري ·{" "}
                          {(mathDomain === "auto"
                            ? PRESET_TOPICS
                            : PRESET_TOPICS.filter((p) => p.domain === mathDomain || p.domain === "auto")
                          ).length}
                          )
                        </span>
                      </button>
                      {showPresetTopics && mathDomain !== "auto" && (
                        <button
                          type="button"
                          onClick={() => setMathDomain("auto")}
                          className="text-[11px] font-semibold text-[#0284C7] hover:underline"
                        >
                          عرض كل الأقسام
                        </button>
                      )}
                    </div>
                    {showPresetTopics && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(mathDomain === "auto"
                          ? PRESET_TOPICS
                          : PRESET_TOPICS.filter((p) => p.domain === mathDomain || p.domain === "auto")
                        ).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setTopicInput(preset.prompt);
                              setFormatStyle(preset.format);
                              setMathDomain(preset.domain);
                              setProductionMode("single");
                              handleGenerateLesson(
                                preset.prompt,
                                preset.format,
                                undefined,
                                undefined,
                                preset.domain
                              );
                            }}
                            disabled={isGeneratingLesson}
                            className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors truncate"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* SCREEN 2: SLIDE EDITOR */}
            {activeScreen === "editor" && (
              <div className="flex flex-col gap-3">
                {/* Compact Multi-Platform Growth Actions Toolbar */}
                <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">أدوات الانتشار والغلاف:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowThumbStudio(true)}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-amber-600" />
                      <span>استوديو الغلاف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleGenerateAbHooks()}
                      disabled={isLoadingAbHooks}
                      className="min-h-[36px] px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#DC2626]" />
                      <span>{isLoadingAbHooks ? "توليد خطافات..." : "3 خطافات A/B"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenShortsRepurposer}
                      className="min-h-[36px] px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-900 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Film className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>تقطيع لـ Shorts (9:16)</span>
                    </button>
                  </div>
                </div>

                <div className="lg:hidden flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5">
                    <button
                      type="button"
                      onClick={() => setShowMobileMiniPreview((v) => !v)}
                      className="min-h-[44px] sm:min-h-[38px] flex items-center gap-2 text-xs font-semibold text-slate-800"
                    >
                      {showMobileMiniPreview ? (
                        <EyeOff className="w-4 h-4 text-slate-500" />
                      ) : (
                        <Eye className="w-4 h-4 text-[#0284C7]" />
                      )}
                      <span>{showMobileMiniPreview ? "إخفاء المعاينة المصغّرة" : "إظهار المعاينة المصغّرة"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveScreen("preview")}
                      className="min-h-[44px] sm:min-h-[36px] px-3.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 whitespace-nowrap"
                    >
                      شاشة كاملة
                    </button>
                  </div>

                  {showMobileMiniPreview && (
                    <StagePreview
                      slides={project.slides}
                      brand={project.brand}
                      aspectRatio={activeAspectRatio}
                      onChangeAspectRatio={handleChangeAspectRatio}
                      activeSlideIndex={activeSlideIndex}
                      onSelectSlide={setActiveSlideIndex}
                      onMoveSlide={handleMoveSlide}
                      onUpdateAudioSettings={handleUpdateAudioSettings}
                      onUpdateOverlaySettings={handleUpdateOverlaySettings}
                      onExportVideo={handleExportVideo}
                      onExportPdf={handleExportPdf}
                      onExportWorksheetPdf={handleExportWorksheetPdf}
                      onExportPptx={handleExportPptx}
                      isExporting={isExporting}
                      exportProgress={exportProgress}
                      exportStatus={exportStatus}
                      exportedUrl={exportedUrl}
                      exportedFilename={exportedFilename}
                      compact
                      seekSignal={seekSignal}
                      onOpenFullPreview={() => setActiveScreen("preview")}
                      onUpdateBrand={handleUpdateBrand}
                    />
                  )}
                </div>

                <SlideEditor
                  slides={project.slides}
                  activeSlideIndex={activeSlideIndex}
                  onSelectSlide={setActiveSlideIndex}
                  onUpdateSlide={handleUpdateSlide}
                  onAddSlide={handleAddSlide}
                  onDuplicateSlide={handleDuplicateSlide}
                  onDeleteSlide={handleDeleteSlide}
                  onMoveSlide={handleMoveSlide}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  canUndo={undoStack.length > 0}
                  canRedo={redoStack.length > 0}
                  onSeekMorphRow={handleSeekMorphRow}
                  onImproveSlide={handleImproveSlide}
                  isImprovingSlide={isImprovingSlide}
                  onGenerateSlideTts={handleGenerateSlideTts}
                  onGenerateMissingTts={handleGenerateMissingTts}
                  onGenerateAllTts={handleGenerateAllTts}
                  ttsLoadingIdx={ttsLoadingIdx}
                  ttsBatchProgress={ttsBatchProgress}
                  onCancelTtsBatch={handleCancelTtsBatch}
                  showCaptionsGlobal={overlaySettings.showCaptions}
                  onToggleCaptionsGlobal={(show) => handleUpdateOverlaySettings({ showCaptions: show })}
                  onAutoFixAllSlides={handleAutoFixAllSlides}
                  onUnifyTheme={handleUnifyTheme}
                  onBalancePacing={handleBalancePacing}
                  onExtendLesson={handleExtendLesson}
                  isExtendingLesson={isExtendingLesson}
                  onVerifyLesson={handleVerifyCurrentLesson}
                  isVerifyingLesson={isVerifyingLesson}
                  questionAnalysis={project.questionAnalysis}
                />
              </div>
            )}

            {/* SCREEN 3: DEDICATED PREVIEW */}
            {activeScreen === "preview" && (
              <div className="flex flex-col items-center">
                <div
                  className={`w-full ${
                    activeAspectRatio === "16:9"
                      ? "max-w-[820px]"
                      : activeAspectRatio === "1:1"
                        ? "max-w-[520px]"
                        : activeAspectRatio === "4:5"
                          ? "max-w-[460px]"
                          : "max-w-[440px]"
                  }`}
                >
                  <StagePreview
                    slides={project.slides}
                    brand={project.brand}
                    aspectRatio={activeAspectRatio}
                    onChangeAspectRatio={handleChangeAspectRatio}
                    activeSlideIndex={activeSlideIndex}
                    onSelectSlide={setActiveSlideIndex}
                    onMoveSlide={handleMoveSlide}
                    onUpdateAudioSettings={handleUpdateAudioSettings}
                    onUpdateOverlaySettings={handleUpdateOverlaySettings}
                    onExportVideo={handleExportVideo}
                    onExportPdf={handleExportPdf}
                    onExportWorksheetPdf={handleExportWorksheetPdf}
                    onExportPptx={handleExportPptx}
                    isExporting={isExporting}
                    exportProgress={exportProgress}
                    exportStatus={exportStatus}
                    exportedUrl={exportedUrl}
                    exportedFilename={exportedFilename}
                    showMergePanel={false}
                    seekSignal={seekSignal}
                    onDragLogo={handleDragLogo}
                    onUpdateBrand={handleUpdateBrand}
                    onUpdateSlide={handleUpdateSlide}
                  />
                  <div className="mt-3">
                    <MultiTrackTimeline
                      slides={project.slides}
                      audioSettings={project.brand.audioSettings}
                      activeSlideIndex={activeSlideIndex}
                      localTime={seekSignal?.slideIndex === activeSlideIndex ? seekSignal.timeSec : 0}
                      lang={project.brand.visualStyle?.studioLanguage || "ar"}
                      onSelectSlide={setActiveSlideIndex}
                      onSeek={(slideIndex, timeSec) =>
                        setSeekSignal({ slideIndex, timeSec, nonce: Date.now() })
                      }
                      onUpdateDuration={(idx, durationSec) =>
                        handleUpdateSlide(idx, { durationSec })
                      }
                      onDuplicateSlide={handleDuplicateSlide}
                      onDeleteSlide={handleDeleteSlide}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SCREEN 4: MERGE & EXPORT */}
            {activeScreen === "export" && (
              <div className="flex flex-col gap-4">
                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900">
                      مقاس ودقة وسلاسة تصدير الفيديو
                    </h2>
                    <span className="text-xs font-mono-num text-slate-500">
                      {ASPECT_RATIO_OPTIONS.find((o) => o.value === activeAspectRatio)?.desc} ·{" "}
                      {activeExportResolution.toUpperCase()} · {activeExportFps}fps
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ASPECT_RATIO_OPTIONS.map((opt) => {
                      const selected = activeAspectRatio === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleChangeAspectRatio(opt.value)}
                          className={`min-h-[52px] px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 ${
                            selected
                              ? "bg-[#0F172A] text-white border-[#0F172A]"
                              : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span className="text-xs font-bold">{opt.label}</span>
                          <span
                            className={`text-[11px] font-mono-num ${
                              selected ? "text-slate-300" : "text-slate-500"
                            }`}
                          >
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {EXPORT_RESOLUTION_OPTIONS.map((q) => {
                      const selected = activeExportResolution === q.value;
                      return (
                        <button
                          key={q.value}
                          type="button"
                          onClick={() => handleChangeExportResolution(q.value)}
                          className={`min-h-[46px] px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 ${
                            selected
                              ? "bg-[#0284C7] text-white border-[#0284C7]"
                              : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span className="text-xs font-bold">{q.label}</span>
                          <span className={`text-[10px] ${selected ? "text-sky-100" : "text-slate-500"}`}>
                            {q.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {(
                      [
                        { fps: 30 as ExportFps, label: "30 إطار/ث (قياسي)", desc: "حجم أصغر وتصدير أسرع" },
                        { fps: 60 as ExportFps, label: "60 إطار/ث (سلاسة فائقة)", desc: "مثالي لحركة الرسوم والمنحنيات" },
                      ]
                    ).map((opt) => {
                      const selected = activeExportFps === opt.fps;
                      return (
                        <button
                          key={opt.fps}
                          type="button"
                          onClick={() => handleChangeExportFps(opt.fps)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-right transition-colors flex flex-col justify-center gap-0.5 ${
                            selected
                              ? "bg-emerald-700 text-white border-emerald-700"
                              : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span className="text-xs font-bold">{opt.label}</span>
                          <span className={`text-[10px] ${selected ? "text-emerald-100" : "text-slate-500"}`}>
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                      <Music className="w-4 h-4 text-slate-700" />
                      <span>هندسة الصوت والدمج (كل شيء اختياري)</span>
                    </h2>
                    <button
                      type="button"
                      onClick={testSfx}
                      className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap"
                    >
                      تجربة النغمة
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.includeTts}
                        onChange={(e) => handleUpdateAudioSettings({ includeTts: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">دمج التعليق الصوتي (الذكي أو المسجّل)</span>
                    </label>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.sfxEnabled}
                        onChange={(e) => handleUpdateAudioSettings({ sfxEnabled: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">دمج المؤثرات الصوتية (SFX)</span>
                    </label>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.voicePolish !== false}
                        onChange={(e) => handleUpdateAudioSettings({ voicePolish: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">تنقية الصوت الاحترافية (Voice EQ)</span>
                    </label>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.autoTrimSilence !== false}
                        onChange={(e) => handleUpdateAudioSettings({ autoTrimSilence: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">قص الصمت التلقائي ومزامنة الصوت</span>
                    </label>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.musicEnabled}
                        onChange={(e) => handleUpdateAudioSettings({ musicEnabled: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">
                        {audioSettings.customMusicBase64 ? "دمج الصوت/الموسيقى المرفوعة" : "دمج موسيقى خلفية هادئة"}
                      </span>
                    </label>

                    <div className="min-h-[44px] flex flex-col justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                        مستوى صوت الخلفية: {Math.round((audioSettings.musicVolume ?? 0.12) * 100)}%
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={0.35}
                        step={0.02}
                        value={audioSettings.musicVolume ?? 0.12}
                        onChange={(e) => handleUpdateAudioSettings({ musicVolume: Number(e.target.value) })}
                        className="w-full accent-[#0F172A]"
                      />
                    </div>

                    <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={audioSettings.musicDucking !== false}
                        onChange={(e) => handleUpdateAudioSettings({ musicDucking: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-semibold text-slate-800">
                        خفض الموسيقى تلقائياً أثناء الكلام (Ducking)
                      </span>
                    </label>

                    <div className="min-h-[44px] flex flex-col justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                          سرعة التعليق الصوتي: {clampNarrationSpeed(audioSettings.narrationSpeed).toFixed(2)}x
                        </span>
                        {clampNarrationSpeed(audioSettings.narrationSpeed) !== 1 && (
                          <button
                            type="button"
                            onClick={() => handleUpdateAudioSettings({ narrationSpeed: 1 })}
                            className="text-[10px] font-semibold text-[#0284C7] hover:underline"
                          >
                            إعادة 1.0x
                          </button>
                        )}
                      </div>
                      <input
                        type="range"
                        min={0.85}
                        max={1.25}
                        step={0.05}
                        value={clampNarrationSpeed(audioSettings.narrationSpeed)}
                        onChange={(e) =>
                          handleUpdateAudioSettings({ narrationSpeed: Number(e.target.value) })
                        }
                        className="w-full accent-[#0F172A]"
                      />
                    </div>

                    {audioSettings.sfxEnabled && (
                      <div className="sm:col-span-2 flex flex-col gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50">
                        <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                          مستوى المؤثرات الصوتية (SFX): {Math.round((audioSettings.sfxVolume ?? 1) * 100)}%
                        </span>
                        <input
                          type="range"
                          min={0.2}
                          max={1.5}
                          step={0.1}
                          value={audioSettings.sfxVolume ?? 1}
                          onChange={(e) =>
                            handleUpdateAudioSettings({ sfxVolume: Number(e.target.value) })
                          }
                          className="w-full accent-[#0F172A]"
                        />
                      </div>
                    )}

                    {audioSettings.musicEnabled && !audioSettings.customMusicBase64 && (
                      <div className="sm:col-span-2 flex flex-col gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50">
                        <label className="text-[11px] font-semibold text-slate-600">
                          طابع الموسيقى التلقائية
                        </label>
                        <select
                          value={audioSettings.musicPreset || "lofi"}
                          onChange={(e) =>
                            handleUpdateAudioSettings({ musicPreset: e.target.value as MusicPreset })
                          }
                          className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white"
                        >
                          {MUSIC_PRESET_OPTIONS.map((mp) => (
                            <option key={mp.value} value={mp.value}>
                              {mp.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {audioSettings.customMusicBase64 && (
                      <div className="sm:col-span-2 flex flex-col gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50">
                        <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                          نقطة بداية الموسيقى المرفوعة (Trim Offset): {audioSettings.musicStartOffsetSec ?? 0} ث
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={120}
                          step={1}
                          value={audioSettings.musicStartOffsetSec ?? 0}
                          onChange={(e) =>
                            handleUpdateAudioSettings({ musicStartOffsetSec: Number(e.target.value) })
                          }
                          className="w-full accent-[#0F172A]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-xs">
                    <input
                      ref={customMusicInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadCustomMusic(e.target.files?.[0]);
                        e.currentTarget.value = "";
                      }}
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-semibold text-slate-800">ملف صوت أو موسيقى خلفية خاص بك (اختياري)</span>
                      <span className="text-[11px] text-slate-500 truncate max-w-[260px]">
                        {audioSettings.customMusicName
                          ? `المرفوع: ${audioSettings.customMusicName}`
                          : "يمكنك رفع مقطع MP3/WAV أو تسجيل صوت كامل ليعمل خلف الفيديو"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => customMusicInputRef.current?.click()}
                        disabled={isUploadingCustomMusic}
                        className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isUploadingCustomMusic ? "جارٍ الرفع..." : audioSettings.customMusicBase64 ? "تغيير الملف" : "رفع صوت للخلفية"}</span>
                      </button>
                      {audioSettings.customMusicBase64 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateAudioSettings({
                              customMusicBase64: undefined,
                              customMusicName: undefined,
                              musicStartOffsetSec: 0,
                            })
                          }
                          className="min-h-[36px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-200 bg-white text-red-600 font-semibold hover:bg-red-50 whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900">عناصر الشاشة الظاهرة</h2>
                    <button
                      type="button"
                      onClick={() => setIsSidebarOpen(true)}
                      className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap"
                    >
                      إعدادات الصوت والقوالب
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showCaptions}
                        onChange={(e) => handleUpdateOverlaySettings({ showCaptions: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">الترجمة السفلية</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showHeader}
                        onChange={(e) => handleUpdateOverlaySettings({ showHeader: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">الشعار والاسم</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showCounter !== false}
                        onChange={(e) => handleUpdateOverlaySettings({ showCounter: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">عداد المشاهد</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showSlideTitle !== false}
                        onChange={(e) => handleUpdateOverlaySettings({ showSlideTitle: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">عنوان المشهد</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showKicker !== false}
                        onChange={(e) => handleUpdateOverlaySettings({ showKicker: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">الوسم التوضيحي</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overlaySettings.showProgressBar}
                        onChange={(e) => handleUpdateOverlaySettings({ showProgressBar: e.target.checked })}
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">شريط التقدم</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeVisualStyle.showChapterBumpers !== false}
                        onChange={(e) =>
                          handleUpdateVisualStyle({ showChapterBumpers: e.target.checked })
                        }
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">فواصل الفصول البصرية</span>
                    </label>
                    <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(activeVisualStyle.showPinnedFormula)}
                        onChange={(e) =>
                          handleUpdateVisualStyle({ showPinnedFormula: e.target.checked })
                        }
                        className="accent-[#0F172A] w-4 h-4"
                      />
                      <span className="font-medium">تثبيت القاعدة المرجعية</span>
                    </label>
                    {activeAspectRatio === "16:9" && (
                      <label className="min-h-[42px] flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 cursor-pointer col-span-2">
                        <input
                          type="checkbox"
                          checked={activeVisualStyle.youtubeEndScreen !== false}
                          onChange={(e) =>
                            handleUpdateVisualStyle({ youtubeEndScreen: e.target.checked })
                          }
                          className="accent-[#0F172A] w-4 h-4"
                        />
                        <span className="font-medium">إضافة شاشة نهاية يوتيوب (5.5 ث) تلقائياً في 16:9</span>
                      </label>
                    )}
                  </div>

                  {overlaySettings.showProgressBar && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <label className="text-xs font-semibold text-slate-700">
                        شكل شريط التقدم
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                        {PROGRESS_STYLE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleUpdateOverlaySettings({ progressBarStyle: opt.id })}
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                              (overlaySettings.progressBarStyle || "continuous") === opt.id
                                ? "bg-[#0F172A] text-white border-[#0F172A]"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 pt-1">
                    <label className="text-xs font-semibold text-slate-700">
                      موضع العنوان والعداد العلوي
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "right", label: "يمين" },
                          { id: "center", label: "وسط" },
                          { id: "left", label: "يسار" },
                        ] as { id: SlideHeaderAlign; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateOverlaySettings({ slideHeaderAlign: opt.id })}
                          className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                            (overlaySettings.slideHeaderAlign || "right") === opt.id
                              ? "bg-[#0F172A] text-white border-[#0F172A]"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-1">
                    <label className="text-xs font-semibold text-slate-700">حركة الانتقال بين المشاهد</label>
                    <select
                      value={overlaySettings.transition || "none"}
                      onChange={(e) =>
                        handleUpdateOverlaySettings({
                          transition: e.target.value as SlideTransitionType,
                        })
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white"
                    >
                      {TRANSITION_OPTIONS.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {overlaySettings.showCaptions && (
                    <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-semibold text-slate-600">موضع الترجمة</label>
                        <select
                          value={overlaySettings.captionPosition || "bottom"}
                          onChange={(e) =>
                            handleUpdateOverlaySettings({
                              captionPosition: e.target.value as CaptionPosition,
                            })
                          }
                          className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                        >
                          <option value="bottom">الأسفل (افتراضي)</option>
                          <option value="middle">المنتصف</option>
                          <option value="top">الأعلى</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-semibold text-slate-600">تمييز الكلمة النشطة</label>
                        <select
                          value={overlaySettings.captionHighlightStyle || "pill"}
                          onChange={(e) =>
                            handleUpdateOverlaySettings({
                              captionHighlightStyle: e.target.value as CaptionHighlightStyle,
                            })
                          }
                          className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                        >
                          {CAPTION_STYLE_OPTIONS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col justify-center gap-1">
                        <span className="text-[11px] font-semibold text-slate-600 font-mono-num">
                          حجم الترجمة: {Math.round((overlaySettings.captionScale ?? 1) * 100)}%
                        </span>
                        <input
                          type="range"
                          min={0.8}
                          max={1.3}
                          step={0.05}
                          value={overlaySettings.captionScale ?? 1}
                          onChange={(e) =>
                            handleUpdateOverlaySettings({ captionScale: Number(e.target.value) })
                          }
                          className="w-full accent-[#0F172A]"
                        />
                      </div>
                    </div>
                  )}
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
                      <ImagePlus className="w-4 h-4 text-slate-700" />
                      <span>أدوات الغلاف والانتشار وتقطيع الريلز</span>
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowThumbStudio(true)}
                        className="min-h-[34px] px-3 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                      >
                        فتح استوديو الغلاف الاحترافي
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateAbHooks()}
                        disabled={isLoadingAbHooks}
                        className="min-h-[34px] px-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 whitespace-nowrap"
                      >
                        3 خطافات A/B
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenShortsRepurposer}
                        className="min-h-[34px] px-3 rounded-lg border border-sky-200 bg-sky-50 text-sky-900 text-xs font-semibold hover:bg-sky-100 whitespace-nowrap"
                      >
                        تقطيع لـ Shorts
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="flex flex-col gap-1">
                      <label className="font-semibold text-slate-600">اختر المشهد للغلاف السريع</label>
                      <select
                        value={Math.min(thumbSlideIndex, Math.max(0, project.slides.length - 1))}
                        onChange={(e) => setThumbSlideIndex(Number(e.target.value))}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                      >
                        {project.slides.map((s, idx) => (
                          <option key={s.id} value={idx}>
                            {idx + 1}. {s.title || s.kicker || `مشهد ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-semibold text-slate-600">شريط عنوان بارز (اختياري)</label>
                      <input
                        type="text"
                        value={thumbHeadline}
                        onChange={(e) => setThumbHeadline(e.target.value)}
                        placeholder="مثل: سر خطير في 10 ثوانٍ!"
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateThumbnail}
                      disabled={isGeneratingThumb}
                      className="min-h-[40px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{isGeneratingThumb ? "جارٍ رسم الغلاف..." : "توليد صورة مصغّرة سريعة"}</span>
                    </button>
                    {thumbPreviewUrl && (
                      <button
                        type="button"
                        onClick={handleDownloadThumbnail}
                        className="min-h-[40px] flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>حفظ / تحميل PNG</span>
                      </button>
                    )}
                  </div>

                  {thumbPreviewUrl && (
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex justify-center">
                      <img
                        src={thumbPreviewUrl}
                        alt="معاينة الصورة المصغّرة"
                        className="max-h-56 rounded-lg shadow-sm border border-slate-200"
                      />
                    </div>
                  )}
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-display font-bold text-slate-900">
                      استوديو الشعار والاسم والشفافية والحركة
                    </h2>
                    <span className="text-[11px] text-slate-500">يمكنك سحب الشعار مباشرة على المعاينة</span>
                  </div>
                  <BrandLogoStudio
                    brand={project.brand}
                    onUpdateBrand={(patch) =>
                      setProject((prev) => ({ ...prev, brand: { ...prev.brand, ...patch } }))
                    }
                    onAvatarUpload={handleAvatarUpload}
                  />
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                  {(() => {
                    const retentionTips = auditProjectRetention(project);
                    if (retentionTips.length === 0) return null;
                    return (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-amber-900">
                            فحص الاحتفاظ بالمشاهد (إرشادات يوتيوب قبل التصدير)
                          </span>
                          <span className="text-[11px] font-medium text-amber-800">
                            {retentionTips.length} {retentionTips.length === 1 ? "ملاحظة" : "ملاحظات"}
                          </span>
                        </div>
                        <ul className="flex flex-col gap-1.5 text-xs text-amber-950">
                          {retentionTips.map((tip, idx) => (
                            <li
                              key={`${idx}-${tip.slideIndex ?? "all"}`}
                              className="flex flex-wrap items-center justify-between gap-2 leading-relaxed"
                            >
                              <span>• {tip.message}</span>
                              {typeof tip.slideIndex === "number" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveSlideIndex(tip.slideIndex!);
                                    setActiveScreen("editor");
                                  }}
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-[11px] font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                                >
                                  انتقل للمشهد {tip.slideIndex + 1}
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}

                  {isExporting || isPreparingMissingTtsAndExport ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs text-slate-700 font-medium">
                        <span>
                          {isPreparingMissingTtsAndExport && !isExporting && ttsBatchProgress
                            ? `توليد التعليق الصوتي (${ttsBatchProgress.done}/${ttsBatchProgress.total}) قبل التصدير...`
                            : exportStatus}
                        </span>
                        <span className="font-mono-num">
                          {isPreparingMissingTtsAndExport && !isExporting && ttsBatchProgress
                            ? `${Math.round((ttsBatchProgress.done / Math.max(1, ttsBatchProgress.total)) * 100)}%`
                            : `${exportProgress}%`}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#DC2626] transition-all duration-150"
                          style={{
                            width: `${
                              isPreparingMissingTtsAndExport && !isExporting && ttsBatchProgress
                                ? Math.round((ttsBatchProgress.done / Math.max(1, ttsBatchProgress.total)) * 100)
                                : exportProgress
                            }%`,
                          }}
                        />
                      </div>
                      {isExporting && (
                        <button
                          type="button"
                          onClick={handleCancelExport}
                          className="self-start min-h-[38px] px-3.5 rounded-xl border border-rose-300 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
                        >
                          إلغاء التصدير
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {(() => {
                        const missingTtsCount = project.slides.filter(
                          (s) => s.narration.trim() && !s.audioBase64
                        ).length;
                        if (missingTtsCount === 0 || audioSettings.includeTts === false) return null;
                        return (
                          <div className="rounded-xl border border-sky-200 bg-sky-50/75 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-sky-950">
                              يوجد {missingTtsCount}{" "}
                              {missingTtsCount === 1 ? "مشهد" : "مشاهد"} بنص مكتوب بدون تعليق صوتي
                            </span>
                            <button
                              type="button"
                              onClick={() => void handlePrepareMissingTtsAndExport()}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-bold hover:bg-sky-700 transition-colors whitespace-nowrap"
                            >
                              توليد الأصوات الناقصة + تصدير الفيديو
                            </button>
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={handleExportVideo}
                        className="w-full min-h-[48px] flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-red-700 transition-colors whitespace-nowrap"
                      >
                        <Download className="w-4 h-4" />
                        <span>تصدير الفيديو بالخيارات المختارة</span>
                      </button>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => void handleExportCarousel()}
                          className="min-h-[52px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-violet-300 bg-violet-50/60 hover:bg-violet-100/70 text-slate-900 transition-colors text-right"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Images className="w-4 h-4 text-violet-700 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">صور منشورات (Carousel PNG)</div>
                              <div className="text-[11px] text-violet-900/80 truncate">كل الشرائح PNG لإنستغرام وفيسبوك</div>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportPdf}
                          className="min-h-[52px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/70 hover:bg-slate-100 text-slate-900 transition-colors text-right"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">تصدير كملف PDF</div>
                              <div className="text-[11px] text-slate-500 truncate">شرائح العرض + ملخص الدرس</div>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportWorksheetPdf}
                          className="min-h-[52px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/60 hover:bg-emerald-100/70 text-slate-900 transition-colors text-right"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClipboardCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">ورقة عمل + حلول (PDF)</div>
                              <div className="text-[11px] text-emerald-800/80 truncate">تمارين للطلاب + دليل المعلم</div>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportPptx}
                          className="min-h-[52px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/70 hover:bg-slate-100 text-slate-900 transition-colors text-right"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Presentation className="w-4 h-4 text-amber-600 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">عرض PowerPoint (.pptx)</div>
                              <div className="text-[11px] text-slate-500 truncate">شرائح العرض + ملاحظات المعلم</div>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportPlayableQuiz}
                          className="min-h-[52px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-sky-300 bg-sky-50/70 hover:bg-sky-100/80 text-slate-900 transition-colors text-right"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Sparkles className="w-4 h-4 text-[#0284C7] shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">اختبار ويب (HTML5)</div>
                              <div className="text-[11px] text-sky-800/80 truncate">صفحة تفاعلية قابلة للعب</div>
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}

                  {exportedUrl && !isExporting && (
                    <a
                      href={exportedUrl}
                      download={exportedFilename}
                      className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-900 text-xs font-semibold hover:bg-slate-50 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>تحميل الملف الجاهز ({exportedFilename})</span>
                    </a>
                  )}

                  {(() => {
                    const packs = buildPlatformPublishingPacks(project);
                    return (
                      <div className="border-t border-slate-100 pt-3 flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                            {(
                              [
                                { id: "youtube", label: "يوتيوب بالفصول" },
                                { id: "facebook", label: "فيسبوك + التعليق المثبت" },
                                { id: "tiktok", label: "تيك توك وريلز" },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setPublishPlatformTab(tab.id)}
                                className={`px-2.5 py-1 rounded-md font-bold transition-colors whitespace-nowrap ${
                                  publishPlatformTab === tab.id
                                    ? "bg-white text-slate-900 shadow-xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleDownloadSrt}
                              className="min-h-[34px] flex items-center gap-1 px-2.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>ترجمة SRT</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleGenerateYoutubeGrowth()}
                              disabled={isGeneratingGrowth}
                              className="min-h-[34px] flex items-center gap-1 px-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                {isGeneratingGrowth
                                  ? "جارٍ توليد باقة يوتيوب..."
                                  : activeVisualStyle.youtubeGrowth
                                    ? "تحديث باقة النمو"
                                    : "باقة نمو يوتيوب (EN + Tags)"}
                              </span>
                            </button>
                            {activeVisualStyle.youtubeGrowth?.englishSegments?.length ? (
                              <button
                                type="button"
                                onClick={() => void handleDownloadEnglishSrt()}
                                className="min-h-[34px] flex items-center gap-1 px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>ترجمة EN .srt</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                const text =
                                  publishPlatformTab === "youtube"
                                    ? packs.youtube
                                    : publishPlatformTab === "facebook"
                                      ? packs.facebook
                                      : packs.tiktokReels;
                                void copyTextToClipboard(text).then((ok) => {
                                  if (ok) setNoticeMsg("تم نسخ وصف المنصة المختارة مع الهاشتاغات.");
                                });
                              }}
                              className="min-h-[34px] flex items-center gap-1 px-3 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>نسخ وصف المنصة</span>
                            </button>
                            {publishPlatformTab === "youtube" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void copyTextToClipboard(packs.youtubePinnedComment).then((ok) => {
                                    if (ok) setNoticeMsg("تم نسخ أول تعليق مثبت ليوتيوب.");
                                  })
                                }
                                className="min-h-[34px] flex items-center gap-1 px-2.5 rounded-lg border border-sky-200 bg-sky-50 text-xs font-semibold text-sky-900 hover:bg-sky-100 whitespace-nowrap"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>نسخ أول تعليق ليوتيوب</span>
                              </button>
                            )}
                            {publishPlatformTab === "facebook" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void copyTextToClipboard(packs.facebookPinnedComment).then((ok) => {
                                    if (ok) setNoticeMsg("تم نسخ أول تعليق مثبت لفيسبوك.");
                                  })
                                }
                                className="min-h-[34px] flex items-center gap-1 px-2.5 rounded-lg border border-sky-200 bg-sky-50 text-xs font-semibold text-sky-900 hover:bg-sky-100 whitespace-nowrap"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>نسخ التعليق المثبت</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-36 overflow-y-auto font-sans">
                          {publishPlatformTab === "youtube"
                            ? `${packs.youtube}\n\n--- أول تعليق مثبت مقترح ليوتيوب ---\n${packs.youtubePinnedComment}`
                            : publishPlatformTab === "facebook"
                              ? `${packs.facebook}\n\n--- أول تعليق مثبت ---\n${packs.facebookPinnedComment}`
                              : packs.tiktokReels}
                        </pre>

                        {activeVisualStyle.youtubeGrowth && (
                          <div className="rounded-xl border border-amber-200/80 bg-amber-50/45 p-3 flex flex-col gap-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                حزمة النمو والـ SEO الجاهزة ليوتيوب
                              </span>
                              <div className="flex items-center gap-1.5">
                                {activeVisualStyle.youtubeGrowth.tags?.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyTextToClipboard(
                                        activeVisualStyle.youtubeGrowth!.tags.join(", ")
                                      ).then((ok) => {
                                        if (ok) setNoticeMsg("تم نسخ جميع وسوم يوتيوب (Tags).");
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    نسخ الوسوم ({activeVisualStyle.youtubeGrowth.tags.length})
                                  </button>
                                )}
                                {activeVisualStyle.youtubeGrowth.communityPoll?.question && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const poll = activeVisualStyle.youtubeGrowth!.communityPoll;
                                      const pollText = `${poll.question}\n${poll.options.map((o, idx) => `${idx + 1}. ${o}`).join("\n")}`;
                                      void copyTextToClipboard(pollText).then((ok) => {
                                        if (ok) setNoticeMsg("تم نسخ استفتاء تبويب المنتدى.");
                                      });
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    نسخ استفتاء المنتدى
                                  </button>
                                )}
                              </div>
                            </div>

                            {activeVisualStyle.youtubeGrowth.variants?.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                {activeVisualStyle.youtubeGrowth.variants.map((v) => (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => {
                                      setProject((prev) => ({ ...prev, title: v.videoTitle }));
                                      setNoticeMsg("تم تطبيق عنوان يوتيوب المقترح على المشروع.");
                                    }}
                                    className="text-right p-2 rounded-lg border border-slate-200 bg-white hover:border-amber-400 transition-colors flex flex-col gap-0.5"
                                  >
                                    <span className="text-[10px] font-bold text-amber-700">
                                      {v.angleLabel} — اضغط للاعتماد
                                    </span>
                                    <span className="text-[11px] font-bold text-slate-900 line-clamp-2">
                                      {v.videoTitle}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {activeVisualStyle.youtubeGrowth.tags?.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {activeVisualStyle.youtubeGrowth.tags.slice(0, 12).map((tag, i) => (
                                  <span
                                    key={`${tag}-${i}`}
                                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-medium text-slate-700"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}

                            {activeVisualStyle.youtubeGrowth.communityPoll?.question && (
                              <div className="rounded-lg bg-white border border-slate-200 p-2.5 flex flex-col gap-1">
                                <span className="text-[11px] font-bold text-slate-900">
                                  استفتاء مقترح: {activeVisualStyle.youtubeGrowth.communityPoll.question}
                                </span>
                                <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-600">
                                  {activeVisualStyle.youtubeGrowth.communityPoll.options.map((opt, idx) => (
                                    <span key={idx} className="px-2 py-0.5 rounded bg-slate-100">
                                      {opt}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </section>
              </div>
            )}
          </div>

          {/* Desktop Right Live Preview Column */}
          {activeScreen !== "preview" && (
            <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20 min-w-0">
              <StagePreview
                slides={project.slides}
                brand={project.brand}
                aspectRatio={activeAspectRatio}
                onChangeAspectRatio={handleChangeAspectRatio}
                activeSlideIndex={activeSlideIndex}
                onSelectSlide={setActiveSlideIndex}
                onMoveSlide={handleMoveSlide}
                onUpdateAudioSettings={handleUpdateAudioSettings}
                onUpdateOverlaySettings={handleUpdateOverlaySettings}
                onExportVideo={handleExportVideo}
                onExportPdf={handleExportPdf}
                onExportWorksheetPdf={handleExportWorksheetPdf}
                onExportPptx={handleExportPptx}
                isExporting={isExporting}
                exportProgress={exportProgress}
                exportStatus={exportStatus}
                exportedUrl={exportedUrl}
                exportedFilename={exportedFilename}
                showMergePanel={activeScreen !== "export"}
                seekSignal={seekSignal}
                onDragLogo={handleDragLogo}
                onUpdateBrand={handleUpdateBrand}
                onUpdateSlide={handleUpdateSlide}
              />
            </div>
          )}
        </div>
      </main>

      {/* Fixed Bottom Thumb Navigation Bar (Mobile < lg) */}
      <nav
        aria-label="التنقل السفلي للاستوديو"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center pb-[env(safe-area-inset-bottom)]"
      >
        <button
          type="button"
          onClick={() => setActiveScreen("generate")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "generate" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Sparkles className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">توليد</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen("editor")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "editor" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Layers className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">المشاهد</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen("preview")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "preview" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Play className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">المعاينة</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen("export")}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeScreen === "export" ? "text-[#DC2626]" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-[10px] font-semibold whitespace-nowrap">التصدير</span>
        </button>
      </nav>

      <QuotaCounterModal
        isOpen={isQuotaModalOpen}
        onClose={() => setIsQuotaModalOpen(false)}
        quotaStatus={quotaStatus}
        isLoading={isLoadingQuota}
        onRefresh={() => void refreshQuotaStatus()}
        onResetCooldowns={(resetCounts) => void handleResetQuotaCooldowns(resetCounts)}
      />

      {showThumbStudio && (
        <ThumbnailStudioModal
          project={project}
          initialSlideIndex={activeSlideIndex}
          onApplyVideoTitle={(nextTitle) => {
            setProject((prev) => ({ ...prev, title: nextTitle }));
            setNoticeMsg("تم اعتماد عنوان يوتيوب الجديد للمشروع.");
          }}
          onSaveYoutubeGrowthPack={(pack) => {
            handleUpdateVisualStyle({ youtubeGrowth: pack });
          }}
          onClose={() => setShowThumbStudio(false)}
        />
      )}

      {showAbHooksModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          dir="rtl"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#DC2626]" />
                <h3 className="text-sm font-display font-bold text-slate-900">
                  مولّد خطافات البداية (A/B Hook Variants)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAbHooksModal(false)}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex flex-col gap-3">
              {isLoadingAbHooks && (
                <div className="p-6 text-center text-xs font-semibold text-slate-600">
                  جارٍ ابتكار 3 افتتاحيات احترافية لرفع نسبة النقر والمشاهدة...
                </div>
              )}
              {!isLoadingAbHooks && (project.abHooks || []).length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">
                  اضغط إعادة التوليد لابتكار 3 افتتاحيات مختلفة للمشهد الأول.
                </div>
              )}
              {(project.abHooks || []).map((hk) => (
                <div
                  key={hk.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#DC2626]">{hk.styleLabel}</span>
                    <button
                      type="button"
                      onClick={() => handleApplyAbHook(hk)}
                      className="min-h-[34px] px-3 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                    >
                      تطبيق على المشهد الأول
                    </button>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{hk.title}</div>
                  <div className="text-xs text-slate-600">
                    <span dir="ltr" className="font-mono-num font-semibold text-slate-800">{hk.mainExpression}</span>
                    {hk.badgeText ? ` — ${hk.badgeText}` : ""}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{hk.narration}</p>
                </div>
              ))}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => void handleGenerateAbHooks()}
                disabled={isLoadingAbHooks}
                className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                إعادة توليد 3 خطافات
              </button>
              <button
                type="button"
                onClick={() => setShowAbHooksModal(false)}
                className="min-h-[36px] px-4 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {showShortsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          dir="rtl"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-[#0284C7]" />
                <h3 className="text-sm font-display font-bold text-slate-900">
                  تحويل الدرس الطويل إلى مقاطع Shorts / Reels (9:16)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShortsModal(false)}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex flex-col gap-2.5">
              {repurposedShorts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  هذا الدرس قصير بالفعل ولا يحتاج لتقسيم إضافي.
                </div>
              ) : (
                repurposedShorts.map((shortProj) => (
                  <div
                    key={shortProj.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 truncate">{shortProj.title}</div>
                      <div className="text-[11px] text-slate-500 font-mono-num">
                        {shortProj.slides.length} مشاهد · 9:16 عمودي
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProject(shortProj);
                        resetHistory();
                        setActiveSlideIndex(0);
                        setExportedUrl(null);
                        setShowShortsModal(false);
                        setActiveScreen("editor");
                        setNoticeMsg(`تم فتح المقطع «${shortProj.title}» جاهزاً للتعديل والتصدير.`);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                    >
                      فتح في المحرر
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
              {repurposedShorts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextSaved = [...repurposedShorts, ...savedProjects.filter((p) => !repurposedShorts.some((r) => r.id === p.id))];
                    setSavedProjects(nextSaved);
                    repurposedShorts.forEach((sp) => {
                      void saveProjectToDb(sp);
                    });
                    setShowShortsModal(false);
                    setNoticeMsg(`تم حفظ ${repurposedShorts.length} مقاطع Shorts عمودية في مكتبة المشاريع.`);
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#0284C7] text-white text-xs font-bold hover:bg-sky-700 whitespace-nowrap"
                >
                  حفظ جميع المقاطع بالمكتبة ({repurposedShorts.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowShortsModal(false)}
                className="min-h-[38px] px-4 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200 mr-auto"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
      {showCarouselModal && carouselResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          dir="rtl"
        >
          <div className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Images className="w-4 h-4 text-violet-600" />
                <h3 className="text-sm font-display font-bold text-slate-900">
                  سلسلة صور المنشورات ({carouselResult.images.length} شرائح PNG)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCarouselModal(false)}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
              {carouselResult.images.map((img) => (
                <div
                  key={img.filename}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2 flex flex-col gap-2"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.title}
                    className="w-full aspect-square object-contain rounded-lg bg-slate-900/5 border border-slate-200"
                  />
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-800 truncate">
                      {img.index + 1}. {img.title}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void saveOrDownloadDataUrl(img.dataUrl, img.filename, `شريحة ${img.index + 1}`)
                      }
                      className="min-h-[30px] px-2 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-800 hover:bg-slate-100 shrink-0"
                    >
                      حفظ PNG
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  void saveOrDownloadBlob(
                    carouselResult.zipBlob,
                    carouselResult.zipFilename,
                    "حزمة صور المنشورات ZIP"
                  )
                }
                className="min-h-[40px] px-4 rounded-xl bg-violet-700 text-white text-xs font-bold hover:bg-violet-800 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>تحميل جميع الصور دفعة واحدة (.zip)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCarouselModal(false)}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {showScriptImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          dir="rtl"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-violet-600" />
                <h3 className="text-sm font-display font-bold text-slate-900">
                  استيراد نص جاهز وتقسيمه إلى مشاهد
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptImportModal(false)}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-700">عنوان الدرس (اختياري)</label>
                <input
                  type="text"
                  value={scriptImportTitle}
                  onChange={(e) => setScriptImportTitle(e.target.value)}
                  placeholder="مثلاً: حل المعادلات من الدرجة الأولى خطوة بخطوة"
                  className="min-h-[40px] px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-700">
                  ألصق النص أو الخطوات (افصل بين كل مشهد بسطر فارغ أو أرقام 1. 2. 3.)
                </label>
                <textarea
                  rows={8}
                  value={scriptImportText}
                  onChange={(e) => setScriptImportText(e.target.value)}
                  placeholder={`مثال:\nالمقدمة: لماذا نستخدم المعادلات؟\n\nالخطوة 1: التخلص من الجمع\nx + 5 = 12\nنطرح 5 من الطرفين\nx = 7`}
                  className="px-3 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImportScriptInstant}
                  disabled={isGeneratingLesson}
                  className="min-h-[40px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  تقسيم فوري إلى المحرر (مجاني)
                </button>
                <button
                  type="button"
                  onClick={() => void handleImportScriptWithAi()}
                  disabled={isGeneratingLesson}
                  className="min-h-[40px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تنسيق وتحريك بالذكاء</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowScriptImportModal(false)}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
      <MathFactoryPanel
        open={showFactoryPanel}
        onClose={() => setShowFactoryPanel(false)}
        visualStyle={project.brand.visualStyle || {}}
        activeSlide={project.slides[activeSlideIndex]}
        validationReport={validationReport}
        onUpdateVisualStyle={handleUpdateVisualStyle}
        onLoadDemo={handleLoadDemoProject}
        onRunValidation={() => {
          handleRunValidation();
        }}
        onAutoFixAll={() => {
          handleAutoFixAllSlides();
          setTimeout(() => {
            handleRunValidation();
          }, 50);
        }}
        onSelectCase={handleSelectGeoCase}
        onUpdateVertex={handleUpdateGeoVertex}
      />
      <JobsCenterModal
        open={showJobsModal}
        initialTab={jobsModalTab}
        userId={cloudUser?.uid ?? null}
        onClose={() => setShowJobsModal(false)}
        onOpenProject={(targetProjectId) => {
          const found = latestSavedProjectsRef.current.find((p) => p.id === targetProjectId);
          if (found) {
            setProject(found);
            setActiveSlideIndex(0);
          } else if (latestProjectRef.current.id === targetProjectId) {
            setActiveScreen("editor");
          } else {
            setNoticeMsg("المشروع المرتبط بهذه المهمة غير متاح محلياً حالياً.");
          }
        }}
        onPreviewVideo={() => {
          setActiveScreen("export");
        }}
        onCancelJob={() => {
          if (exportAbortRef.current) {
            exportAbortRef.current.abort();
          }
        }}
      />
    </div>
  );
}
