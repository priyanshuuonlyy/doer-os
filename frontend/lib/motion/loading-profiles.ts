export const loadingProfiles = {
  short: {
    rocketDurationMs: 900,
    particleCount: 60,
    exhaustIntensity: 0.7,
  },
  medium: {
    rocketDurationMs: 1800,
    particleCount: 140,
    exhaustIntensity: 1,
  },
  long: {
    rocketDurationMs: 3200,
    particleCount: 220,
    exhaustIntensity: 1.3,
  },
} as const;

export type LoadingProfile = keyof typeof loadingProfiles;

export function pickLoadingProfile(durationMs: number): LoadingProfile {
  if (durationMs <= 1200) {
    return 'short';
  }

  if (durationMs <= 2600) {
    return 'medium';
  }

  return 'long';
}
