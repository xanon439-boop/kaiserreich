import type { Camera } from './Camera';

export interface InputCallbacks {
  onTap: (screenX: number, screenY: number) => void;
  onSecondaryTap?: (screenX: number, screenY: number) => void;
  isSpearheadDrawActive?: () => boolean;
  onSpearheadStart?: (screenX: number, screenY: number) => void;
  onSpearheadMove?: (screenX: number, screenY: number) => void;
  onSpearheadEnd?: () => void;
  onCameraChange?: () => void;
}

interface PointerPos {
  x: number;
  y: number;
}

/**
 * Unified mobile touch + desktop mouse gesture controller:
 *  - 1-finger drag: pan (OR draw Spearhead Assault Path when spearhead mode is armed!)
 *  - 2-finger pinch: continuous midpoint-anchored zoom + pan
 *  - Single tap: select state / unit / battle / move target
 *  - Desktop wheel: cursor-anchored zoom
 *  - Desktop right-click: direct move/attack order
 */
export class InputController {
  private readonly element: HTMLElement;
  private readonly camera: Camera;
  private readonly callbacks: InputCallbacks;

  private pointers = new Map<number, PointerPos>();
  private primaryPointerId: number | null = null;
  private downPos: PointerPos | null = null;
  private lastPanPos: PointerPos | null = null;
  private movedBeyondTap = false;
  private drawingSpearhead = false;
  private lastPinchDist = 0;
  private lastPinchMid: PointerPos | null = null;

  constructor(element: HTMLElement, camera: Camera, callbacks: InputCallbacks) {
    this.element = element;
    this.camera = camera;
    this.callbacks = callbacks;
    this.bind();
  }

  private getLocalPoint(e: PointerEvent | MouseEvent | WheelEvent): PointerPos {
    const rect = this.element.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button === 2) return;

    this.element.setPointerCapture(e.pointerId);
    const pt = this.getLocalPoint(e);
    this.pointers.set(e.pointerId, pt);

    if (this.pointers.size === 1) {
      this.primaryPointerId = e.pointerId;
      this.downPos = pt;
      this.lastPanPos = pt;
      this.movedBeyondTap = false;
      this.lastPinchDist = 0;
      this.lastPinchMid = null;

      if (this.callbacks.isSpearheadDrawActive?.()) {
        this.drawingSpearhead = true;
        this.callbacks.onSpearheadStart?.(pt.x, pt.y);
      } else {
        this.drawingSpearhead = false;
      }
    } else if (this.pointers.size === 2) {
      this.movedBeyondTap = true;
      if (this.drawingSpearhead) {
        this.drawingSpearhead = false;
        this.callbacks.onSpearheadEnd?.();
      }
      const [p1, p2] = Array.from(this.pointers.values());
      this.lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      this.lastPinchMid = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    const pt = this.getLocalPoint(e);
    this.pointers.set(e.pointerId, pt);

    if (
      this.pointers.size === 1 &&
      e.pointerId === this.primaryPointerId &&
      this.lastPanPos &&
      this.downPos
    ) {
      const distFromDown = Math.hypot(pt.x - this.downPos.x, pt.y - this.downPos.y);
      if (distFromDown > 7) {
        this.movedBeyondTap = true;
      }

      if (this.drawingSpearhead) {
        this.callbacks.onSpearheadMove?.(pt.x, pt.y);
        this.lastPanPos = pt;
        return;
      }

      if (this.movedBeyondTap) {
        const dx = pt.x - this.lastPanPos.x;
        const dy = pt.y - this.lastPanPos.y;
        this.camera.panByScreenDelta(dx, dy);
        this.callbacks.onCameraChange?.();
      }
      this.lastPanPos = pt;
    } else if (this.pointers.size >= 2) {
      const pts = Array.from(this.pointers.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mid = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };

      if (this.lastPinchMid) {
        this.camera.panByScreenDelta(mid.x - this.lastPinchMid.x, mid.y - this.lastPinchMid.y);
      }
      if (this.lastPinchDist > 12 && dist > 12) {
        const factor = dist / this.lastPinchDist;
        this.camera.zoomAtScreenPoint(factor, mid.x, mid.y);
      }
      this.lastPinchDist = dist;
      this.lastPinchMid = mid;
      this.callbacks.onCameraChange?.();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const pt = this.getLocalPoint(e);
    const wasPrimary = e.pointerId === this.primaryPointerId;
    this.pointers.delete(e.pointerId);

    if (wasPrimary && this.drawingSpearhead) {
      this.drawingSpearhead = false;
      this.callbacks.onSpearheadEnd?.();
    } else if (wasPrimary && !this.movedBeyondTap && this.pointers.size === 0) {
      this.callbacks.onTap(pt.x, pt.y);
    }

    if (this.pointers.size === 1) {
      const [remainingId, remainingPt] = Array.from(this.pointers.entries())[0];
      this.primaryPointerId = remainingId;
      this.lastPanPos = remainingPt;
      this.lastPinchDist = 0;
      this.lastPinchMid = null;
    } else if (this.pointers.size === 0) {
      this.primaryPointerId = null;
      this.downPos = null;
      this.lastPanPos = null;
      this.lastPinchDist = 0;
      this.lastPinchMid = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const pt = this.getLocalPoint(e);
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    this.camera.zoomAtScreenPoint(factor, pt.x, pt.y);
    this.callbacks.onCameraChange?.();
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    if (!this.callbacks.onSecondaryTap) return;
    const pt = this.getLocalPoint(e);
    this.callbacks.onSecondaryTap(pt.x, pt.y);
  };

  private bind(): void {
    this.element.addEventListener('pointerdown', this.handlePointerDown);
    this.element.addEventListener('pointermove', this.handlePointerMove);
    this.element.addEventListener('pointerup', this.handlePointerUp);
    this.element.addEventListener('pointercancel', this.handlePointerUp);
    this.element.addEventListener('wheel', this.handleWheel, { passive: false });
    this.element.addEventListener('contextmenu', this.handleContextMenu);
  }

  public dispose(): void {
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('pointermove', this.handlePointerMove);
    this.element.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('pointercancel', this.handlePointerUp);
    this.element.removeEventListener('wheel', this.handleWheel);
    this.element.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
