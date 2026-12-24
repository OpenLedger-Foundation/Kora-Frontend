"use client";

/**
 * KybGateScreen — Issue #489
 *
 * Interstitial screen rendered when the user tries to advance past step 2
 * (Financing Terms → Upload & Review) but their `kycStatus` is not `"verified"`.
 *
 * Status-specific messaging:
 *  - "none"     → Start Verification CTA → opens SynapsKycModal
 *  - "pending"  → In-review indicator + polling spinner
 *  - "rejected" → Re-verify CTA → reopens SynapsKycModal
 *
 * Once the status transitions to "verified" (either immediately or via the
 * `useKybStatusPoller` hook), `onVerified` is called and the wizard advances.
 */

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { ShieldAlert, Shield, Loader2, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SynapsKycModal } from "@/components/wallet/SynapsKycModal";
import { useWalletKycStatus } from "@/store/walletStore";
import { useKybStatusPoller } from "@/hooks/useKybStatusPoller";
import { cn } from "@/lib/utils";

interface KybGateScreenProps {
  /** Called when the user's kycStatus successfully transitions to "verified". */
  onVerified: () => void;
  /** Called when the user wants to go back to step 1. */
  onBack: () => void;
}

export function KybGateScreen({ onVerified, onBack }: KybGateScreenProps) {
  const t = useTranslations("createInvoice.kybGate");
  const kycStatus = useWalletKycStatus();
  const [modalOpen, setModalOpen] = useState(false);

  // Poll while pending so we auto-advance as soon as verification completes.
  useKybStatusPoller({
    enabled: kycStatus === "pending",
    onVerified,
  });

  // If status became "verified", trigger parent callback in an effect.
  useEffect(() => {
    if (kycStatus === "verified") {
      onVerified();
    }
  }, [kycStatus, onVerified]);

  if (kycStatus === "verified") {
    return null;
  }

  const isNone = kycStatus === "none";
  const isPending = kycStatus === "pending";
  const isRejected = kycStatus === "rejected";

  return (
    <>
      <motion.div
        key="kyb-gate"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16 }}
        transition={{ type: "spring", stiffness: 100, damping: 15 }}
        className="relative w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/60 p-8 text-center backdrop-blur-md"
        data-testid="kyb-gate-screen"
      >
        {/* Ambient glow */}
        <div className="bg-kora-500/8 pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-48 w-48 rounded-full bg-amber-500/5 blur-3xl" />

        {/* Icon */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, type: "spring", stiffness: 120 }}
          className={cn(
            "mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full border",
            isNone && "border-zinc-700 bg-zinc-900 text-zinc-400",
            isPending && "border-amber-500/30 bg-amber-500/10 text-amber-400",
            isRejected && "border-destructive/30 bg-destructive/10 text-destructive"
          )}
        >
          {isPending ? (
            <Loader2 className="h-10 w-10 animate-spin" aria-hidden="true" />
          ) : isRejected ? (
            <ShieldAlert className="h-10 w-10" aria-hidden="true" />
          ) : (
            <Shield className="h-10 w-10" aria-hidden="true" />
          )}
        </motion.div>

        {/* Heading */}
        <h2 className="text-2xl font-extrabold tracking-tight text-zinc-100">{t("title")}</h2>

        {/* Status-specific subtitle */}
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-zinc-400">
          {isNone && t("subtitleNone")}
          {isPending && t("subtitlePending")}
          {isRejected && t("subtitleRejected")}
        </p>

        {/* Status badge */}
        {isPending && (
          <div
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-400"
            aria-live="polite"
            data-testid="kyb-pending-badge"
          >
            <span
              className="h-1.5 w-1.5 animate-ping rounded-full bg-amber-400"
              aria-hidden="true"
            />
            {t("ctaPending")}
          </div>
        )}

        {/* Info card */}
        {!isPending && (
          <div
            className="mt-6 space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-5 text-start"
            data-testid="kyb-requirements-card"
          >
            <p className="text-xs font-semibold text-zinc-300">{t("whatYouNeed")}</p>
            <ul className="list-inside list-disc space-y-1.5 text-xs text-zinc-400">
              <li>{t("needIdDoc")}</li>
              <li>{t("needProofAddress")}</li>
              <li>{t("needTime")}</li>
            </ul>
          </div>
        )}

        {/* Actions */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            className="flex items-center gap-1.5"
            data-testid="kyb-gate-back"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t("backToWizard")}
          </Button>

          {(isNone || isRejected) && (
            <Button
              type="button"
              onClick={() => setModalOpen(true)}
              className="flex items-center gap-1.5 bg-primary text-primary-foreground shadow-lg shadow-primary/15 hover:bg-primary/90"
              data-testid="kyb-gate-cta"
            >
              {isRejected ? t("ctaRejected") : t("ctaNone")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Button>
          )}
        </div>

        {/* Compliance footnote */}
        <p className="mx-auto mt-6 max-w-xs text-[11px] leading-relaxed text-zinc-400">
          {t("complianceNote")}
        </p>
      </motion.div>

      <SynapsKycModal open={modalOpen} onOpenChange={setModalOpen} />
    </>
  );
}
