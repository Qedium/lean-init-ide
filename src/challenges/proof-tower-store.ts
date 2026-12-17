/**
 * 证明爬塔进度持久化：损坏 JSON、未来版本或隐私模式写入失败都安全降级。
 */
import { TOWER_FLOORS } from './proof-tower-floors';
import type { TowerFloorId } from './proof-tower-types';

export const TOWER_PROGRESS_KEY = 'lean-init-ide:proof-tower:v1';

export type TowerProgressData = {
  version: 1;
  cleared: TowerFloorId[];
  verified: TowerFloorId[];
  bestSteps: Partial<Record<TowerFloorId, number>>;
};

const VALID_IDS = new Set<string>(TOWER_FLOORS.map((f) => f.id));
const isFloorId = (value: unknown): value is TowerFloorId =>
  typeof value === 'string' && VALID_IDS.has(value);

const emptyProgress = (): TowerProgressData => ({
  version: 1,
  cleared: [],
  verified: [],
  bestSteps: {},
});

const isProtectedTowerPayload = (raw: string | null): boolean => {
  if (!raw) return false;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return true;
    const version = (parsed as { version?: unknown }).version;
    return typeof version === 'number' && version > 1;
  } catch {
    return true;
  }
};

export class TowerProgressStore {
  private readRaw(): string | null {
    try {
      return localStorage.getItem(TOWER_PROGRESS_KEY);
    } catch {
      return null;
    }
  }

  private parseRaw(raw: string | null): TowerProgressData {
    if (!raw) return emptyProgress();
    try {
      const parsed = JSON.parse(raw) as Partial<TowerProgressData> & { version?: unknown };
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyProgress();
      if (parsed.version !== undefined && parsed.version !== 1) return emptyProgress();
      const cleared = Array.isArray(parsed.cleared)
        ? [...new Set(parsed.cleared.filter(isFloorId))]
        : [];
      const verified = Array.isArray(parsed.verified)
        ? [...new Set(parsed.verified.filter(isFloorId))]
        : [];
      const bestSteps: Partial<Record<TowerFloorId, number>> = {};
      if (
        parsed.bestSteps &&
        typeof parsed.bestSteps === 'object' &&
        !Array.isArray(parsed.bestSteps)
      ) {
        for (const [k, v] of Object.entries(parsed.bestSteps)) {
          if (isFloorId(k) && typeof v === 'number' && Number.isFinite(v) && v >= 1) {
            bestSteps[k] = Math.floor(v);
          }
        }
      }
      return { version: 1, cleared, verified, bestSteps };
    } catch {
      return emptyProgress();
    }
  }

  snapshot(): TowerProgressData {
    return this.parseRaw(this.readRaw());
  }

  private save(data: TowerProgressData): void {
    try {
      localStorage.setItem(TOWER_PROGRESS_KEY, JSON.stringify(data));
    } catch {
      // 隐私模式下忽略写入失败。
    }
  }

  markCleared(floorId: TowerFloorId, steps: number): TowerProgressData {
    const raw = this.readRaw();
    const data = this.parseRaw(raw);
    if (!data.cleared.includes(floorId)) data.cleared.push(floorId);
    const prev = data.bestSteps[floorId];
    if (typeof steps === 'number' && Number.isFinite(steps) && steps >= 1) {
      const cleanSteps = Math.floor(steps);
      data.bestSteps[floorId] = prev === undefined ? cleanSteps : Math.min(prev, cleanSteps);
    }
    if (!isProtectedTowerPayload(raw)) {
      this.save(data);
    }
    return data;
  }

  markVerified(floorId: TowerFloorId): TowerProgressData {
    const raw = this.readRaw();
    const data = this.parseRaw(raw);
    if (!data.cleared.includes(floorId)) data.cleared.push(floorId);
    if (!data.verified.includes(floorId)) data.verified.push(floorId);
    if (!isProtectedTowerPayload(raw)) {
      this.save(data);
    }
    return data;
  }

  firstPendingFloor(): TowerFloorId {
    const data = this.snapshot();
    const pending = TOWER_FLOORS.find((floor) => !data.cleared.includes(floor.id));
    return pending ? pending.id : TOWER_FLOORS[TOWER_FLOORS.length - 1]!.id;
  }

  unlockedCodes(): string[] {
    const clearedSet = new Set(this.snapshot().cleared);
    return TOWER_FLOORS.filter((f) => clearedSet.has(f.id)).map((f) => f.unlocksCode);
  }
}
