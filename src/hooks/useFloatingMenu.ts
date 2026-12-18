import { useEffect, useLayoutEffect, useState, type CSSProperties, type RefObject } from "react";

interface UseFloatingMenuOptions {
  open: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  containerRef?: RefObject<HTMLElement | null>;
  estimatedHeight?: number;
  matchTriggerWidth?: boolean;
  maxWidthClamp?: number;
  closeOnTab?: boolean;
  onEscape?: () => void;
  repositionKey?: unknown;
}

export function useFloatingMenu({
  open,
  onClose,
  triggerRef,
  menuRef,
  containerRef,
  estimatedHeight = 240,
  matchTriggerWidth = false,
  maxWidthClamp = 320,
  closeOnTab = false,
  onEscape,
  repositionKey,
}: UseFloatingMenuOptions): CSSProperties {
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    if (!open) return;

    function updatePosition() {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const viewportMargin = 8;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

      if (matchTriggerWidth) {
        setMenuStyle({
          ...(openUpward
            ? { bottom: window.innerHeight - rect.top + 4 }
            : { top: rect.bottom + 4 }),
          left: Math.max(
            viewportMargin,
            Math.min(rect.left, window.innerWidth - rect.width - viewportMargin),
          ),
          width: rect.width,
        });
        return;
      }

      const maxViewportWidth = Math.max(0, window.innerWidth - viewportMargin * 2);
      const maxWidth = Math.min(
        Math.max(rect.width, maxWidthClamp),
        maxViewportWidth || Math.max(rect.width, maxWidthClamp),
      );
      const menuWidth = menuRef.current?.offsetWidth || rect.width;
      const effectiveWidth = Math.min(Math.max(rect.width, menuWidth), maxWidth);
      const maxLeft = Math.max(viewportMargin, window.innerWidth - effectiveWidth - viewportMargin);

      setMenuStyle({
        ...(openUpward ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
        left: Math.max(viewportMargin, Math.min(rect.left, maxLeft)),
        minWidth: rect.width,
        maxWidth,
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, estimatedHeight, matchTriggerWidth, maxWidthClamp, repositionKey, triggerRef, menuRef]);

  useEffect(() => {
    if (!open) return;

    function handleOutside(e: Event) {
      const target = e.target as Node;
      const inContainer = containerRef?.current?.contains(target) ?? false;
      const inTrigger = triggerRef.current?.contains(target) ?? false;
      const inMenu = menuRef.current?.contains(target) ?? false;
      if (!inContainer && !inTrigger && !inMenu) {
        onClose();
      }
    }

    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (onEscape) {
          e.preventDefault();
          onEscape();
        } else {
          onClose();
        }
      } else if (closeOnTab && e.key === "Tab") {
        onClose();
      }
    }

    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("mousedown", handleOutside, true);
    document.addEventListener("touchstart", handleOutside, { capture: true, passive: true });
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("mousedown", handleOutside, true);
      document.removeEventListener("touchstart", handleOutside, true);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose, onEscape, closeOnTab, containerRef, triggerRef, menuRef]);

  return menuStyle;
}
