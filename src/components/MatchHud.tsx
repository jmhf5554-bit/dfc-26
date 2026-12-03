import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  Grid,
  Moon,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CameraPreset,
  MatchSettings,
  MatchSnapshot,
  PixelResolutionPreset,
  PlayerHudTag,
} from '../game/types';

interface MatchHudProps {
  snapshot: MatchSnapshot;
  settings: MatchSettings;
  dockOpen: boolean;
  onToggleDock: () => void;
  onUpdateSettings: (partial: Partial<MatchSettings>) => void;
  onResetPlay: () => void;
  onPass: () => void;
  onShotStart: () => void;
  onShotRelease: () => void;
}

interface PlacedTag {
  tag: PlayerHudTag;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
}

function PixelHexBadge({ ovr }: { ovr: number }) {
  const isGold = ovr >= 75;
  return (
    <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 28 28" className="w-7 h-7 drop-shadow-[0_2px_0_rgba(0,0,0,0.85)]">
        <polygon
          points="14,1 26,7.5 26,20.5 14,27 2,20.5 2,7.5"
          fill={isGold ? '#1e293b' : '#1f2937'}
          stroke={isGold ? '#facc15' : '#cbd5e1'}
          strokeWidth="2.2"
        />
      </svg>
      <span
        className={`absolute font-pixel text-[10px] leading-none font-bold tabular-nums ${
          isGold ? 'text-yellow-300' : 'text-slate-100'
        }`}
      >
        {ovr}
      </span>
    </div>
  );
}

function overlapArea(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): number {
  const padX = 6;
  const padY = 5;
  const aLeft = ax - aw / 2 - padX;
  const aRight = ax + aw / 2 + padX;
  const aTop = ay - ah - padY;
  const aBottom = ay + padY;

  const bLeft = bx - bw / 2 - padX;
  const bRight = bx + bw / 2 + padX;
  const bTop = by - bh - padY;
  const bBottom = by + padY;

  const ox = Math.max(0, Math.min(aRight, bRight) - Math.max(aLeft, bLeft));
  const oy = Math.max(0, Math.min(aBottom, bBottom) - Math.max(aTop, bTop));
  return ox * oy;
}

function resolveNonOverlappingTags(tags: PlayerHudTag[]): PlacedTag[] {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  // Priority: controlled player first, ball carrier second, then closest to camera
  const prioritized = [...tags]
    .sort((a, b) => {
      if (a.isControlled !== b.isControlled) return a.isControlled ? -1 : 1;
      if (a.hasBall !== b.hasBall) return a.hasBall ? -1 : 1;
      return a.distance - b.distance;
    })
    .slice(0, 6);

  const placed: PlacedTag[] = [];

  for (const tag of prioritized) {
    const scale = Math.max(0.74, Math.min(1.04, 1.15 - tag.distance * 0.008));
    const w = (tag.name.length * 8 + 46) * scale;
    const h = 42 * scale;

    const minX = w / 2 + 10;
    const maxX = Math.max(minX, vw - w / 2 - 10);
    const minY = 92 + h;
    const maxY = Math.max(minY, vh - 86);

    const clampX = (x: number) => Math.max(minX, Math.min(maxX, x));
    const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));

    const candidates: [number, number][] = [
      [0, 0],
      [0, -h - 6],
      [-w * 0.65, -14],
      [w * 0.65, -14],
      [0, -(h + 6) * 2],
      [-w * 0.8, -h - 10],
      [w * 0.8, -h - 10],
      [0, h + 10],
      [-w * 0.9, 10],
      [w * 0.9, 10],
    ];

    let bestX = clampX(tag.screenX);
    let bestY = clampY(tag.screenY);
    let bestScore = Infinity;

    for (const [dx, dy] of candidates) {
      const cx = clampX(tag.screenX + dx);
      const cy = clampY(tag.screenY + dy);

      let totalOverlap = 0;
      for (const p of placed) {
        totalOverlap += overlapArea(cx, cy, w, h, p.x, p.y, p.w, p.h);
      }

      const displacementPenalty = Math.hypot(cx - tag.screenX, cy - tag.screenY) * 0.01;
      const score = totalOverlap * 100 + displacementPenalty;

      if (totalOverlap === 0) {
        bestX = cx;
        bestY = cy;
        bestScore = 0;
        break;
      }

      if (score < bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }

    placed.push({ tag, x: bestX, y: bestY, w, h, scale });
  }

  return placed;
}

function PlayerNameplate({ item }: { item: PlacedTag }) {
  const { tag, x, y, scale } = item;
  const barColor = tag.isControlled
    ? '#ef4444'
    : tag.team === 'home'
      ? '#facc15'
      : '#38bdf8';

  return (
    <div
      className="absolute pointer-events-none select-none flex flex-col items-center"
      style={{
        left: `${Math.round(x)}px`,
        top: `${Math.round(y)}px`,
        transform: `translate(-50%, -100%) scale(${scale.toFixed(3)})`,
        transformOrigin: 'bottom center',
        zIndex: tag.isControlled ? 120 : Math.round(100 - tag.distance),
      }}
    >
      <div className="flex items-center gap-1 pr-2 pl-0.5 py-0.5 bg-[#09111f]/92 border border-slate-600/80 shadow-[0_3px_0_rgba(0,0,0,0.7)]">
        <PixelHexBadge ovr={tag.ovr} />
        <span className="font-pixel text-[11px] tracking-tight text-white leading-none whitespace-nowrap">
          {tag.name}
        </span>
      </div>
      <div className="w-16 h-[3px]" style={{ backgroundColor: barColor }} />
      <div
        className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent"
        style={{ borderTopColor: barColor }}
      />
    </div>
  );
}

export const MatchHud: React.FC<MatchHudProps> = ({
  snapshot,
  settings,
  dockOpen,
  onToggleDock,
  onUpdateSettings,
  onResetPlay,
  onPass,
  onShotStart,
  onShotRelease,
}) => {
  const placedTags = resolveNonOverlappingTags(snapshot.playerTags);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {/* 1. Projected Pixel Player Nameplates (De-overlapped Hex OVR + Name) */}
      {placedTags.map((item) => (
        <PlayerNameplate key={item.tag.id} item={item} />
      ))}

      {/* 2. Top-Center Broadcast Scorebug */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
        <div className="flex items-center bg-[#081022]/95 border-2 border-slate-500/70 shadow-[0_4px_0_rgba(0,0,0,0.65)]">
          {/* Home Club */}
          <div className="flex items-center gap-2 px-3 py-1.5 border-r border-slate-700">
            <span className="w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-white inline-block shrink-0" />
            <span className="font-pixel text-xs sm:text-sm text-white tracking-wide">
              {snapshot.homeTeam}
            </span>
          </div>

          {/* Score */}
          <div className="px-3.5 py-1.5 bg-[#0f2557] flex items-center gap-2 font-pixel text-sm sm:text-base text-white tabular-nums">
            <span>{snapshot.homeScore}</span>
            <span className="text-sky-300">-</span>
            <span>{snapshot.awayScore}</span>
          </div>

          {/* Away Club */}
          <div className="flex items-center gap-2 px-3 py-1.5 border-l border-slate-700">
            <span className="font-pixel text-xs sm:text-sm text-white tracking-wide">
              {snapshot.awayTeam}
            </span>
            <span className="w-3.5 h-3.5 rounded-full bg-slate-200 border-2 border-slate-800 inline-block shrink-0" />
          </div>

          {/* Match Clock */}
          <div className="px-3 py-1.5 bg-[#050b18] border-l border-slate-700 font-mono-tabular text-xs sm:text-sm font-bold text-sky-300">
            {snapshot.matchMinute}&apos;
          </div>
        </div>

        <div className="mt-1 px-2.5 py-0.5 bg-[#081022]/88 border border-slate-700/70 font-pixel text-[10px] text-slate-300 tracking-wider">
          {snapshot.competitionLabel}
        </div>
      </div>

      {/* 3. Active Player Mini-Card & Shot Power */}
      <div className="hidden sm:flex absolute bottom-20 right-4 z-20 flex-col items-end gap-1.5">
        {snapshot.isChargingShot && (
          <div className="w-36 bg-[#081022]/95 border border-slate-600 p-1">
            <div className="flex justify-between font-pixel text-[9px] text-yellow-300 mb-0.5">
              <span>FORÇA</span>
              <span>{Math.round(snapshot.shotPower * 100)}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-yellow-400 to-red-500"
                style={{ width: `${Math.round(snapshot.shotPower * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="bg-[#081022]/90 border border-slate-700/80 px-2.5 py-1.5 flex items-center gap-2.5">
          <div className="flex flex-col items-end">
            <span className="font-pixel text-[11px] text-white leading-none">
              {snapshot.controlledPlayerName}
            </span>
            <div className="mt-1 w-20 h-1.5 bg-slate-800">
              <div
                className="h-full bg-emerald-400"
                style={{ width: `${snapshot.stamina}%` }}
              />
            </div>
          </div>
          <PixelHexBadge ovr={snapshot.controlledPlayerOvr} />
        </div>
      </div>

      {/* 4. Goal Celebration Overlay */}
      {snapshot.goalBanner && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center bg-[#06122b]/95 border-2 border-yellow-400 px-6 py-3 shadow-[0_6px_0_rgba(0,0,0,0.8)]">
          <span className="font-pixel text-2xl sm:text-3xl text-yellow-300 tracking-widest">
            GOOOOL!
          </span>
          <span className="mt-1 font-pixel text-xs text-white tracking-wider">
            {snapshot.goalBanner.scorer} · {snapshot.matchMinute}&apos;
          </span>
        </div>
      )}

      {/* 5. WebGL Fallback Banner if context unavailable */}
      {snapshot.webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#070b12]/95 p-6 pointer-events-auto">
          <div className="max-w-md border border-slate-700 bg-slate-900 p-6 text-center">
            <p className="font-pixel text-sm text-amber-300 mb-2">AVISO WEBGL</p>
            <p className="text-sm text-slate-300">{snapshot.webglError}</p>
          </div>
        </div>
      )}

      {/* 6. Collapsible Bottom Control Dock */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 bottom-3 z-30 flex flex-col items-center pointer-events-auto transition-transform duration-200 ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-30px)]'
        }`}
      >
        <button
          type="button"
          onClick={onToggleDock}
          className="flex items-center gap-1.5 px-3 py-1 bg-[#0a1224]/95 border border-b-0 border-slate-600/80 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
          title="Alternar controles (H)"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Ocultar Controles' : 'Mostrar Controles'}</span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 bg-[#0a1224]/95 border border-slate-600/80 shadow-[0_6px_0_rgba(0,0,0,0.65)] max-w-[96vw]">
          {/* Resolution Selector (1080p active by default, 720p, 240p retro) */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-700/80 p-0.5">
            <Grid className="w-3.5 h-3.5 text-amber-400 mx-1.5 shrink-0" />
            {(
              [
                ['1080p', '1080p'],
                ['720p', '720p'],
                ['240p', '240p'],
              ] as [PixelResolutionPreset, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={settings.pixelPreset === id}
                onClick={() => onUpdateSettings({ pixelPreset: id })}
                className={`px-2 py-1 text-[11px] font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.pixelPreset === id
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Camera Preset Selector */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-700/80 p-0.5">
            <Camera className="w-3.5 h-3.5 text-sky-400 mx-1.5 shrink-0" />
            {(
              [
                ['pro', 'Pro-Cam'],
                ['pro-close', 'Pro Perto'],
                ['broadcast', 'TV'],
                ['orbit', 'Livre'],
              ] as [CameraPreset, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={settings.cameraPreset === id}
                onClick={() => onUpdateSettings({ cameraPreset: id })}
                className={`px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.cameraPreset === id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Gameplay Action Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPass}
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Passe (Espaço)
            </button>
            <button
              type="button"
              onMouseDown={onShotStart}
              onMouseUp={onShotRelease}
              onMouseLeave={onShotRelease}
              onTouchStart={(e) => {
                e.preventDefault();
                onShotStart();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                onShotRelease();
              }}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-[11px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chute (F)
            </button>
          </div>

          {/* Toggles: Atmosphere, IA Auto, Reset, Audio */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  atmosphere: settings.atmosphere === 'night' ? 'day' : 'night',
                })
              }
              className="flex items-center gap-1 px-2 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              title="Alternar Dia / Noite"
            >
              {settings.atmosphere === 'night' ? (
                <Moon className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{settings.atmosphere === 'night' ? 'Noite' : 'Dia'}</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ autoPlay: !settings.autoPlay })}
              className={`flex items-center gap-1 px-2 py-1.5 border text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
                settings.autoPlay
                  ? 'bg-sky-600 border-sky-400 text-white font-semibold'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="Alternar modo demonstração automática"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>IA Auto</span>
            </button>

            <button
              type="button"
              onClick={onResetPlay}
              className="flex items-center gap-1 px-2 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              title="Reiniciar jogada (R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ muted: !settings.muted })}
              className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              title={settings.muted ? 'Ativar som' : 'Silenciar'}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar'}
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
            </button>
          </div>

          {/* Quiet inline keyboard hint */}
          <div className="hidden lg:flex items-center gap-1.5 text-[10px] text-slate-400 pl-1 border-l border-slate-700/80 whitespace-nowrap">
            <span>WASD / Setas Mover</span>
            <span aria-hidden="true">·</span>
            <span>Shift Correr</span>
            <span aria-hidden="true">·</span>
            <span>H Ocultar</span>
          </div>
        </div>
      </div>
    </div>
  );
};
