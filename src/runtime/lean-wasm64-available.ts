import manifestJson from '../../config/lean4-wasm64-runtime.json';
import {
  parseWasm64AvailabilityManifest,
  type Wasm64AvailabilityManifest,
} from './manifest-schema';

export type { Wasm64AvailabilityManifest };

const parsedManifest = parseWasm64AvailabilityManifest(manifestJson, 'wasm64 可用性清单');

/** 清单里没有资产 = 还没发布；此时切到 wasm64 只会回退 wasm32，绝不伪造数据。 */
export const wasm64Available = (manifest: Wasm64AvailabilityManifest = parsedManifest): boolean =>
  manifest.assets.length > 0;
