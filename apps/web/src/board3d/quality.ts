/**
 * How good the 3D picture is. Low (phones, small machines): no real shadows, fewer pixels.
 * High: shadows and full sharpness. "auto" chooses from the device.
 */
import type { Quality3d } from '../settings';

export interface Quality {
  level: 'low' | 'high';
  shadows: boolean;
  /** Most device pixels per CSS pixel to draw. */
  dpr: number;
}

export interface DeviceInfo {
  cores: number;
  coarsePointer: boolean;
  screenWidth: number;
}

const LOW: Quality = { level: 'low', shadows: false, dpr: 1.5 };
const HIGH: Quality = { level: 'high', shadows: true, dpr: 2 };

export function resolveQuality(setting: Quality3d, device: DeviceInfo): Quality {
  if (setting === 'low') return LOW;
  if (setting === 'high') return HIGH;
  const phone = device.coarsePointer && device.screenWidth < 900;
  return phone || device.cores <= 4 ? LOW : HIGH;
}

export function thisDevice(): DeviceInfo {
  return {
    cores: navigator.hardwareConcurrency || 4,
    coarsePointer: window.matchMedia?.('(pointer: coarse)').matches ?? false,
    screenWidth: Math.min(window.screen?.width ?? window.innerWidth, window.innerWidth),
  };
}
