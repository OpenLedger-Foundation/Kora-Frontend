/**
 * Server-side feature flag reads — Issues #1000 / #1002
 *
 * `lib/featureFlags.ts` imports React (`useSyncExternalStore`) for its hooks,
 * so it must not be pulled into server layouts or route handlers. These
 * helpers read the same `NEXT_PUBLIC_ENABLE_*` env vars as `FEATURE_FLAG_ENV_MAP`
 * with the same semantics (only the literal string `"true"` enables a flag).
 *
 * Runtime overrides from the dev Feature Flags panel live in localStorage and
 * are never visible here — server output (metadata, sitemap) follows env only.
 *
 * Tests in `lib/__tests__/serverFeatureFlags.test.ts` prove that every server
 * helper reads from the same env var that `FEATURE_FLAG_ENV_MAP` defines.
 */

import type { FeatureFlag } from "@/lib/featureFlags";
import { FEATURE_FLAG_ENV_MAP } from "@/lib/featureFlags";

/**
 * Maps each feature flag to its read function.
 * Used for exhaustive testing: ensures every flag has a corresponding server reader.
 */
const FEATURE_FLAG_READERS: Record<
  FeatureFlag,
  () => boolean
> = {
  "mock-data": () => process.env.NEXT_PUBLIC_ENABLE_MOCK_DATA === "true",
  "devtools": () => process.env.NEXT_PUBLIC_ENABLE_DEVTOOLS === "true",
  "comparison": () => process.env.NEXT_PUBLIC_ENABLE_COMPARISON === "true",
  "onboarding-tour": () => process.env.NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR !== "false",
  "batch-actions": () => process.env.NEXT_PUBLIC_ENABLE_BATCH_ACTIONS === "true",
  "kyb-mint-gate": () => process.env.NEXT_PUBLIC_ENABLE_KYB_MINT_GATE === "true",
  "secondary-market": () =>
    process.env.NEXT_PUBLIC_ENABLE_SECONDARY_MARKET === "true",
  "category-taxonomy-preview": () =>
    process.env.NEXT_PUBLIC_ENABLE_CATEGORY_TAXONOMY_PREVIEW === "true",
  "test-components": () =>
    process.env.NEXT_PUBLIC_ENABLE_TEST_COMPONENTS === "true",
  "hw-wallet-signing": () =>
    process.env.NEXT_PUBLIC_ENABLE_HW_WALLET_SIGNING === "true",
  "pwa-install-analytics": () =>
    process.env.NEXT_PUBLIC_ENABLE_PWA_INSTALL_ANALYTICS === "true",
};

/**
 * Returns whether a feature flag is enabled on the server.
 * Reads from the corresponding NEXT_PUBLIC_ENABLE_* env var.
 * Only the literal string `"true"` (case-sensitive) enables most flags.
 * The `onboarding-tour` flag defaults to true (enabled unless explicitly set to `"false"`).
 *
 * This is the universal server-side flag reader. For type safety when checking
 * a specific flag, prefer the specific helpers (e.g. `isSecondaryMarketEnabledOnServer`)
 * which the compiler can track. Use this function for loops or dynamic flag names.
 *
 * @param flag The feature flag name (must be in FEATURE_FLAG_ENV_MAP)
 * @returns Whether the flag is enabled
 * @throws If the flag is not recognized
 */
export function isFlagEnabledOnServer(flag: FeatureFlag): boolean {
  const reader = FEATURE_FLAG_READERS[flag];
  if (!reader) {
    throw new Error(`Unknown feature flag: ${flag}`);
  }
  return reader();
}

/** Mirrors `FLAG_ENV_MAP["secondary-market"]` in `lib/featureFlags.ts`. */
export function isSecondaryMarketEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("secondary-market");
}

/** Mirrors `FLAG_ENV_MAP["mock-data"]` in `lib/featureFlags.ts`. */
export function isMockDataEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("mock-data");
}

/** Mirrors `FLAG_ENV_MAP["devtools"]` in `lib/featureFlags.ts`. */
export function isDevtoolsEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("devtools");
}

/** Mirrors `FLAG_ENV_MAP["comparison"]` in `lib/featureFlags.ts`. */
export function isComparisonEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("comparison");
}

/** Mirrors `FLAG_ENV_MAP["onboarding-tour"]` in `lib/featureFlags.ts`. */
export function isOnboardingTourEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("onboarding-tour");
}

/** Mirrors `FLAG_ENV_MAP["batch-actions"]` in `lib/featureFlags.ts`. */
export function isBatchActionsEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("batch-actions");
}

/** Mirrors `FLAG_ENV_MAP["kyb-mint-gate"]` in `lib/featureFlags.ts`. */
export function isKybMintGateEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("kyb-mint-gate");
}

/** Mirrors `FLAG_ENV_MAP["category-taxonomy-preview"]` in `lib/featureFlags.ts`. */
export function isCategoryTaxonomyPreviewEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("category-taxonomy-preview");
}

/** Mirrors `FLAG_ENV_MAP["test-components"]` in `lib/featureFlags.ts`. */
export function isTestComponentsEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("test-components");
}

/** Mirrors `FLAG_ENV_MAP["hw-wallet-signing"]` in `lib/featureFlags.ts`. */
export function isHwWalletSigningEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("hw-wallet-signing");
}

/** Mirrors `FLAG_ENV_MAP["pwa-install-analytics"]` in `lib/featureFlags.ts`. */
export function isPwaInstallAnalyticsEnabledOnServer(): boolean {
  return isFlagEnabledOnServer("pwa-install-analytics");
}

/**
 * Export the readers for testing. This allows tests to validate that
 * every flag in FEATURE_FLAG_ENV_MAP has a corresponding reader without
 * exporting internal implementation details.
 */
export const __testExports = {
  FEATURE_FLAG_READERS,
};
