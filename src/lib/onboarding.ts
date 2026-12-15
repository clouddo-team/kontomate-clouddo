/** The welcome guide, the getting-started checklist and demo data (onboarding.status, demo.load / demo.clear). */
import { useQueryClient } from "@tanstack/react-query";
import { finance, useFinance } from "@/lib/api";

export const TRACKS = ["bank", "investments", "crypto", "gold_cash", "car", "property", "budget"] as const;
export type Track = (typeof TRACKS)[number];

export interface OnboardingState {
  step?: number;
  tracks?: Track[];
  done?: boolean;
  checklist_hidden?: boolean;
  /** Opened again by hand (Start here, Getting started): the guide shows even when the account is no longer empty. */
  reopened?: boolean;
}

export interface OnboardingStatus {
  demo: { loaded: boolean; can_load: boolean };
  state: OnboardingState;
  /** Nothing of the user's own yet (no bank, platform, transactions, holdings, goals or recurring). */
  empty: boolean;
  checklist: { source: boolean; investment: boolean; goal_or_budget: boolean; assistant: boolean };
}

export const useOnboarding = () => useFinance<OnboardingStatus>("onboarding.status");

/** Saved on the server, so the guide resumes on any device. A failed save only means it starts again there. */
export function saveOnboarding(state: OnboardingState) {
  return finance("settings.set", { key: "onboarding", value: state }).catch(() => undefined);
}

/**
 * Saves the guide's place and puts it into the cached onboarding.status at once, so the dashboard reacts without a
 * refetch and, back from another page, the guide opens at the saved step (not at a stale cached one).
 */
export function useSaveOnboarding() {
  const qc = useQueryClient();
  return (state: OnboardingState) => {
    qc.setQueriesData<OnboardingStatus>(
      { queryKey: ["finance"], predicate: (q) => q.queryKey[2] === "onboarding.status" },
      (old) => (old ? { ...old, state } : old),
    );
    return saveOnboarding(state);
  };
}
