import { isPortraitViewport, mapClientToLogicalPoint } from '../ui/uiScale';

export interface InputCallbacks {
  readonly onRotateStep: (delta: -1 | 1) => void;
  readonly onTogglePitch?: () => void;
  readonly onRecenter?: () => void;
  readonly onCycleNextReady?: () => boolean;
  readonly onUndo?: () => void;
  readonly onToggleDangerZone?: () => void;
  readonly onToggleCodex?: () => void;
  readonly onPointerMoveNorm?: (nx: number, ny: number) => void;
  readonly onPan?: (dxPx: number, dyPx: number) => void;
  readonly onZoomDelta?: (dir: -1 | 1) => void;
  readonly onTap?: (clientX: number, clientY: number, pointerType: 'mouse' | 'touch') => void;
  readonly onHover?: (clientX: number, clientY: number) => void;
  readonly onHoverLeave?: () => void;
  readonly onCancel?: () => void;
}

const TAP_MAX_TRAVEL_PX = 6;

/**
 * 统一绑定键盘（Q/E ±8° 探头斜视、R 镜头回中、V 切换俯角、Esc 取消）、鼠标/触屏点选与拖拽平移分离、滚轮缩放及视角视差。
 */
export function attachInputListeners(
  target: Window,
  canvas: HTMLCanvasElement,
  callbacks: InputCallbacks
): () => void {
  let activePointerId: number | null = null;
  let pointerButton = 0;
  let activePointerType: 'mouse' | 'touch' = 'mouse';
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastHoverX = -9999;
  let lastHoverY = -9999;
  let dragging = false;
  let cachedRect: DOMRect | null = null;

  const invalidateRect = (): void => {
    cachedRect = null;
  };

  const getCanvasRect = (): DOMRect => {
    if (!cachedRect || cachedRect.width <= 0) {
      cachedRect = canvas.getBoundingClientRect();
    }
    return cachedRect;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const targetEl = event.target as HTMLElement | null;
    if (
      targetEl &&
      (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable)
    ) {
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && (event.key === 'z' || event.key === 'Z')) {
      if (!event.repeat) {
        event.preventDefault();
        callbacks.onUndo?.();
      }
      return;
    }
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.key === 'Tab' || event.key === 'n' || event.key === 'N') {
      if (callbacks.onCycleNextReady?.()) {
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'q' || event.key === 'Q') {
      callbacks.onRotateStep(-1);
    } else if (event.key === 'e' || event.key === 'E') {
      callbacks.onRotateStep(1);
    } else if (event.key === 'r' || event.key === 'R') {
      callbacks.onRecenter?.();
    } else if (event.key === 'v' || event.key === 'V') {
      callbacks.onTogglePitch?.();
    } else if (event.key === 'z' || event.key === 'Z') {
      callbacks.onUndo?.();
    } else if (event.key === 't' || event.key === 'T') {
      callbacks.onToggleDangerZone?.();
    } else if (event.key === 'h' || event.key === 'H' || event.key === '?') {
      callbacks.onToggleCodex?.();
    } else if (event.key === 'Escape') {
      callbacks.onCancel?.();
    }
  };

  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    callbacks.onCancel?.();
  };

  const toLogical = (clientX: number, clientY: number): { x: number; y: number } =>
    mapClientToLogicalPoint(clientX, clientY, target.innerWidth, target.innerHeight);

  const onPointerDown = (event: PointerEvent): void => {
    if ((event.button !== 0 && event.button !== 1) || activePointerId !== null) {
      return;
    }
    const pt = toLogical(event.clientX, event.clientY);
    activePointerId = event.pointerId;
    pointerButton = event.button;
    activePointerType = event.pointerType === 'touch' ? 'touch' : 'mouse';
    downX = pt.x;
    downY = pt.y;
    lastX = pt.x;
    lastY = pt.y;
    dragging = event.button === 1;
    canvas.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent): void => {
    const pt = toLogical(event.clientX, event.clientY);
    if (activePointerId !== event.pointerId) {
      if (event.buttons === 0 && event.pointerType !== 'touch') {
        if (Math.hypot(pt.x - lastHoverX, pt.y - lastHoverY) < 1.5) {
          return;
        }
        lastHoverX = pt.x;
        lastHoverY = pt.y;
        callbacks.onHover?.(pt.x, pt.y);
        if (isPortraitViewport(target.innerWidth, target.innerHeight)) {
          const w = canvas.clientWidth > 0 ? canvas.clientWidth : target.innerHeight;
          const h = canvas.clientHeight > 0 ? canvas.clientHeight : target.innerWidth;
          if (w > 0 && h > 0) {
            const nx = Math.max(-1, Math.min(1, (pt.x / w) * 2 - 1));
            const ny = Math.max(-1, Math.min(1, (pt.y / h) * 2 - 1));
            callbacks.onPointerMoveNorm?.(nx, ny);
          }
        } else {
          const rect = getCanvasRect();
          if (rect.width > 0 && rect.height > 0) {
            const nx = Math.max(-1, Math.min(1, ((pt.x - rect.left) / rect.width) * 2 - 1));
            const ny = Math.max(-1, Math.min(1, ((pt.y - rect.top) / rect.height) * 2 - 1));
            callbacks.onPointerMoveNorm?.(nx, ny);
          }
        }
      }
      return;
    }

    const totalTravel = Math.hypot(pt.x - downX, pt.y - downY);
    if (!dragging && totalTravel > TAP_MAX_TRAVEL_PX) {
      dragging = true;
    }

    const dx = pt.x - lastX;
    const dy = pt.y - lastY;
    lastX = pt.x;
    lastY = pt.y;
    if (dragging && (dx !== 0 || dy !== 0)) {
      callbacks.onPan?.(dx, dy);
    }
  };

  const endPointer = (event: PointerEvent): void => {
    if (activePointerId !== event.pointerId) {
      return;
    }
    const pt = toLogical(event.clientX, event.clientY);
    const wasTap = !dragging && pointerButton === 0 && event.type === 'pointerup';
    const pType = activePointerType;
    activePointerId = null;
    dragging = false;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (wasTap) {
      callbacks.onTap?.(pt.x, pt.y, pType);
    }
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (event.deltaY !== 0) {
      callbacks.onZoomDelta?.(event.deltaY < 0 ? 1 : -1);
    }
  };

  const onPointerLeave = (): void => {
    lastHoverX = -9999;
    lastHoverY = -9999;
    callbacks.onHoverLeave?.();
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('resize', invalidateRect);
  target.addEventListener('scroll', invalidateRect, { passive: true });
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('resize', invalidateRect);
    target.removeEventListener('scroll', invalidateRect);
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('pointerup', endPointer);
    canvas.removeEventListener('pointercancel', endPointer);
    canvas.removeEventListener('wheel', onWheel);
  };
}
