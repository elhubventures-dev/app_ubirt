import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { CameraSource } from "@capacitor/camera";
import { captureNativePhoto, isNativeCameraAvailable } from "@/lib/nativeCamera";
import { ALLOWED_MEDIA_ACCEPT, validateMediaFile } from "@/lib/uploadPolicy";

export default function Camera() {
  const isNative = isNativeCameraAvailable();
  const navigate = useNavigate();
  const location = useLocation();
  const remixState = location.state?.remixSource ? { remixSource: location.state.remixSource, remixType: location.state.remixType } : null;

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const [mode, setMode] = useState("video"); // "video" | "photo"
  const [facingMode, setFacingMode] = useState("user");
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [error, setError] = useState("");

  const stopCameraStream = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

  const goToUpload = useCallback(
    (file, preview, mediaType) => {
      stopCameraStream();
      navigate("/upload", {
        state: {
          recordedFile: file,
          recordedPreview: preview,
          recordedType: mediaType,
          ...(remixState || {}),
        },
      });
    },
    [navigate, stopCameraStream, remixState]
  );

  const startLiveCamera = async (nextFacing = facingMode) => {
    setError("");
    stopCameraStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Live camera preview isn't supported in this browser. Choose a file below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: mode === "video",
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setError(err?.message || "Camera permission denied. Choose a video or photo from your device.");
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `ubirt-photo-${Date.now()}.jpg`, { type: "image/jpeg" });
        goToUpload(file, URL.createObjectURL(file), "image");
      },
      "image/jpeg",
      0.92
    );
  };

  const handleToggleVideoRecord = () => {
    if (isRecording) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      if (timerRef.current) clearInterval(timerRef.current);
      setIsRecording(false);
      return;
    }

    if (!streamRef.current || typeof MediaRecorder === "undefined") {
      setError("Video recording is unavailable here. Use the upload button to pick an MP4/MOV/WebM clip.");
      return;
    }

    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "video/mp4";

    try {
      const recorder = new MediaRecorder(streamRef.current, { mimeType });
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType.split(";")[0] });
        if (blob.size < 500) {
          setError("Recording was too short. Try recording for at least 1 second.");
          return;
        }
        const ext = mimeType.includes("mp4") ? "mp4" : "webm";
        const file = new File([blob], `ubirt-video-${Date.now()}.${ext}`, { type: blob.type });
        goToUpload(file, URL.createObjectURL(file), "video");
      };
      recorder.start(250);
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 59) {
            recorder.stop();
            clearInterval(timerRef.current);
            setIsRecording(false);
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      setError(err?.message || "Could not start video recorder.");
    }
  };

  const handleNativeCapture = async (source = CameraSource.Camera) => {
    try {
      setError("");
      const media = await captureNativePhoto(source);
      goToUpload(media.file, media.preview, "image");
    } catch (err) {
      setError(err.message || "Could not capture photo.");
    }
  };

  const handleWebFile = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    try {
      const mediaType = validateMediaFile(selected);
      setError("");
      goToUpload(selected, URL.createObjectURL(selected), mediaType);
    } catch (err) {
      setError(err.message);
    }
  };

  const flipCamera = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (cameraActive) startLiveCamera(next);
  };

  return (
    <div className="flex flex-col h-[100dvh] bg-black text-white overflow-hidden relative">
      {/* Live Camera Preview or Fallback */}
      {cameraActive ? (
        <div className="absolute inset-0 bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${facingMode === "user" ? "-scale-x-100" : ""}`}
          />
          {remixState?.remixType === "duet" && remixState.remixSource?.media_url && (
            <div className="absolute top-20 right-4 w-28 h-44 rounded-2xl overflow-hidden border-2 border-[#3b82f6] shadow-xl bg-black">
              <img src={remixState.remixSource.media_url} alt="Duet source" className="w-full h-full object-cover" />
              <span className="absolute bottom-1 left-1 right-1 text-[9px] font-bold bg-black/70 text-center rounded py-0.5 truncate">
                Duet @{remixState.remixSource.username}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-[#111827] via-black to-black flex flex-col items-center justify-center px-6 text-center gap-6">
          <div className="w-20 h-20 rounded-3xl bg-[#3b82f6]/15 border border-[#3b82f6]/30 flex items-center justify-center">
            <span className="material-symbols-outlined text-[44px] text-[#3b82f6]">
              {mode === "video" ? "videocam" : "photo_camera"}
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-bold">
              {remixState ? `${remixState.remixType.toUpperCase()} Studio` : mode === "video" ? "Record Short Video" : "Take a Photo"}
            </h1>
            <p className="text-sm text-slate-400 mt-2 max-w-xs">
              Record up to 60s video or snap photos directly, or pick MP4, MOV, WebM, JPG, PNG, or WebP from your device.
            </p>
          </div>

          {error && (
            <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2 max-w-xs">{error}</p>
          )}

          <div className="w-full max-w-xs flex flex-col gap-3">
            <button
              type="button"
              onClick={() => startLiveCamera()}
              className="w-full py-3.5 rounded-xl bg-[#3b82f6] text-white font-semibold hover:bg-[#2563eb] flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[20px]">
                {mode === "video" ? "videocam" : "photo_camera"}
              </span>
              Open Live Camera
            </button>
            {isNative && (
              <button
                type="button"
                onClick={() => handleNativeCapture(CameraSource.Camera)}
                className="w-full py-3 rounded-xl bg-white/10 text-white font-semibold hover:bg-white/20"
              >
                Native Camera
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 rounded-xl bg-white/10 text-white font-semibold hover:bg-white/20"
            >
              Choose Photo or Video
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_MEDIA_ACCEPT}
              className="hidden"
              onChange={handleWebFile}
            />
            <Link to="/upload" state={remixState || undefined} className="text-sm text-slate-400 hover:text-white mt-1">
              Open Upload Studio (Trim & Carousels)
            </Link>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="absolute top-0 left-0 right-0 px-4 py-5 flex items-center justify-between z-20">
        <Link to="/" onClick={stopCameraStream} className="text-white bg-black/40 backdrop-blur-md hover:bg-black/60 rounded-full p-2 transition-colors">
          <span className="material-symbols-outlined text-[24px]">close</span>
        </Link>

        {isRecording && (
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/90 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            00:{String(recordSeconds).padStart(2, "0")} / 01:00
          </div>
        )}

        {cameraActive ? (
          <button
            type="button"
            onClick={flipCamera}
            className="text-white bg-black/40 backdrop-blur-md hover:bg-black/60 rounded-full p-2 transition-colors"
            title="Flip Camera"
          >
            <span className="material-symbols-outlined text-[24px]">flip_camera_ios</span>
          </button>
        ) : (
          <div className="w-10" />
        )}
      </header>

      {/* Bottom Mode Switcher & Shutter */}
      <div className="absolute bottom-0 left-0 right-0 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 px-6 bg-gradient-to-t from-black/90 via-black/40 to-transparent z-20 flex flex-col items-center gap-4">
        {cameraActive && (
          <div className="flex items-center justify-center gap-8 w-full">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white"
              title="Pick from device"
            >
              <span className="material-symbols-outlined text-[22px]">photo_library</span>
            </button>

            <button
              type="button"
              onClick={mode === "video" ? handleToggleVideoRecord : handleCapturePhoto}
              className={`w-20 h-20 rounded-full border-4 border-white flex items-center justify-center transition-transform active:scale-95 ${
                isRecording ? "bg-red-600/20" : "bg-white/10"
              }`}
              aria-label={mode === "video" ? (isRecording ? "Stop recording" : "Start recording") : "Take photo"}
            >
              <span
                className={`transition-all ${
                  mode === "video"
                    ? isRecording
                      ? "w-7 h-7 rounded-md bg-red-500"
                      : "w-14 h-14 rounded-full bg-red-500"
                    : "w-14 h-14 rounded-full bg-white"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={stopCameraStream}
              className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white"
              title="Close live camera"
            >
              <span className="material-symbols-outlined text-[22px]">videocam_off</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md p-1 rounded-full">
          {["video", "photo"].map((m) => (
            <button
              key={m}
              type="button"
              disabled={isRecording}
              onClick={() => setMode(m)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                mode === m ? "bg-white text-black" : "text-slate-300 hover:text-white"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
