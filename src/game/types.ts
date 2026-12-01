export type CameraPreset = 'pro' | 'pro-close' | 'broadcast' | 'orbit';
export type PixelResolutionPreset = 'ultra' | 'classic' | 'crisp';
export type StadiumAtmosphere = 'night' | 'day';
export type TeamId = 'home' | 'away';

export interface PlayerHudTag {
  id: string;
  name: string;
  ovr: number;
  number: number;
  team: TeamId;
  isControlled: boolean;
  hasBall: boolean;
  screenX: number;
  screenY: number;
  visible: boolean;
  distance: number;
}

export interface MatchSnapshot {
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  matchMinute: number;
  competitionLabel: string;
  shotPower: number; // 0..1 when charging shot
  isChargingShot: boolean;
  goalBanner: {
    scorer: string;
    team: TeamId;
  } | null;
  controlledPlayerName: string;
  controlledPlayerOvr: number;
  stamina: number; // 0..100
  playerTags: PlayerHudTag[];
  autoPlay: boolean;
  webglError: string | null;
}

export interface MatchSettings {
  cameraPreset: CameraPreset;
  pixelPreset: PixelResolutionPreset;
  atmosphere: StadiumAtmosphere;
  autoPlay: boolean;
  muted: boolean;
}
