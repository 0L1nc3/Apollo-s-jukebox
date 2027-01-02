export interface VolumeProbe {
  volume: number;
}

/**
 * Some browsers (notably iOS/iPadOS Safari) expose HTMLMediaElement.volume but
 * ignore writes to it. Probe a fresh element before showing the volume slider.
 */
export function supportsVolumeControl(
  create: () => VolumeProbe = () => document.createElement('audio'),
): boolean {
  try {
    const probe = create();
    probe.volume = 0.5;
    return Math.abs(probe.volume - 0.5) < 0.01;
  } catch {
    return false;
  }
}
