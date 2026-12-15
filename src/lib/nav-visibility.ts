/** The menu follows what the user said they track in the welcome guide (Car and Property only), unless "Show all sections" is on. */
import { useFinance } from "@/lib/api";
import type { Settings } from "@/lib/finance-types";
import type { OnboardingStatus, Track } from "@/lib/onboarding";

/**
 * A menu item tied to a track is hidden when the guide saved tracks (at least one) without it. Never saved or none
 * ticked (the step was skipped) shows everything. Hidden pages stay reachable by URL.
 */
export function navItemVisible(item: { track?: Track }, tracks: Track[] | undefined, showAll: boolean): boolean {
  if (!item.track || showAll || !tracks || tracks.length === 0) return true;
  return tracks.includes(item.track);
}

/** Owner only: the tracks the guide saved and the "Show all sections" setting. Other roles see their whole menu. */
export function useNavFilter(enabled: boolean): (item: { track?: Track }) => boolean {
  const onboarding = useFinance<OnboardingStatus>("onboarding.status", {}, { enabled });
  const settings = useFinance<Settings>("settings.get", {}, { enabled });
  const tracks = onboarding.data?.state?.tracks;
  const showAll = settings.data?.settings?.nav_show_all === true;
  return (item) => navItemVisible(item, tracks, showAll);
}
