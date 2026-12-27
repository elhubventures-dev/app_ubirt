import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useCreatorStudio } from "@/hooks/useCreatorStudio";
import { useToast } from "@/components/ui/use-toast";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { InputField } from "@/components/ui/InputField";
import { cn } from "@/lib/utils";
import { getDataMode } from "@/api/dataProvider";
import { getApiUrl } from "@/lib/apiBase";
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_MEDIA_ACCEPT,
  isAllowedImageFile,
  isAllowedVideoFile,
  validateMediaFile,
} from "@/lib/uploadPolicy";
import { motion, AnimatePresence } from "framer-motion";
import { VideoFilters, getFilterClass } from "@/components/studio/VideoFilters";
import { AudioLibrary } from "@/components/studio/AudioLibrary";
import CaptionGenerator from "@/components/studio/CaptionGenerator";
import { getSoundById } from "@/lib/soundLibrary";
import { enqueueOfflineUpload, isLikelyNetworkError } from "@/lib/offlineUploadQueue";

const selectClass =
  "w-full rounded-2xl px-4 py-3 bg-white/5 border border-white/10 text-white focus:bg-white/10 transition-colors outline-none";

const UPLOAD_DRAFT_KEY = "ubirt.upload.wizard";

function loadUploadDraft() {
  try {
    const raw = localStorage.getItem(UPLOAD_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function resizeImageToBase64(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export default function Upload() {
  const savedDraft = loadUploadDraft();
  const [step, setStep] = useState(savedDraft?.step ?? 1);
  const [title, setTitle] = useState(savedDraft?.title ?? "");
  const [description, setDescription] = useState(savedDraft?.description ?? "");
  const [category, setCategory] = useState(savedDraft?.category ?? "Product");
  const [visibility, setVisibility] = useState(savedDraft?.visibility ?? "public");
  const [subscribersOnly, setSubscribersOnly] = useState(Boolean(savedDraft?.subscribersOnly));
  const [ppvPriceCoins, setPpvPriceCoins] = useState(savedDraft?.ppvPriceCoins ?? 0);
  const [scheduledAt, setScheduledAt] = useState(savedDraft?.scheduledAt ?? "");

  // Media state: single video/photo OR multi-image carousel
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [mediaKind, setMediaKind] = useState("image"); // "image" | "video" | "carousel"
  const [carouselItems, setCarouselItems] = useState([]); // [{ file, preview }]

  // Video editing state: trimming + cover frame
  const [videoDuration, setVideoDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [coverUrl, setCoverUrl] = useState(null);

  // Remix / Duet / Stitch state
  const [remixSource, setRemixSource] = useState(null);
  const [remixType, setRemixType] = useState(null); // "duet" | "stitch" | "remix"

  // Studio extras
  const [filter, setFilter] = useState(savedDraft?.filter ?? "none");
  const [audio, setAudio] = useState(savedDraft?.audio ?? "original");
  const [captions, setCaptions] = useState(savedDraft?.captions ?? []);
  const [locationTag, setLocationTag] = useState(savedDraft?.locationTag ?? "");
  const [coAuthorUsername, setCoAuthorUsername] = useState(savedDraft?.coAuthorUsername ?? "");
  const [pollOptions, setPollOptions] = useState(savedDraft?.pollOptions ?? ["", ""]);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const fileInputRef = useRef(null);
  const carouselInputRef = useRef(null);
  const videoPreviewRef = useRef(null);

  const { saveUpload, isSavingUpload, publishUpload, isPublishingUpload } = useCreatorStudio();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const canUploadFiles = getDataMode() !== "mock";
  const selectedSound = getSoundById(audio);

  useEffect(() => {
    const soundId = new URLSearchParams(location.search).get("sound");
    if (soundId && getSoundById(soundId)) setAudio(soundId);
  }, [location.search]);

  useEffect(() => {
    if (location.state?.remixSource) {
      setRemixSource(location.state.remixSource);
      setRemixType(location.state.remixType || "duet");
      if (!title) {
        setTitle(`${(location.state.remixType || "duet").toUpperCase()} with @${location.state.remixSource.username}`);
      }
    }
    const recorded = location.state?.recordedFile;
    const preview = location.state?.recordedPreview;
    if (recorded) {
      const kind = location.state?.recordedType || (isAllowedVideoFile(recorded) ? "video" : "image");
      setFile(recorded);
      setFilePreview(preview || URL.createObjectURL(recorded));
      setMediaKind(kind);
      setCarouselItems([]);
      setStep(2);
    }
  }, [location.state]);

  useEffect(() => {
    localStorage.setItem(
      UPLOAD_DRAFT_KEY,
      JSON.stringify({
        step: file || carouselItems.length ? step : 1,
        title,
        description,
        category,
        visibility,
        subscribersOnly,
        ppvPriceCoins,
        scheduledAt,
        filter,
        audio,
        captions,
        locationTag,
        coAuthorUsername,
        pollOptions,
      })
    );
  }, [
    step,
    file,
    carouselItems.length,
    title,
    description,
    category,
    visibility,
    subscribersOnly,
    ppvPriceCoins,
    scheduledAt,
    filter,
    audio,
    captions,
    locationTag,
    coAuthorUsername,
    pollOptions,
  ]);

  const buildUploadPayload = () => {
    const validPolls = pollOptions.map((o) => o.trim()).filter(Boolean);
    return {
      title: title.trim() || "Untitled Post",
      description: description.trim(),
      category,
      visibility,
      subscribersOnly,
      ppvPriceCoins: Math.max(0, parseInt(ppvPriceCoins, 10) || 0),
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      filter,
      audio,
      captions,
      locationTag: locationTag.trim(),
      coAuthorUsername: coAuthorUsername.trim(),
      pollOptions: validPolls.length >= 2 ? validPolls.slice(0, 4) : null,
      carouselFiles: mediaKind === "carousel" ? carouselItems.map((i) => i.file) : null,
      coverUrl,
      trimStart: mediaKind === "video" ? Number(trimStart.toFixed(1)) : null,
      trimEnd: mediaKind === "video" && trimEnd > trimStart ? Number(trimEnd.toFixed(1)) : null,
      remixOf: remixSource?.id ?? null,
      remixType: remixSource ? remixType || "duet" : null,
      remixSource: remixSource
        ? {
            id: remixSource.id,
            username: remixSource.username,
            author: remixSource.author,
            media_url: remixSource.media_url,
            media_type: remixSource.media_type,
            caption: remixSource.caption,
          }
        : null,
    };
  };

  const handleFileChange = (e) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    if (!selectedFiles.length) return;

    if (selectedFiles.length > 1) {
      const imagesOnly = selectedFiles.filter(isAllowedImageFile).slice(0, 8);
      if (imagesOnly.length < 2) {
        toast({ title: "Carousel requires images", description: "Select 2–8 JPG/PNG/WebP images for a carousel.", variant: "destructive" });
        return;
      }
      const items = imagesOnly.map((f) => ({ file: f, preview: URL.createObjectURL(f) }));
      setCarouselItems(items);
      setFile(items[0].file);
      setFilePreview(items[0].preview);
      setMediaKind("carousel");
      setStep(2);
      return;
    }

    const selected = selectedFiles[0];
    try {
      const kind = validateMediaFile(selected);
      setFile(selected);
      setFilePreview(URL.createObjectURL(selected));
      setMediaKind(kind);
      setCarouselItems([]);
      setCoverUrl(null);
      setStep(2);
    } catch (error) {
      toast({ title: "Invalid file", description: error.message, variant: "destructive" });
    }
  };

  const handleAddCarouselSlides = (e) => {
    const added = Array.from(e.target.files ?? []).filter(isAllowedImageFile);
    if (!added.length) return;
    const base =
      carouselItems.length > 0
        ? carouselItems
        : file && mediaKind === "image"
          ? [{ file, preview: filePreview }]
          : [];
    const merged = [...base, ...added.map((f) => ({ file: f, preview: URL.createObjectURL(f) }))].slice(0, 8);
    setCarouselItems(merged);
    setFile(merged[0].file);
    setFilePreview(merged[0].preview);
    setMediaKind(merged.length > 1 ? "carousel" : "image");
    setStep(2);
  };

  const removeCarouselSlide = (idx) => {
    const next = carouselItems.filter((_, i) => i !== idx);
    if (!next.length) {
      setCarouselItems([]);
      setFile(null);
      setFilePreview(null);
      setStep(1);
      return;
    }
    setCarouselItems(next);
    setFile(next[0].file);
    setFilePreview(next[0].preview);
    setMediaKind(next.length > 1 ? "carousel" : "image");
  };

  const handleCaptureCoverFrame = () => {
    const v = videoPreviewRef.current;
    if (!v || !v.videoWidth) {
      toast({ title: "Video still loading", description: "Wait a moment or scrub the video first." });
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d").drawImage(v, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    setCoverUrl(dataUrl);
    toast({ title: "Cover frame captured!", description: `Captured at ${v.currentTime.toFixed(1)}s.` });
  };

  const handleAiGenerateMetadata = async () => {
    setIsGeneratingAi(true);
    try {
      let imageBase64 = coverUrl || null;
      if (!imageBase64 && filePreview && mediaKind !== "video") {
        imageBase64 = await resizeImageToBase64(filePreview);
      }
      const res = await fetch(getApiUrl("/api/ai/metadata"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hint: title || description || file?.name || "",
          category,
          mediaType: mediaKind === "video" ? "video" : "image",
          imageBase64,
        }),
      });
      if (!res.ok) throw new Error("AI unavailable");
      const json = await res.json();
      if (json.title) setTitle(json.title);
      if (json.description) setDescription(json.description);
      toast({ title: "AI copy generated!", description: "Title, caption, and hashtags filled in." });
    } catch {
      const clean = (file?.name || category).replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
      setTitle(`${clean.charAt(0).toUpperCase() + clean.slice(1)} ✨`);
      setDescription(
        `Sharing my latest ${category.toLowerCase()} drop! Tell me what you think below and save this for later. #${category.toLowerCase()} #ubirt #creator #reels`
      );
      toast({ title: "AI draft filled", description: "Title, caption, and hashtags generated." });
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleApplyCaptionsToDescription = () => {
    if (!captions.length) return;
    const joined = captions.map((c) => c.text).filter(Boolean).join(" ");
    setDescription((prev) => (prev.trim() ? `${prev.trim()}\n${joined}` : joined));
    toast({ title: "Captions applied", description: "Added generated captions to your description." });
  };

  const hasMedia = Boolean(file || carouselItems.length > 0);

  const onSaveDraft = async () => {
    if (!hasMedia) {
      toast({ title: "Media required", description: "Select a photo, video, or carousel first.", variant: "destructive" });
      return;
    }
    const payload = buildUploadPayload();
    try {
      const result = await saveUpload({ payload, file });
      toast({
        title: payload.scheduledAt ? "Scheduled draft saved" : "Draft saved",
        description: `Upload ${result.id} stored in Creator Studio.`,
      });
      localStorage.removeItem(UPLOAD_DRAFT_KEY);
      navigate("/creator-studio");
    } catch (error) {
      if (isLikelyNetworkError(error)) {
        try {
          await enqueueOfflineUpload({ payload, file });
          toast({ title: "Saved offline", description: "Your draft will upload automatically when online." });
          localStorage.removeItem(UPLOAD_DRAFT_KEY);
          navigate("/creator-studio");
          return;
        } catch {
          // fall through
        }
      }
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
    }
  };

  const onPublishNow = async () => {
    if (!hasMedia) {
      toast({ title: "Media required", description: "Select a photo, video, or carousel first.", variant: "destructive" });
      return;
    }
    const payload = buildUploadPayload();
    const isFutureSchedule = Boolean(payload.scheduledAt && new Date(payload.scheduledAt).getTime() > Date.now());
    try {
      const result = await saveUpload({ payload, file });
      await publishUpload({
        uploadId: result.id,
        subscribersOnly: payload.subscribersOnly,
        scheduledAt: payload.scheduledAt,
      });
      localStorage.removeItem(UPLOAD_DRAFT_KEY);
      toast({
        title: isFutureSchedule ? "Post scheduled!" : "Published!",
        description: isFutureSchedule
          ? `Scheduled for ${new Date(payload.scheduledAt).toLocaleString()}.`
          : payload.ppvPriceCoins > 0
            ? `Live as Pay-Per-View (${payload.ppvPriceCoins} coins).`
            : payload.subscribersOnly
              ? "Your subscribers-only post is now live."
              : "Your post is now live on UBIRT.",
      });
      navigate(isFutureSchedule ? "/creator-studio" : "/feed");
    } catch (error) {
      toast({ title: "Publish failed", description: error.message, variant: "destructive" });
    }
  };

  const nextStep = () => {
    if (step === 3 && !title.trim()) {
      toast({ title: "Title required", description: "Please enter a title.", variant: "destructive" });
      return;
    }
    setStep((s) => Math.min(s + 1, 4));
  };
  const prevStep = () => setStep((s) => Math.max(s - 1, 1));

  return (
    <div className="min-h-screen bg-[#101822] text-white flex flex-col relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-[#0a111a] via-[#101822] to-[#152336] z-0" />
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-[#0d5bba]/20 blur-[120px] rounded-full z-0 pointer-events-none" />

      <header className="relative z-10 px-4 py-4 flex items-center justify-between border-b border-white/5 bg-[#101822]/50 backdrop-blur-md">
        <button
          type="button"
          onClick={() => (step > 1 ? prevStep() : navigate(-1))}
          className="text-slate-400 p-2 hover:text-white rounded-full bg-white/5 transition-colors"
        >
          <span className="material-symbols-outlined">{step > 1 ? "arrow_back" : "close"}</span>
        </button>
        <div className="flex gap-1.5 w-32 justify-center mx-auto absolute left-1/2 -translate-x-1/2">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${step >= s ? "bg-[#3b82f6]" : "bg-white/20"}`} />
          ))}
        </div>
        <div className="w-10" />
      </header>

      <main className="flex-1 relative z-10 p-4 max-w-md mx-auto w-full flex flex-col">
        {remixSource && (
          <div className="mb-4 p-3 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src={remixSource.media_url} alt="Original" className="w-10 h-12 rounded-lg object-cover shrink-0 bg-slate-800" />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                  {remixType === "stitch" ? "Stitching" : remixType === "remix" ? "Remixing" : "Dueting"} @{remixSource.username}
                </span>
                <p className="text-xs text-slate-300 truncate">{remixSource.caption}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setRemixSource(null);
                setRemixType(null);
              }}
              className="text-slate-400 hover:text-white shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        <AnimatePresence mode="wait" custom={step}>
          {step === 1 && (
            <motion.div key="step1" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="flex-1 flex flex-col">
              <div className="mt-4">
                <h1 className="text-3xl font-bold tracking-tight">Create Post</h1>
                <p className="text-slate-400 mt-1.5 text-sm">
                  Upload a short video (MP4/MOV/WebM), a single photo, or select multiple photos for a carousel.
                </p>
              </div>

              <div className="flex-1 flex items-center justify-center mt-6">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full aspect-[4/5] rounded-3xl border-2 border-dashed border-white/20 bg-white/5 hover:bg-white/10 hover:border-[#3b82f6]/50 transition-all flex flex-col items-center justify-center gap-4 group p-6 text-center"
                >
                  <div className="w-16 h-16 rounded-full bg-[#3b82f6]/20 flex items-center justify-center text-[#3b82f6] group-hover:scale-110 transition-transform">
                    <span className="material-symbols-outlined text-[32px]">video_call</span>
                  </div>
                  <div>
                    <span className="text-white font-semibold block">Tap to pick Video, Photo, or Carousel</span>
                    <span className="text-xs text-slate-400 mt-1 block">MP4, MOV, WebM · JPG, PNG, WebP (up to 8 slides)</span>
                  </div>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ALLOWED_MEDIA_ACCEPT}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="mt-6 flex gap-3">
                <Link
                  to="/create"
                  state={remixSource ? { remixSource, remixType } : undefined}
                  className="flex-1 py-3 rounded-full bg-[#3b82f6] text-center text-sm font-semibold hover:bg-[#2563eb] flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">videocam</span>
                  Record in Camera
                </Link>
                <button
                  type="button"
                  onClick={() => carouselInputRef.current?.click()}
                  className="flex-1 py-3 rounded-full bg-white/10 text-center text-sm font-semibold hover:bg-white/20 flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">collections</span>
                  Carousel
                </button>
                <input
                  ref={carouselInputRef}
                  type="file"
                  multiple
                  accept={ALLOWED_IMAGE_ACCEPT}
                  onChange={handleAddCarouselSlides}
                  className="hidden"
                />
              </div>

              {!canUploadFiles && (
                <div className="mt-5 p-3.5 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-200/80 text-xs flex gap-2.5">
                  <span className="material-symbols-outlined text-yellow-500 text-[18px]">info</span>
                  <p>Demo mode active — uploads are stored locally in your browser.</p>
                </div>
              )}
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="step2" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="flex-1 flex flex-col gap-4">
              <div className="mt-2 flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold">Edit & Studio</h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {mediaKind === "video"
                      ? "Trim clip, capture a cover frame, add audio & speech captions."
                      : mediaKind === "carousel"
                        ? `${carouselItems.length} slides selected · apply filters & sound.`
                        : "Apply filters, add more slides for a carousel, or pick audio."}
                  </p>
                </div>
                {mediaKind !== "video" && (
                  <button
                    type="button"
                    onClick={() => carouselInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-semibold hover:bg-white/20"
                  >
                    + Add Slide
                  </button>
                )}
              </div>

              {/* Media Preview */}
              <div className="h-60 rounded-2xl bg-black overflow-hidden relative shadow-lg ring-1 ring-white/10 shrink-0">
                {mediaKind === "video" && filePreview ? (
                  <video
                    ref={videoPreviewRef}
                    src={filePreview}
                    controls
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration || 15;
                      setVideoDuration(d);
                      setTrimStart(0);
                      setTrimEnd(Number(d.toFixed(1)));
                    }}
                    className={`w-full h-full object-contain ${getFilterClass(filter)}`}
                  />
                ) : filePreview ? (
                  <img src={filePreview} alt="Preview" className={`w-full h-full object-cover ${getFilterClass(filter)}`} />
                ) : (
                  <div className="w-full h-full bg-slate-900 flex items-center justify-center text-slate-500">No media</div>
                )}

                <div className="absolute top-2.5 left-2.5 flex gap-1.5 pointer-events-none">
                  <span className="px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold uppercase text-white">
                    {mediaKind === "carousel" ? `Carousel (${carouselItems.length})` : mediaKind}
                  </span>
                  {remixType && (
                    <span className="px-2 py-0.5 rounded-full bg-violet-600/90 text-[10px] font-bold uppercase text-white">
                      {remixType}
                    </span>
                  )}
                </div>
              </div>

              {/* Video Trim + Cover Frame Controls */}
              {mediaKind === "video" && (
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">Trim & Cover Frame</span>
                    <button
                      type="button"
                      onClick={handleCaptureCoverFrame}
                      className="text-xs font-semibold text-[#3b82f6] hover:underline flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                      Set Current Frame as Cover
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-400 block">Start: {trimStart.toFixed(1)}s</span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, (videoDuration || 15) - 0.5)}
                        step={0.5}
                        value={trimStart}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setTrimStart(v);
                          if (trimEnd <= v) setTrimEnd(Math.min(videoDuration || 15, v + 1));
                          if (videoPreviewRef.current) videoPreviewRef.current.currentTime = v;
                        }}
                        className="w-full accent-[#3b82f6]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400 block">End: {(trimEnd || videoDuration || 15).toFixed(1)}s</span>
                      <input
                        type="range"
                        min={Math.min(videoDuration || 15, trimStart + 0.5)}
                        max={videoDuration || 15}
                        step={0.5}
                        value={trimEnd || videoDuration || 15}
                        onChange={(e) => setTrimEnd(Number(e.target.value))}
                        className="w-full accent-[#3b82f6]"
                      />
                    </label>
                  </div>
                  {coverUrl && (
                    <div className="flex items-center gap-2 pt-1">
                      <img src={coverUrl} alt="Cover frame" className="w-12 h-12 rounded-lg object-cover border border-white/20" />
                      <span className="text-xs text-emerald-400 font-medium">Custom cover frame selected</span>
                    </div>
                  )}
                </div>
              )}

              {/* Carousel Slide Strip */}
              {carouselItems.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar">
                  {carouselItems.map((item, idx) => (
                    <div key={idx} className="relative w-16 h-20 shrink-0 rounded-xl overflow-hidden border border-white/15">
                      <img
                        src={item.preview}
                        alt={`Slide ${idx + 1}`}
                        onClick={() => setFilePreview(item.preview)}
                        className="w-full h-full object-cover cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => removeCarouselSlide(idx)}
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-[12px]">close</span>
                      </button>
                      <span className="absolute bottom-0.5 left-1 text-[9px] font-bold bg-black/60 px-1 rounded">{idx + 1}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-5 flex-1 overflow-y-auto hide-scrollbar pb-4">
                <VideoFilters currentFilter={filter} onSelectFilter={setFilter} />
                <AudioLibrary selectedAudio={audio} onSelectAudio={setAudio} />
                <div>
                  <CaptionGenerator videoFile={file} onCaptionsGenerated={setCaptions} />
                  {captions.length > 0 && (
                    <div className="mt-3 p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">Captions ({captions.length})</span>
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={handleApplyCaptionsToDescription} className="text-xs font-semibold text-[#3b82f6] hover:underline">
                            Use in caption
                          </button>
                          <button type="button" onClick={() => setCaptions([])} className="text-xs text-slate-400 hover:text-red-400">
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5 max-h-24 overflow-y-auto hide-scrollbar">
                        {captions.map((cap, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                            <span className="font-mono text-[10px] text-purple-400 shrink-0 mt-0.5">{cap.time}</span>
                            <span>{cap.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-auto pt-3 bg-[#101822]">
                <PrimaryButton className="w-full py-4 rounded-full text-base font-semibold" onClick={nextStep}>
                  Next
                </PrimaryButton>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div key="step3" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="flex-1 flex flex-col gap-5">
              <div className="mt-4 flex items-center justify-between gap-2">
                <h1 className="text-2xl font-bold">Details</h1>
                <button
                  type="button"
                  onClick={handleAiGenerateMetadata}
                  disabled={isGeneratingAi}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-xs font-bold text-white flex items-center gap-1.5 shadow-md hover:opacity-90 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                  {isGeneratingAi ? "Generating..." : "AI Title & Hashtags"}
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider pl-1 mb-1 block">Title</label>
                  <InputField
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="E.g., 3 lighting tricks for studio reels..."
                    className="py-3 px-4 rounded-2xl bg-white/5 border-white/10"
                    autoFocus
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1 pl-1">
                    <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Description & Hashtags</label>
                    {captions.length > 0 && (
                      <button type="button" onClick={handleApplyCaptionsToDescription} className="text-xs font-semibold text-purple-400 hover:underline">
                        Insert captions
                      </button>
                    )}
                  </div>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Write a caption with #hashtags..."
                    className={cn(selectClass, "min-h-[140px] resize-none")}
                  />
                </div>
              </div>

              <div className="mt-auto pt-6">
                <PrimaryButton className="w-full py-4 rounded-full text-base font-semibold" onClick={nextStep}>
                  Next
                </PrimaryButton>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div key="step4" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="flex-1 flex flex-col gap-5 pb-6">
              <div className="mt-2">
                <h1 className="text-2xl font-bold">Publish Settings</h1>
              </div>

              <div className="h-44 rounded-2xl bg-black overflow-hidden relative shadow-lg ring-1 ring-white/10 shrink-0">
                {coverUrl || (mediaKind !== "video" && filePreview) ? (
                  <img src={coverUrl || filePreview} alt="Preview" className={`w-full h-full object-cover opacity-80 ${getFilterClass(filter)}`} />
                ) : filePreview ? (
                  <video src={filePreview} muted className={`w-full h-full object-cover opacity-80 ${getFilterClass(filter)}`} />
                ) : null}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                <div className="absolute top-2.5 right-2.5 flex gap-1.5">
                  {subscribersOnly && (
                    <span className="px-2.5 py-1 rounded-full bg-violet-600/90 text-white text-[10px] font-bold uppercase">
                      Subscribers Only
                    </span>
                  )}
                  {Number(ppvPriceCoins) > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/90 text-black text-[10px] font-bold uppercase">
                      PPV · {ppvPriceCoins} coins
                    </span>
                  )}
                </div>
                <div className="absolute bottom-3 left-3 right-3">
                  <h3 className="font-bold text-white text-sm truncate">{title || "Untitled Draft"}</h3>
                  <p className="text-xs text-slate-300 truncate">{description || "No description provided."}</p>
                  {audio !== "original" && selectedSound ? (
                    <p className="text-[11px] text-violet-300 mt-0.5 flex items-center gap-1 truncate">
                      <span className="material-symbols-outlined text-[13px]">music_note</span>
                      {selectedSound.name}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-4">
                {/* Subscribers-Only Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={subscribersOnly}
                  onClick={() => setSubscribersOnly((v) => !v)}
                  className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors text-left ${
                    subscribersOnly ? "bg-violet-500/15 border-violet-500/40" : "bg-white/5 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-violet-400">lock</span>
                    <div>
                      <p className="text-sm font-semibold text-white">Subscribers only</p>
                      <p className="text-xs text-slate-400">Require a 30-day creator subscription.</p>
                    </div>
                  </div>
                  <div className={`w-11 h-6 rounded-full relative transition-colors ${subscribersOnly ? "bg-violet-500" : "bg-slate-700"}`}>
                    <span className="w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all" style={{ left: subscribersOnly ? "calc(100% - 1.35rem)" : "0.15rem" }} />
                  </div>
                </button>

                {/* Pay-Per-View One-Time Unlock Price */}
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">monetization_on</span>
                    Pay-Per-View unlock price (coins, optional)
                  </label>
                  <InputField
                    type="number"
                    min={0}
                    value={ppvPriceCoins}
                    onChange={(e) => setPpvPriceCoins(e.target.value)}
                    placeholder="0 (free) or e.g. 50 coins"
                    className="py-2.5 px-4 rounded-xl bg-black/30 border-white/10"
                  />
                  <p className="text-[11px] text-slate-400">Fans pay once in platform coins to unlock this post without subscribing.</p>
                </div>

                {/* Scheduled Publishing */}
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <label className="text-xs font-semibold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]">schedule_send</span>
                    Schedule publishing (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none"
                  />
                  {scheduledAt && (
                    <button type="button" onClick={() => setScheduledAt("")} className="text-[11px] text-slate-400 hover:text-white">
                      Clear schedule (publish immediately)
                    </button>
                  )}
                </div>

                {/* Co-Author Collaboration Invite */}
                <div>
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider pl-1 mb-1 block">
                    Invite co-author (sends accept/decline invite)
                  </label>
                  <InputField
                    value={coAuthorUsername}
                    onChange={(e) => setCoAuthorUsername(e.target.value)}
                    placeholder="@username (optional)"
                    className="py-3 px-4 rounded-2xl bg-white/5 border-white/10"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider pl-1 mb-1 block">Location tag</label>
                  <InputField
                    value={locationTag}
                    onChange={(e) => setLocationTag(e.target.value)}
                    placeholder="e.g. Lagos, Nigeria"
                    className="py-3 px-4 rounded-2xl bg-white/5 border-white/10"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider pl-1 mb-1 block">Poll options (optional, 2–4)</label>
                  <div className="space-y-2">
                    {pollOptions.map((opt, i) => (
                      <InputField
                        key={i}
                        value={opt}
                        onChange={(e) => {
                          const next = [...pollOptions];
                          next[i] = e.target.value;
                          setPollOptions(next);
                        }}
                        placeholder={`Option ${i + 1}`}
                        className="py-2 px-4 rounded-xl bg-white/5 border-white/10"
                      />
                    ))}
                    {pollOptions.length < 4 && (
                      <button type="button" onClick={() => setPollOptions([...pollOptions, ""])} className="text-xs text-[#3b82f6] font-semibold pl-1">
                        + Add option
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider pl-1 mb-1 block">Category</label>
                    <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
                      <option value="Product">Product</option>
                      <option value="Tutorial">Tutorial</option>
                      <option value="Community">Community</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider pl-1 mb-1 block">Visibility</label>
                    <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className={selectClass}>
                      <option value="public">Public</option>
                      <option value="team">Team Only</option>
                      <option value="private">Private</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="mt-auto pt-4 flex gap-3">
                <PrimaryButton variant="secondary" className="flex-1 py-4 rounded-full" onClick={onSaveDraft} disabled={isSavingUpload || isPublishingUpload}>
                  Save Draft
                </PrimaryButton>
                <PrimaryButton className="flex-1 py-4 rounded-full" onClick={onPublishNow} disabled={isSavingUpload || isPublishingUpload}>
                  {scheduledAt && new Date(scheduledAt).getTime() > Date.now() ? "Schedule Post" : "Publish Now"}
                </PrimaryButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
