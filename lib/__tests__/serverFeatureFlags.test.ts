/**
 * Server-side feature flag tests — Issues #1000 / #1002
 *
 * Comprehensive tests proving that lib/serverFeatureFlags.ts reads from the
 * same NEXT_PUBLIC_ENABLE_* env vars as FEATURE_FLAG_ENV_MAP in lib/featureFlags.ts.
 * Tests also verify that the semantics match (only "true" enables most flags,
 * "onboarding-tour" defaults to true).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FEATURE_FLAGS,
  FEATURE_FLAG_ENV_MAP,
} from "@/lib/featureFlags";
import {
  isFlagEnabledOnServer,
  isSecondaryMarketEnabledOnServer,
  isMockDataEnabledOnServer,
  isDevtoolsEnabledOnServer,
  isComparisonEnabledOnServer,
  isOnboardingTourEnabledOnServer,
  isBatchActionsEnabledOnServer,
  isKybMintGateEnabledOnServer,
  isCategoryTaxonomyPreviewEnabledOnServer,
  isTestComponentsEnabledOnServer,
  isHwWalletSigningEnabledOnServer,
  isPwaInstallAnalyticsEnabledOnServer,
  __testExports,
} from "@/lib/serverFeatureFlags";

describe("serverFeatureFlags — env var parity with FEATURE_FLAG_ENV_MAP", () => {
  beforeEach(() => {
    // Clear all NEXT_PUBLIC_ENABLE_* vars before each test
    for (const envVar of Object.values(FEATURE_FLAG_ENV_MAP)) {
      vi.stubEnv(envVar, undefined);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("isFlagEnabledOnServer — exhaustive flag coverage", () => {
    it("covers every flag in FEATURE_FLAGS with a reader", () => {
      const { FEATURE_FLAG_READERS } = __testExports;
      for (const flag of FEATURE_FLAGS) {
        expect(FEATURE_FLAG_READERS).toHaveProperty(flag);
        expect(typeof FEATURE_FLAG_READERS[flag as keyof typeof FEATURE_FLAG_READERS]).toBe(
          "function"
        );
      }
    });

    it("throws for unknown flags", () => {
      expect(() => isFlagEnabledOnServer("unknown-flag" as any)).toThrow(
        /Unknown feature flag/
      );
    });

    it("reads env vars from FEATURE_FLAG_ENV_MAP for each flag", () => {
      for (const [flag, envVar] of Object.entries(FEATURE_FLAG_ENV_MAP)) {
        // Test: env var set to "true" enables the flag
        vi.stubEnv(envVar, "true");
        const result = isFlagEnabledOnServer(flag as any);
        expect(result).toBe(
          true,
          `flag "${flag}" (env ${envVar}) should be enabled when set to "true"`
        );

        // Test: env var set to other values disables the flag (except onboarding-tour)
        vi.stubEnv(envVar, "false");
        const disabledResult = isFlagEnabledOnServer(flag as any);
        const shouldBeDisabled = flag !== "onboarding-tour";
        expect(disabledResult).toBe(
          !shouldBeDisabled,
          `flag "${flag}" should be ${shouldBeDisabled ? "disabled" : "enabled"} when set to "false"`
        );
      }
    });
  });

  describe("special semantics — onboarding-tour defaults to true", () => {
    it("returns true when NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR is not set", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", undefined);
      expect(isOnboardingTourEnabledOnServer()).toBe(true);
    });

    it("returns true when NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR is set to 'true'", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", "true");
      expect(isOnboardingTourEnabledOnServer()).toBe(true);
    });

    it("returns false only when explicitly set to 'false'", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", "false");
      expect(isOnboardingTourEnabledOnServer()).toBe(false);
    });

    it("returns true for any other value (not 'false')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", "enabled");
      expect(isOnboardingTourEnabledOnServer()).toBe(true);

      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", "1");
      expect(isOnboardingTourEnabledOnServer()).toBe(true);
    });
  });

  describe("standard semantics — only 'true' enables the flag", () => {
    it.each([
      "mock-data",
      "devtools",
      "comparison",
      "batch-actions",
      "kyb-mint-gate",
      "secondary-market",
      "category-taxonomy-preview",
      "test-components",
      "hw-wallet-signing",
      "pwa-install-analytics",
    ])("requires exact 'true' for %s", (flag) => {
      const envVar = FEATURE_FLAG_ENV_MAP[flag as any];

      // Test: exact "true" enables
      vi.stubEnv(envVar, "true");
      expect(isFlagEnabledOnServer(flag as any)).toBe(true);

      // Test: any other value disables
      const otherValues = ["false", "1", "yes", "True", "TRUE", "", "0", "no"];
      for (const value of otherValues) {
        vi.stubEnv(envVar, value);
        expect(isFlagEnabledOnServer(flag as any)).toBe(
          false,
          `flag "${flag}" should be disabled when env is "${value}"`
        );
      }

      // Test: undefined disables
      vi.stubEnv(envVar, undefined);
      expect(isFlagEnabledOnServer(flag as any)).toBe(false);
    });
  });

  describe("specific flag reader functions", () => {
    it("isSecondaryMarketEnabledOnServer matches isFlagEnabledOnServer('secondary-market')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_SECONDARY_MARKET", "true");
      expect(isSecondaryMarketEnabledOnServer()).toBe(
        isFlagEnabledOnServer("secondary-market")
      );

      vi.stubEnv("NEXT_PUBLIC_ENABLE_SECONDARY_MARKET", "false");
      expect(isSecondaryMarketEnabledOnServer()).toBe(
        isFlagEnabledOnServer("secondary-market")
      );
    });

    it("isMockDataEnabledOnServer matches isFlagEnabledOnServer('mock-data')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_DATA", "true");
      expect(isMockDataEnabledOnServer()).toBe(isFlagEnabledOnServer("mock-data"));

      vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_DATA", "false");
      expect(isMockDataEnabledOnServer()).toBe(isFlagEnabledOnServer("mock-data"));
    });

    it("isDevtoolsEnabledOnServer matches isFlagEnabledOnServer('devtools')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_DEVTOOLS", "true");
      expect(isDevtoolsEnabledOnServer()).toBe(isFlagEnabledOnServer("devtools"));

      vi.stubEnv("NEXT_PUBLIC_ENABLE_DEVTOOLS", "false");
      expect(isDevtoolsEnabledOnServer()).toBe(isFlagEnabledOnServer("devtools"));
    });

    it("isComparisonEnabledOnServer matches isFlagEnabledOnServer('comparison')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_COMPARISON", "true");
      expect(isComparisonEnabledOnServer()).toBe(isFlagEnabledOnServer("comparison"));

      vi.stubEnv("NEXT_PUBLIC_ENABLE_COMPARISON", "false");
      expect(isComparisonEnabledOnServer()).toBe(isFlagEnabledOnServer("comparison"));
    });

    it("isOnboardingTourEnabledOnServer matches isFlagEnabledOnServer('onboarding-tour')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", "false");
      expect(isOnboardingTourEnabledOnServer()).toBe(
        isFlagEnabledOnServer("onboarding-tour")
      );

      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", "true");
      expect(isOnboardingTourEnabledOnServer()).toBe(
        isFlagEnabledOnServer("onboarding-tour")
      );

      vi.stubEnv("NEXT_PUBLIC_ENABLE_ONBOARDING_TOUR", undefined);
      expect(isOnboardingTourEnabledOnServer()).toBe(
        isFlagEnabledOnServer("onboarding-tour")
      );
    });

    it("isBatchActionsEnabledOnServer matches isFlagEnabledOnServer('batch-actions')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_BATCH_ACTIONS", "true");
      expect(isBatchActionsEnabledOnServer()).toBe(isFlagEnabledOnServer("batch-actions"));

      vi.stubEnv("NEXT_PUBLIC_ENABLE_BATCH_ACTIONS", "false");
      expect(isBatchActionsEnabledOnServer()).toBe(isFlagEnabledOnServer("batch-actions"));
    });

    it("isKybMintGateEnabledOnServer matches isFlagEnabledOnServer('kyb-mint-gate')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_KYB_MINT_GATE", "true");
      expect(isKybMintGateEnabledOnServer()).toBe(isFlagEnabledOnServer("kyb-mint-gate"));

      vi.stubEnv("NEXT_PUBLIC_ENABLE_KYB_MINT_GATE", "false");
      expect(isKybMintGateEnabledOnServer()).toBe(isFlagEnabledOnServer("kyb-mint-gate"));
    });

    it("isCategoryTaxonomyPreviewEnabledOnServer matches isFlagEnabledOnServer('category-taxonomy-preview')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_CATEGORY_TAXONOMY_PREVIEW", "true");
      expect(isCategoryTaxonomyPreviewEnabledOnServer()).toBe(
        isFlagEnabledOnServer("category-taxonomy-preview")
      );

      vi.stubEnv("NEXT_PUBLIC_ENABLE_CATEGORY_TAXONOMY_PREVIEW", "false");
      expect(isCategoryTaxonomyPreviewEnabledOnServer()).toBe(
        isFlagEnabledOnServer("category-taxonomy-preview")
      );
    });

    it("isTestComponentsEnabledOnServer matches isFlagEnabledOnServer('test-components')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_TEST_COMPONENTS", "true");
      expect(isTestComponentsEnabledOnServer()).toBe(isFlagEnabledOnServer("test-components"));

      vi.stubEnv("NEXT_PUBLIC_ENABLE_TEST_COMPONENTS", "false");
      expect(isTestComponentsEnabledOnServer()).toBe(isFlagEnabledOnServer("test-components"));
    });

    it("isHwWalletSigningEnabledOnServer matches isFlagEnabledOnServer('hw-wallet-signing')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_HW_WALLET_SIGNING", "true");
      expect(isHwWalletSigningEnabledOnServer()).toBe(
        isFlagEnabledOnServer("hw-wallet-signing")
      );

      vi.stubEnv("NEXT_PUBLIC_ENABLE_HW_WALLET_SIGNING", "false");
      expect(isHwWalletSigningEnabledOnServer()).toBe(
        isFlagEnabledOnServer("hw-wallet-signing")
      );
    });

    it("isPwaInstallAnalyticsEnabledOnServer matches isFlagEnabledOnServer('pwa-install-analytics')", () => {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_PWA_INSTALL_ANALYTICS", "true");
      expect(isPwaInstallAnalyticsEnabledOnServer()).toBe(
        isFlagEnabledOnServer("pwa-install-analytics")
      );

      vi.stubEnv("NEXT_PUBLIC_ENABLE_PWA_INSTALL_ANALYTICS", "false");
      expect(isPwaInstallAnalyticsEnabledOnServer()).toBe(
        isFlagEnabledOnServer("pwa-install-analytics")
      );
    });
  });

  describe("semantics parity with lib/featureFlags.ts", () => {
    it("disables all flags when no env vars are set", () => {
      for (const flag of FEATURE_FLAGS) {
        const result = isFlagEnabledOnServer(flag);
        const expected = flag === "onboarding-tour"; // only onboarding-tour defaults to true
        expect(result).toBe(
          expected,
          `flag "${flag}" should ${expected ? "be" : "not be"} enabled when env is undefined`
        );
      }
    });

    it("respects the same case-sensitive 'true' rule as readEnvFlag", () => {
      // Set mock-data to "True" (not "true")
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_DATA", "True");
      expect(isMockDataEnabledOnServer()).toBe(false);

      // Set to "true" (lowercase)
      vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_DATA", "true");
      expect(isMockDataEnabledOnServer()).toBe(true);
    });
  });

  describe("error handling", () => {
    it("does not throw for missing env vars (they just default to disabled/true)", () => {
      // This should not throw
      expect(() => {
        for (const flag of FEATURE_FLAGS) {
          isFlagEnabledOnServer(flag);
        }
      }).not.toThrow();
    });
  });
});
