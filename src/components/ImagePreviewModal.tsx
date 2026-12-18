import {
  IconDownload,
  IconLoader2,
  IconPaperclip,
  IconRotateClockwise2,
  IconX,
  IconZoomIn,
  IconZoomOut,
} from "@tabler/icons-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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

export function ImagePreviewModal({ attachment, dataUrl, onClose }: ImagePreviewModalProps) {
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

  const [prevAttachmentId, setPrevAttachmentId] = useState(attachment.id);
  if (attachment.id !== prevAttachmentId) {
    setPrevAttachmentId(attachment.id);
    setZoom(null);
    setFitScale(1);
    setNaturalSize(null);
  }

  const measureFitScale = useCallback(() => {
    if (imgRef.current && naturalSize && naturalSize.width > 0) {
      const ratio = imgRef.current.clientWidth / naturalSize.width;
      if (ratio > 0) setFitScale(ratio);
    }
  }, [naturalSize]);

  useEffect(() => {
    if (zoom !== null || !naturalSize) return;
    const raf = requestAnimationFrame(measureFitScale);
    window.addEventListener("resize", measureFitScale);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measureFitScale);
    };
  }, [zoom, naturalSize, measureFitScale]);

  const getCurrentScale = useCallback((): number => {
    if (zoom !== null) return zoom;
    if (imgRef.current && naturalSize && naturalSize.width > 0) {
      const ratio = imgRef.current.clientWidth / naturalSize.width;
      if (ratio > 0) return ratio;
    }
    return fitScale;
  }, [zoom, naturalSize, fitScale]);

  const stepZoom = useCallback(
    (delta: number) => {
      const base = getCurrentScale();
      const snapped = Math.round((base + delta) / ZOOM_STEP) * ZOOM_STEP;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(snapped.toFixed(2))));
      setZoom(next);
    },
    [getCurrentScale],
  );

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
  }, [onClose, stepZoom]);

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

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={attachment.filename}
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/65 p-4 select-none dark:bg-black/70"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[88vh] w-[92vw] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2">
            <IconPaperclip size={16} stroke={1.65} className="h-4 w-4 shrink-0 text-slate-400" />
            <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {attachment.filename}
            </h2>
          </div>

          <div className="flex shrink-0 items-center">
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => stepZoom(-ZOOM_STEP)}
                disabled={!dataUrl || (zoom !== null && zoom <= MIN_ZOOM)}
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="cursor-pointer rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <IconZoomOut size={16} stroke={1.65} className="h-4 w-4" />
              </button>

              <span
                className="min-w-[42px] text-center text-xs font-medium text-slate-700 tabular-nums dark:text-slate-200"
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
                className="cursor-pointer rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <IconZoomIn size={16} stroke={1.65} className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setZoom(null)}
              disabled={!dataUrl || zoom === null}
              aria-label="Fit to screen"
              title="Fit to screen (0)"
              className="ml-2 inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <IconRotateClockwise2 size={14} stroke={1.65} className="h-3.5 w-3.5" />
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
                  className="cursor-pointer rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {saving ? (
                    <IconLoader2 size={16} stroke={1.65} className="h-4 w-4 animate-spin" />
                  ) : (
                    <IconDownload size={16} stroke={1.65} className="h-4 w-4" />
                  )}
                </button>
              </>
            )}

            <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close attachment preview"
              className="cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <IconX size={16} stroke={1.65} className="h-4 w-4" />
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
            if (!dragging || !dragStartRef.current || !viewportRef.current) return;
            const dx = e.clientX - dragStartRef.current.x;
            const dy = e.clientY - dragStartRef.current.y;
            viewportRef.current.scrollLeft = dragStartRef.current.scrollLeft - dx;
            viewportRef.current.scrollTop = dragStartRef.current.scrollTop - dy;
          }}
          onMouseUp={() => {
            setDragging(false);
            dragStartRef.current = null;
          }}
          onMouseLeave={() => {
            setDragging(false);
            dragStartRef.current = null;
          }}
          className={`flex flex-1 overflow-auto bg-slate-100 p-4 dark:bg-slate-950 ${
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
                  : "h-auto max-h-full w-auto max-w-full cursor-zoom-in object-contain select-none"
              }
            />
          ) : (
            <IconLoader2 size={24} stroke={1.65} className="h-6 w-6 animate-spin text-slate-400" />
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
