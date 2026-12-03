import { useCallback, useEffect, useRef, useState } from 'react';
import { MatchHud } from './components/MatchHud';
import { PixelMatchEngine } from './game/matchEngine';
import { MatchSettings, MatchSnapshot, PlayerHudTag } from './game/types';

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
  pixelPreset: '1080p',
  atmosphere: 'night',
  autoPlay: false,
  muted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PixelMatchEngine | null>(null);
  const tagListenersRef = useRef(new Set<(tags: PlayerHudTag[]) => void>());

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

    const unsubEngineTags = engine.subscribeTags((tags) => {
      tagListenersRef.current.forEach((cb) => cb(tags));
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      unsubEngineTags();
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const subscribeTags = useCallback((cb: (tags: PlayerHudTag[]) => void) => {
    tagListenersRef.current.add(cb);
    return () => {
      tagListenersRef.current.delete(cb);
    };
  }, []);

  const handleToggleDock = useCallback(() => {
    setDockOpen((prev) => !prev);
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
        subscribeTags={subscribeTags}
        onToggleDock={handleToggleDock}
        onUpdateSettings={handleUpdateSettings}
        onResetPlay={handleResetPlay}
        onPass={handlePass}
        onShotStart={handleShotStart}
        onShotRelease={handleShotRelease}
      />
    </main>
  );
}
