import { getSettings, updateSetting } from '../db/repositories';

let seenCache: boolean | null = null;

export async function loadInitialOnboardingState(): Promise<boolean> {
  const settings = await getSettings();
  seenCache = settings.hasSeenOnboarding;
  return seenCache;
}

export function hasOnboardingBeenSeen(): boolean {
  return seenCache ?? true;
}

export async function markOnboardingCompleted(): Promise<void> {
  seenCache = true;
  await updateSetting('has_seen_onboarding', 'true');
}
