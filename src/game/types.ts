export type GameMode = 'express' | 'freeroam';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'timeout';

export type CameraMode = 'chase' | 'hero' | 'overview';

export type TrackLane = -1 | 1; // -1 = Inner track, 1 = Outer track

export type ThomasExpression =
  | 'smile'
  | 'happy'
  | 'whistle'
  | 'excited'
  | 'surprised'
  | 'brake'
  | 'blink';

export interface StationDef {
  id: string;
  name: string;
  u: number; // Normalized curve position [0, 1)
  lane: TrackLane; // Which track stops beside the main platform
  platformSide: -1 | 1; // Lateral side relative to track tangent
  stopLength: number; // Half-length of stopping zone in meters
  order: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  cameraMode: CameraMode;
  muted: boolean;
  speedMph: number;
  maxSpeedMph: number;
  throttle: number; // -1..1
  steam: number; // 0..100
  boosting: boolean;
  whistleCooldown: number; // 0..1 (0 = ready)
  lane: TrackLane;
  score: number;
  bestScore: number;
  starsCollected: number;
  totalStars: number;
  combo: number;
  stopsCompleted: number;
  totalStops: number;
  nextStationName: string;
  nextStationDistance: number;
  nextStationLane: TrackLane;
  inStopZone: boolean;
  stopHoldProgress: number; // 0..1
  timeRemaining: number; // seconds (Express mode)
  elapsedTime: number; // seconds
  rank: 'Gold' | 'Silver' | 'Bronze';
  toastMessage: string;
  toastTone: 'gold' | 'blue' | 'warn';
  toastId: number;
  hazardAhead: boolean;
  hazardLane: TrackLane;
  hazardDistance: number;
  whistlePrompt: boolean;
  lapsCompleted: number;
}

export interface SavedRecords {
  bestScore: number;
  bestTime: number | null;
  bestRank: 'Gold' | 'Silver' | 'Bronze' | null;
}

const STORAGE_KEY = 'sodor_express_2009_records_v1';

export function loadRecords(): SavedRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { bestScore: 0, bestTime: null, bestRank: null };
    }
    const parsed = JSON.parse(raw) as Partial<SavedRecords>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestTime: typeof parsed.bestTime === 'number' ? parsed.bestTime : null,
      bestRank:
        parsed.bestRank === 'Gold' ||
        parsed.bestRank === 'Silver' ||
        parsed.bestRank === 'Bronze'
          ? parsed.bestRank
          : null,
    };
  } catch {
    return { bestScore: 0, bestTime: null, bestRank: null };
  }
}

export function saveRecords(records: SavedRecords): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
