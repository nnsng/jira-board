const INSET = 4;
const EDGE_GAP = 3;
const MIN_THUMB_SIZE = 28;
const HIDE_DELAY_MS = 900;

function isScrollableElement(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    return false;
  }
  const style = window.getComputedStyle(el);
  const canScrollY =
    (style.overflowY === "auto" || style.overflowY === "scroll") &&
    el.scrollHeight > el.clientHeight + 1;
  const canScrollX =
    (style.overflowX === "auto" || style.overflowX === "scroll") &&
    el.scrollWidth > el.clientWidth + 1;
  return canScrollY || canScrollX;
}

function findScrollableTarget(target: EventTarget | null): HTMLElement | null {
  let cur: Element | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (isScrollableElement(cur)) return cur;
    cur = cur.parentElement;
  }
  return null;
}

export function initOverlayScrollbars(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  const layer = document.createElement("div");
  layer.id = "os-overlay-layer";
  layer.setAttribute("aria-hidden", "true");

  const vThumb = document.createElement("div");
  vThumb.className = "os-floating-thumb os-floating-thumb-y";

  const hThumb = document.createElement("div");
  hThumb.className = "os-floating-thumb os-floating-thumb-x";

  layer.appendChild(vThumb);
  layer.appendChild(hThumb);
  document.body.appendChild(layer);

  let activeEl: HTMLElement | null = null;
  let hideTimer: number | undefined;
  let rafId: number | undefined;
  let dragging: "y" | "x" | null = null;
  let dragStartPos = 0;
  let dragStartScroll = 0;

  function hideThumbs() {
    vThumb.dataset.visible = "false";
    hThumb.dataset.visible = "false";
  }

  function scheduleHide() {
    if (hideTimer !== undefined) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!dragging && !vThumb.matches(":hover") && !hThumb.matches(":hover")) {
        hideThumbs();
      }
    }, HIDE_DELAY_MS);
  }

  function updateGeometry() {
    if (!activeEl || !activeEl.isConnected) {
      activeEl = null;
      hideThumbs();
      return;
    }

    const rect = activeEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      hideThumbs();
      return;
    }

    const { scrollHeight, clientHeight, scrollTop, scrollWidth, clientWidth, scrollLeft } =
      activeEl;

    if (scrollHeight > clientHeight + 1) {
      const trackHeight = Math.max(0, clientHeight - INSET * 2);
      const thumbHeight = Math.min(
        trackHeight,
        Math.max(MIN_THUMB_SIZE, (clientHeight / scrollHeight) * trackHeight),
      );
      const maxScrollTop = scrollHeight - clientHeight;
      const maxOffset = Math.max(0, trackHeight - thumbHeight);
      const topOffset =
        maxScrollTop > 0 ? (scrollTop / maxScrollTop) * maxOffset : 0;

      vThumb.style.height = `${thumbHeight}px`;
      vThumb.style.top = `${rect.top + INSET + topOffset}px`;
      vThumb.style.right = `${Math.max(0, window.innerWidth - rect.right + EDGE_GAP)}px`;
      vThumb.dataset.visible = "true";
    } else {
      vThumb.dataset.visible = "false";
    }

    if (scrollWidth > clientWidth + 1) {
      const trackWidth = Math.max(0, clientWidth - INSET * 2);
      const thumbWidth = Math.min(
        trackWidth,
        Math.max(MIN_THUMB_SIZE, (clientWidth / scrollWidth) * trackWidth),
      );
      const maxScrollLeft = scrollWidth - clientWidth;
      const maxOffset = Math.max(0, trackWidth - thumbWidth);
      const leftOffset =
        maxScrollLeft > 0 ? (scrollLeft / maxScrollLeft) * maxOffset : 0;

      hThumb.style.width = `${thumbWidth}px`;
      hThumb.style.left = `${rect.left + INSET + leftOffset}px`;
      hThumb.style.bottom = `${Math.max(0, window.innerHeight - rect.bottom + EDGE_GAP)}px`;
      hThumb.dataset.visible = "true";
    } else {
      hThumb.dataset.visible = "false";
    }
  }

  function requestUpdate() {
    if (rafId !== undefined) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = undefined;
      updateGeometry();
    });
  }

  function activate(el: HTMLElement) {
    activeEl = el;
    requestUpdate();
    scheduleHide();
  }

  function onPointerMove(e: PointerEvent) {
    if (dragging && activeEl) {
      if (dragging === "y") {
        const trackHeight = Math.max(1, activeEl.clientHeight - INSET * 2);
        const thumbHeight = vThumb.getBoundingClientRect().height;
        const maxOffset = Math.max(1, trackHeight - thumbHeight);
        const maxScroll = activeEl.scrollHeight - activeEl.clientHeight;
        activeEl.scrollTop =
          dragStartScroll + ((e.clientY - dragStartPos) / maxOffset) * maxScroll;
      } else {
        const trackWidth = Math.max(1, activeEl.clientWidth - INSET * 2);
        const thumbWidth = hThumb.getBoundingClientRect().width;
        const maxOffset = Math.max(1, trackWidth - thumbWidth);
        const maxScroll = activeEl.scrollWidth - activeEl.clientWidth;
        activeEl.scrollLeft =
          dragStartScroll + ((e.clientX - dragStartPos) / maxOffset) * maxScroll;
      }
      requestUpdate();
      return;
    }

    if (e.target === vThumb || e.target === hThumb) {
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
      return;
    }

    const found = findScrollableTarget(e.target);
    if (found) {
      activate(found);
    } else if (activeEl) {
      scheduleHide();
    }
  }

  function onScroll(e: Event) {
    const target = e.target;
    if (target instanceof HTMLElement && isScrollableElement(target)) {
      activate(target);
    } else if (activeEl) {
      requestUpdate();
      scheduleHide();
    }
  }

  function startDrag(axis: "y" | "x", e: PointerEvent, thumb: HTMLElement) {
    if (!activeEl) return;
    e.preventDefault();
    dragging = axis;
    dragStartPos = axis === "y" ? e.clientY : e.clientX;
    dragStartScroll = axis === "y" ? activeEl.scrollTop : activeEl.scrollLeft;
    thumb.dataset.dragging = "true";
    thumb.setPointerCapture(e.pointerId);
    if (hideTimer !== undefined) window.clearTimeout(hideTimer);
  }

  function endDrag() {
    if (!dragging) return;
    dragging = null;
    delete vThumb.dataset.dragging;
    delete hThumb.dataset.dragging;
    scheduleHide();
  }

  const onVPointerDown = (e: PointerEvent) => startDrag("y", e, vThumb);
  const onHPointerDown = (e: PointerEvent) => startDrag("x", e, hThumb);
  const onResize = () => {
    if (activeEl) requestUpdate();
  };

  document.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  vThumb.addEventListener("pointerdown", onVPointerDown);
  hThumb.addEventListener("pointerdown", onHPointerDown);
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  return () => {
    if (hideTimer !== undefined) window.clearTimeout(hideTimer);
    if (rafId !== undefined) window.cancelAnimationFrame(rafId);
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
    vThumb.removeEventListener("pointerdown", onVPointerDown);
    hThumb.removeEventListener("pointerdown", onHPointerDown);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
    layer.remove();
  };
}
