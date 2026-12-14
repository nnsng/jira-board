import { useEffect, useRef, useState } from "react";
import {
  Download,
  Loader2,
  Paperclip,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { saveAttachment } from "../lib/tauri";
import type { JiraAttachment } from "../types/jira";

interface ImagePreviewModalProps {
  attachment: JiraAttachment;
  dataUrl: string | null;
  onClose: () => void;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

export function ImagePreviewModal({
  attachment,
  dataUrl,
  onClose,
}: ImagePreviewModalProps) {
  const [zoom, setZoom] = useState<number | null>(null); // null = Fit to viewport
  const [fitScale, setFitScale] = useState(1);
  const [naturalSize, setNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setZoom(null);
    setFitScale(1);
    setNaturalSize(null);
  }, [attachment.id]);

  function measureFitScale() {
    if (imgRef.current && naturalSize && naturalSize.width > 0) {
      const ratio = imgRef.current.clientWidth / naturalSize.width;
      if (ratio > 0) setFitScale(ratio);
    }
  }

  useEffect(() => {
    if (zoom !== null || !naturalSize) return;
    const raf = requestAnimationFrame(measureFitScale);
    window.addEventListener("resize", measureFitScale);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measureFitScale);
    };
  }, [zoom, naturalSize]);

  function getCurrentScale(): number {
    if (zoom !== null) return zoom;
    if (imgRef.current && naturalSize && naturalSize.width > 0) {
      const ratio = imgRef.current.clientWidth / naturalSize.width;
      if (ratio > 0) return ratio;
    }
    return fitScale;
  }

  function stepZoom(delta: number) {
    const base = getCurrentScale();
    const snapped = Math.round((base + delta) / ZOOM_STEP) * ZOOM_STEP;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(snapped.toFixed(2))));
    setZoom(next);
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        stepZoom(ZOOM_STEP);
      } else if (e.key === "-") {
        e.preventDefault();
        stepZoom(-ZOOM_STEP);
      } else if (e.key === "0") {
        e.preventDefault();
        setZoom(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleDownload() {
    if (!dataUrl || saving) return;
    setSaving(true);
    try {
      await saveAttachment(attachment.content, attachment.filename);
    } finally {
      setSaving(false);
    }
  }

  const isZoomed = zoom !== null;
  const zoomLabel = `${Math.round((zoom ?? fitScale) * 100)}%`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={attachment.filename}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 dark:bg-black/70 p-4 select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-[92vw] max-w-[92vw] h-[88vh] flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl dark:shadow-black/60">
        <header className="shrink-0 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Paperclip className="h-4 w-4 text-slate-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {attachment.filename}
            </h2>
          </div>

          <div className="flex items-center shrink-0">
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => stepZoom(-ZOOM_STEP)}
                disabled={!dataUrl || (zoom !== null && zoom <= MIN_ZOOM)}
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <span
                className="min-w-[42px] text-center text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200"
                aria-label="Current zoom"
              >
                {zoomLabel}
              </span>

              <button
                type="button"
                onClick={() => stepZoom(ZOOM_STEP)}
                disabled={!dataUrl || (zoom !== null && zoom >= MAX_ZOOM)}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setZoom(null)}
              disabled={!dataUrl || zoom === null}
              aria-label="Fit to screen"
              title="Fit to screen (0)"
              className="ml-2 rounded-md px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Fit
            </button>

            {dataUrl && (
              <>
                <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  disabled={saving}
                  aria-label="Download image"
                  title="Download"
                  className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </button>
              </>
            )}

            <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close attachment preview"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div
          ref={viewportRef}
          onMouseDown={(e) => {
            if (!isZoomed || !viewportRef.current) return;
            setDragging(true);
            dragStartRef.current = {
              x: e.clientX,
              y: e.clientY,
              scrollLeft: viewportRef.current.scrollLeft,
              scrollTop: viewportRef.current.scrollTop,
            };
          }}
          onMouseMove={(e) => {
            if (!dragging || !dragStartRef.current || !viewportRef.current)
              return;
            const dx = e.clientX - dragStartRef.current.x;
            const dy = e.clientY - dragStartRef.current.y;
            viewportRef.current.scrollLeft =
              dragStartRef.current.scrollLeft - dx;
            viewportRef.current.scrollTop =
              dragStartRef.current.scrollTop - dy;
          }}
          onMouseUp={() => {
            setDragging(false);
            dragStartRef.current = null;
          }}
          onMouseLeave={() => {
            setDragging(false);
            dragStartRef.current = null;
          }}
          className={`flex-1 overflow-auto flex bg-slate-100 dark:bg-slate-950 p-4 ${
            isZoomed
              ? dragging
                ? "cursor-grabbing"
                : "cursor-grab"
              : "items-center justify-center"
          }`}
        >
          {dataUrl ? (
            <img
              ref={imgRef}
              src={dataUrl}
              alt={attachment.filename}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth && img.naturalHeight) {
                  setNaturalSize({
                    width: img.naturalWidth,
                    height: img.naturalHeight,
                  });
                  if (img.clientWidth > 0) {
                    setFitScale(img.clientWidth / img.naturalWidth);
                  }
                }
              }}
              onClick={() => {
                if (!isZoomed) setZoom(1.5);
              }}
              style={
                zoom !== null && naturalSize
                  ? {
                      width: `${Math.round(naturalSize.width * zoom)}px`,
                      height: `${Math.round(naturalSize.height * zoom)}px`,
                      maxWidth: "none",
                      maxHeight: "none",
                    }
                  : zoom !== null
                    ? {
                        transform: `scale(${zoom})`,
                        transformOrigin: "center",
                      }
                    : undefined
              }
              className={
                isZoomed
                  ? "m-auto shrink-0 select-none"
                  : "max-w-full max-h-full w-auto h-auto object-contain cursor-zoom-in select-none"
              }
            />
          ) : (
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          )}
        </div>
      </div>
    </div>
  );
}
