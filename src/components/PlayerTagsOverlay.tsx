import React, { useEffect, useRef } from 'react';
import { PlayerHudTag } from '../game/types';

interface PlayerTagsOverlayProps {
  subscribeTags: (cb: (tags: PlayerHudTag[]) => void) => () => void;
}

const MAX_SLOTS = 6;

interface PlacedTag {
  tag: PlayerHudTag;
  x: number;
  y: number;
  scale: number;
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
  const ox = Math.max(
    0,
    Math.min(ax + aw / 2 + padX, bx + bw / 2 + padX) -
      Math.max(ax - aw / 2 - padX, bx - bw / 2 - padX),
  );
  const oy = Math.max(
    0,
    Math.min(ay + padY, by + padY) - Math.max(ay - ah - padY, by - bh - padY),
  );
  return ox * oy;
}

function resolveNonOverlappingTags(tags: PlayerHudTag[]): PlacedTag[] {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;

  const prioritized = [...tags]
    .sort((a, b) => {
      if (a.isControlled !== b.isControlled) return a.isControlled ? -1 : 1;
      if (a.hasBall !== b.hasBall) return a.hasBall ? -1 : 1;
      return a.distance - b.distance;
    })
    .slice(0, MAX_SLOTS);

  const placed: { tag: PlayerHudTag; x: number; y: number; w: number; h: number; scale: number }[] = [];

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

interface SlotRefs {
  root: HTMLDivElement | null;
  poly: SVGPolygonElement | null;
  ovr: HTMLSpanElement | null;
  name: HTMLSpanElement | null;
  bar: HTMLDivElement | null;
  tri: HTMLDivElement | null;
}

export const PlayerTagsOverlay: React.FC<PlayerTagsOverlayProps> = React.memo(({ subscribeTags }) => {
  const slotsRef = useRef<SlotRefs[]>(
    Array.from({ length: MAX_SLOTS }, () => ({
      root: null,
      poly: null,
      ovr: null,
      name: null,
      bar: null,
      tri: null,
    })),
  );

  useEffect(() => {
    const unsubscribe = subscribeTags((tags) => {
      const placed = resolveNonOverlappingTags(tags);

      for (let i = 0; i < MAX_SLOTS; i++) {
        const slot = slotsRef.current[i];
        if (!slot.root) continue;

        const item = placed[i];
        if (!item) {
          slot.root.style.opacity = '0';
          continue;
        }

        const { tag, x, y, scale } = item;
        const barColor = tag.isControlled
          ? '#ef4444'
          : tag.team === 'home'
            ? '#facc15'
            : '#38bdf8';
        const isGold = tag.ovr >= 75;

        slot.root.style.opacity = '1';
        slot.root.style.zIndex = String(tag.isControlled ? 120 : Math.round(100 - tag.distance));
        slot.root.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;

        if (slot.ovr && slot.ovr.textContent !== String(tag.ovr)) {
          slot.ovr.textContent = String(tag.ovr);
        }
        if (slot.ovr) {
          slot.ovr.style.color = isGold ? '#fde047' : '#f1f5f9';
        }
        if (slot.poly) {
          slot.poly.setAttribute('stroke', isGold ? '#facc15' : '#cbd5e1');
        }
        if (slot.name && slot.name.textContent !== tag.name) {
          slot.name.textContent = tag.name;
        }
        if (slot.bar) {
          slot.bar.style.backgroundColor = barColor;
        }
        if (slot.tri) {
          slot.tri.style.borderTopColor = barColor;
        }
      }
    });

    return unsubscribe;
  }, [subscribeTags]);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {Array.from({ length: MAX_SLOTS }).map((_, idx) => (
        <div
          key={idx}
          ref={(el) => {
            slotsRef.current[idx].root = el;
          }}
          className="absolute left-0 top-0 pointer-events-none select-none flex flex-col items-center will-change-transform"
          style={{
            opacity: 0,
            transformOrigin: 'bottom center',
          }}
        >
          <div className="flex items-center gap-1 pr-2 pl-0.5 py-0.5 bg-[#09111f]/92 border border-slate-600/80 shadow-[0_3px_0_rgba(0,0,0,0.7)]">
            <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 28 28" className="w-7 h-7">
                <polygon
                  ref={(el) => {
                    slotsRef.current[idx].poly = el;
                  }}
                  points="14,1 26,7.5 26,20.5 14,27 2,20.5 2,7.5"
                  fill="#1e293b"
                  stroke="#facc15"
                  strokeWidth="2.2"
                />
              </svg>
              <span
                ref={(el) => {
                  slotsRef.current[idx].ovr = el;
                }}
                className="absolute font-pixel text-[10px] leading-none font-bold tabular-nums text-yellow-300"
              >
                86
              </span>
            </div>
            <span
              ref={(el) => {
                slotsRef.current[idx].name = el;
              }}
              className="font-pixel text-[11px] tracking-tight text-white leading-none whitespace-nowrap"
            >
              SILVA
            </span>
          </div>
          <div
            ref={(el) => {
              slotsRef.current[idx].bar = el;
            }}
            className="w-16 h-[3px]"
            style={{ backgroundColor: '#ef4444' }}
          />
          <div
            ref={(el) => {
              slotsRef.current[idx].tri = el;
            }}
            className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent"
            style={{ borderTopColor: '#ef4444' }}
          />
        </div>
      ))}
    </div>
  );
});
