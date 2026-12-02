export interface InputCallbacks {
  readonly onRotateStep: (delta: -1 | 1) => void;
  readonly onTogglePitch?: () => void;
  readonly onRecenter?: () => void;
  readonly onCycleNextReady?: () => boolean;
  readonly onPointerMoveNorm?: (nx: number, ny: number) => void;
  readonly onPan?: (dxPx: number, dyPx: number) => void;
  readonly onZoomDelta?: (dir: -1 | 1) => void;
  readonly onTap?: (clientX: number, clientY: number, pointerType: 'mouse' | 'touch') => void;
  readonly onHover?: (clientX: number, clientY: number) => void;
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
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const targetEl = event.target as HTMLElement | null;
    if (
      targetEl &&
      (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable)
    ) {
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
    } else if (event.key === 'Escape') {
      callbacks.onCancel?.();
    }
  };

  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    callbacks.onCancel?.();
  };

  const onPointerDown = (event: PointerEvent): void => {
    if ((event.button !== 0 && event.button !== 1) || activePointerId !== null) {
      return;
    }
    activePointerId = event.pointerId;
    pointerButton = event.button;
    activePointerType = event.pointerType === 'touch' ? 'touch' : 'mouse';
    downX = event.clientX;
    downY = event.clientY;
    lastX = event.clientX;
    lastY = event.clientY;
    dragging = event.button === 1;
    canvas.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (activePointerId !== event.pointerId) {
      if (event.buttons === 0 && event.pointerType !== 'touch') {
        if (Math.hypot(event.clientX - lastHoverX, event.clientY - lastHoverY) < 1.5) {
          return;
        }
        lastHoverX = event.clientX;
        lastHoverY = event.clientY;
        callbacks.onHover?.(event.clientX, event.clientY);
        const rect = getCanvasRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
          const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
          callbacks.onPointerMoveNorm?.(nx, ny);
        }
      }
      return;
    }

    const totalTravel = Math.hypot(event.clientX - downX, event.clientY - downY);
    if (!dragging && totalTravel > TAP_MAX_TRAVEL_PX) {
      dragging = true;
    }

    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (dragging && (dx !== 0 || dy !== 0)) {
      callbacks.onPan?.(dx, dy);
    }
  };

  const endPointer = (event: PointerEvent): void => {
    if (activePointerId !== event.pointerId) {
      return;
    }
    const wasTap = !dragging && pointerButton === 0 && event.type === 'pointerup';
    const pType = activePointerType;
    activePointerId = null;
    dragging = false;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (wasTap) {
      callbacks.onTap?.(event.clientX, event.clientY, pType);
    }
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (event.deltaY !== 0) {
      callbacks.onZoomDelta?.(event.deltaY < 0 ? 1 : -1);
    }
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('resize', invalidateRect);
  target.addEventListener('scroll', invalidateRect, { passive: true });
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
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
    canvas.removeEventListener('pointerup', endPointer);
    canvas.removeEventListener('pointercancel', endPointer);
    canvas.removeEventListener('wheel', onWheel);
  };
}
