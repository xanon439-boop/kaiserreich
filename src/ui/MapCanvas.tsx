import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { Camera } from '../renderer/Camera';
import { InputController } from '../renderer/InputController';
import { MapRenderer } from '../renderer/MapRenderer';
import { assetLoader, gameEngine, useGameStore } from '../store/gameStore';

export interface MapCanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  focusCapital: () => void;
}

export const MapCanvas = forwardRef<MapCanvasHandle>(function MapCanvas(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const spearheadDraftRef = useRef<string[]>([]);
  const spearheadDrawMode = useGameStore((s) => s.spearheadDrawMode);

  useImperativeHandle(ref, () => ({
    zoomIn: () => {
      const cam = cameraRef.current;
      if (!cam) return;
      cam.zoomAtScreenPoint(1.28, cam.viewportW * 0.5, cam.viewportH * 0.5);
    },
    zoomOut: () => {
      const cam = cameraRef.current;
      if (!cam) return;
      cam.zoomAtScreenPoint(1 / 1.28, cam.viewportW * 0.5, cam.viewportH * 0.5);
    },
    resetView: () => {
      cameraRef.current?.fitWorld();
    },
    focusCapital: () => {
      const cam = cameraRef.current;
      if (!cam) return;
      const world = gameEngine.getWorld();
      const capId = world.countries[world.playerTag]?.capitalStateId;
      const cap = capId ? world.states[capId] : undefined;
      if (cap) {
        cam.animateFocusOn(cap.center[0], cap.center[1], Math.max(1.35, cam.zoom));
      } else {
        cam.fitWorld();
      }
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const initialWorld = gameEngine.getWorld();
    const camera = new Camera(initialWorld.worldWidth, initialWorld.worldHeight);
    const renderer = new MapRenderer(assetLoader);
    cameraRef.current = camera;
    rendererRef.current = renderer;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      camera.setViewport(w, h);
    };

    syncCanvasSize();
    const capId = initialWorld.countries[initialWorld.playerTag]?.capitalStateId;
    const cap = capId ? initialWorld.states[capId] : undefined;
    if (cap) {
      const initialZoom = camera.viewportW < 640 ? 1.25 : 1.15;
      camera.focusOn(cap.center[0], cap.center[1], initialZoom);
    } else {
      camera.fitWorld();
    }

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasSize();
    });
    resizeObserver.observe(canvas);

    const handleTapAt = (sx: number, sy: number, forceMoveOrder: boolean) => {
      const store = useGameStore.getState();
      const world = gameEngine.getWorld();
      const hit = renderer.hitTest(sx, sy, camera, world);

      if (forceMoveOrder && store.selectedDivisionIds.length > 0) {
        if (hit.kind === 'state' || hit.kind === 'unit_stack') {
          store.issueMoveOrder(hit.stateId);
        }
        return;
      }

      if (store.commandMoveArmed && store.selectedDivisionIds.length > 0) {
        if (hit.kind === 'state') {
          const allInSameState = store.selectedDivisionIds.every(
            (id) => world.divisions[id]?.stateId === hit.stateId,
          );
          if (!allInSameState) {
            store.issueMoveOrder(hit.stateId);
            return;
          }
        } else if (hit.kind === 'unit_stack' && hit.ownerTag !== world.playerTag) {
          store.issueMoveOrder(hit.stateId);
          return;
        }
      }

      if (hit.kind === 'battle') {
        store.selectBattle(hit.battleId);
      } else if (hit.kind === 'unit_stack') {
        if (hit.ownerTag === world.playerTag) {
          store.selectDivisions(hit.divisionIds, true);
        } else {
          store.selectState(hit.stateId);
        }
      } else if (hit.kind === 'state') {
        store.selectState(hit.stateId);
        store.setCommandMoveArmed(false);
      } else {
        store.clearSelection();
      }
    };

    const sampleSpearheadPoint = (sx: number, sy: number, reset: boolean) => {
      const world = gameEngine.getWorld();
      const stateId = renderer.hitTestStateOnly(sx, sy, camera, world);
      if (reset) {
        const store = useGameStore.getState();
        const firstDivState =
          store.selectedDivisionIds.length > 0
            ? world.divisions[store.selectedDivisionIds[0]]?.stateId
            : undefined;
        if (stateId) {
          spearheadDraftRef.current =
            firstDivState && firstDivState !== stateId ? [firstDivState, stateId] : [stateId];
        } else if (firstDivState) {
          spearheadDraftRef.current = [firstDivState];
        } else {
          spearheadDraftRef.current = [];
        }
        return;
      }
      if (!stateId) return;
      const draft = spearheadDraftRef.current;
      if (draft[draft.length - 1] === stateId) return;
      const backIdx = draft.indexOf(stateId);
      if (backIdx >= 0) {
        spearheadDraftRef.current = draft.slice(0, backIdx + 1);
      } else {
        spearheadDraftRef.current = [...draft, stateId];
      }
    };

    const input = new InputController(canvas, camera, {
      onTap: (sx, sy) => handleTapAt(sx, sy, false),
      onSecondaryTap: (sx, sy) => handleTapAt(sx, sy, true),
      isSpearheadDrawActive: () => {
        const st = useGameStore.getState();
        return st.spearheadDrawMode && st.selectedDivisionIds.length > 0;
      },
      onSpearheadStart: (sx, sy) => sampleSpearheadPoint(sx, sy, true),
      onSpearheadMove: (sx, sy) => sampleSpearheadPoint(sx, sy, false),
      onSpearheadEnd: () => {
        const draft = spearheadDraftRef.current;
        spearheadDraftRef.current = [];
        const st = useGameStore.getState();
        if (draft.length >= 2) {
          st.commitSpearheadOrder(draft);
        } else {
          st.setSpearheadDrawMode(false);
          st.showToast('请单指连续划过至少 2 个州以建立突击矛头');
        }
      },
    });

    let rafId = 0;
    let lastTime = performance.now();
    let handledFocusSeq = 0;

    const frame = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      const ui = useGameStore.getState();
      if (ui.cameraFocusReq && ui.cameraFocusReq.seq !== handledFocusSeq) {
        handledFocusSeq = ui.cameraFocusReq.seq;
        camera.animateFocusOn(
          ui.cameraFocusReq.x,
          ui.cameraFocusReq.y,
          ui.cameraFocusReq.zoom ?? Math.max(1.4, camera.zoom),
        );
      }

      camera.update(dt);
      gameEngine.advanceRealTime(dt);

      renderer.render(
        ctx,
        camera,
        gameEngine.getWorld(),
        {
          mapMode: ui.mapMode,
          selectedStateId: ui.selectedStateId,
          selectedDivisionIds: ui.selectedDivisionIds,
          selectedBattleId: ui.selectedBattleId,
          spearheadDraftStateIds: ui.spearheadDrawMode ? spearheadDraftRef.current : undefined,
        },
        now,
      );

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      input.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      id="strategy-map-canvas"
      className={`block w-full h-full touch-none ${
        spearheadDrawMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
    />
  );
});
