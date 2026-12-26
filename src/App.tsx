import { useEffect, useRef } from 'react';
import type { GameSpeed } from './engine';
import { useGameStore } from './store/gameStore';
import { BottomDrawer } from './ui/BottomDrawer';
import { CountrySelectScreen } from './ui/CountrySelectScreen';
import { EventModal } from './ui/EventModal';
import { ManagementModals } from './ui/ManagementModals';
import { MapCanvas } from './ui/MapCanvas';
import type { MapCanvasHandle } from './ui/MapCanvas';
import { MapOverlayControls } from './ui/MapOverlayControls';
import { PeaceConferenceModal } from './ui/PeaceConferenceModal';
import { TopHud } from './ui/TopHud';

export function App() {
  const screen = useGameStore((s) => s.screen);
  const mapRef = useRef<MapCanvasHandle | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useGameStore.getState();
      if (store.screen !== 'playing') return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        store.togglePaused();
      } else if (e.key === 'Escape') {
        if (store.spearheadDrawMode) {
          store.setSpearheadDrawMode(false);
        } else if (store.activeModal !== 'none') {
          store.setActiveModal('none');
        } else {
          store.clearSelection();
        }
      } else if (e.key >= '1' && e.key <= '5') {
        store.setSpeed(Number(e.key) as GameSpeed);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0d1217]">
      {screen === 'select' ? (
        <>
          <CountrySelectScreen />
          <ManagementModals />
        </>
      ) : (
        <main className="relative w-full h-full">
          <MapCanvas ref={mapRef} />
          <TopHud />
          <MapOverlayControls mapRef={mapRef} />
          <BottomDrawer />
          <ManagementModals />
          <EventModal />
          <PeaceConferenceModal />
        </main>
      )}
    </div>
  );
}

export default App;
