import { useCallback, useEffect, useRef, useState } from 'react';
import { MatchHud } from './components/MatchHud';
import { PixelMatchEngine } from './game/matchEngine';
import { MatchSettings, MatchSnapshot } from './game/types';

const INITIAL_SNAPSHOT: MatchSnapshot = {
  homeTeam: 'MCI',
  awayTeam: 'LAZ',
  homeScore: 1,
  awayScore: 0,
  matchMinute: 75,
  competitionLabel: 'CAMPEÕES · LIGA J7/8',
  shotPower: 0,
  isChargingShot: false,
  goalBanner: null,
  controlledPlayerName: 'SILVA',
  controlledPlayerOvr: 86,
  stamina: 96,
  playerTags: [],
  autoPlay: false,
  webglError: null,
};

const INITIAL_SETTINGS: MatchSettings = {
  cameraPreset: 'pro',
  pixelPreset: 'classic',
  atmosphere: 'night',
  autoPlay: false,
  muted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PixelMatchEngine | null>(null);

  const [snapshot, setSnapshot] = useState<MatchSnapshot>(INITIAL_SNAPSHOT);
  const [settings, setSettings] = useState<MatchSettings>(INITIAL_SETTINGS);
  const [dockOpen, setDockOpen] = useState(true);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new PixelMatchEngine(el, (nextSnap) => {
      setSnapshot(nextSnap);
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<MatchSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.setSettings(partial);
      return next;
    });
  }, []);

  const handleResetPlay = useCallback(() => {
    engineRef.current?.resetPlay();
  }, []);

  const handlePass = useCallback(() => {
    engineRef.current?.triggerPass();
  }, []);

  const handleShotStart = useCallback(() => {
    engineRef.current?.startShotCharge();
  }, []);

  const handleShotRelease = useCallback(() => {
    engineRef.current?.releaseShot();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#070b12]">
      {/* Dedicated isolated WebGL canvas mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Semantic HUD overlay */}
      <MatchHud
        snapshot={snapshot}
        settings={settings}
        dockOpen={dockOpen}
        onToggleDock={() => setDockOpen((prev) => !prev)}
        onUpdateSettings={handleUpdateSettings}
        onResetPlay={handleResetPlay}
        onPass={handlePass}
        onShotStart={handleShotStart}
        onShotRelease={handleShotRelease}
      />
    </main>
  );
}
