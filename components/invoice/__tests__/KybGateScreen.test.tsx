/// <reference types="@testing-library/jest-dom" />
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import arMessages from "@/messages/ar.json";
import ptBRMessages from "@/messages/pt-BR.json";
import type { KycStatus } from "@/store/walletStore";

const { mockKycStatusRef, mockPollerSpy } = vi.hoisted(() => ({
  mockKycStatusRef: { current: "none" as KycStatus },
  mockPollerSpy: vi.fn(),
}));

vi.mock("@/store/walletStore", () => ({
  useWalletKycStatus: () => mockKycStatusRef.current,
}));

vi.mock("@/hooks/useKybStatusPoller", () => ({
  useKybStatusPoller: (opts: unknown) => mockPollerSpy(opts),
}));

vi.mock("@/components/wallet/SynapsKycModal", () => ({
  SynapsKycModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="synaps-kyc-modal">Synaps Modal</div> : null,
}));

import { KybGateScreen } from "../KybGateScreen";

function renderGate(
  options: {
    status?: KycStatus;
    locale?: string;
    messages?: Record<string, unknown>;
    onVerified?: () => void;
    onBack?: () => void;
    onError?: (error: Error) => void;
  } = {}
) {
  const {
    status = "none",
    locale = "en",
    messages = enMessages,
    onVerified = vi.fn(),
    onBack = vi.fn(),
    onError,
  } = options;
  mockKycStatusRef.current = status;

  return {
    onVerified,
    onBack,
    ...render(
      <NextIntlClientProvider
        locale={locale}
        timeZone="UTC"
        messages={messages as any}
        onError={onError}
      >
        <KybGateScreen onVerified={onVerified} onBack={onBack} />
      </NextIntlClientProvider>
    ),
  };
}

describe("KybGateScreen localization and status variants", () => {
  beforeEach(() => {
    mockKycStatusRef.current = "none";
    mockPollerSpy.mockClear();
  });

  it.each([
    ["en", enMessages],
    ["es", esMessages],
    ["ar", arMessages],
    ["pt-BR", ptBRMessages],
  ] as const)("renders localized requirements list and actions in %s", (locale, catalog) => {
    const kyb = catalog.createInvoice.kybGate;
    renderGate({ status: "none", locale, messages: catalog });

    expect(screen.getByRole("heading", { name: kyb.title })).toBeInTheDocument();
    expect(screen.getByText(kyb.subtitleNone)).toBeInTheDocument();
    expect(screen.getByText(kyb.whatYouNeed)).toBeInTheDocument();
    expect(screen.getByText(kyb.needIdDoc)).toBeInTheDocument();
    expect(screen.getByText(kyb.needProofAddress)).toBeInTheDocument();
    expect(screen.getByText(kyb.needTime)).toBeInTheDocument();
    expect(screen.getByTestId("kyb-gate-back")).toHaveTextContent(kyb.backToWizard);
    expect(screen.getByTestId("kyb-gate-cta")).toHaveTextContent(kyb.ctaNone);
    expect(screen.getByText(kyb.complianceNote)).toBeInTheDocument();
  });

  it("translates every createInvoice.kybGate key in Arabic rather than echoing English", () => {
    const enKyb = enMessages.createInvoice.kybGate;
    const arKyb = arMessages.createInvoice.kybGate;

    for (const key of Object.keys(enKyb) as Array<keyof typeof enKyb>) {
      expect(arKyb[key]).toBeTruthy();
      expect(arKyb[key]).not.toBe(enKyb[key]);
    }
  });

  it("uses RTL-friendly logical alignment and mirrored directional icons", () => {
    renderGate({ status: "none", locale: "ar", messages: arMessages });

    const card = screen.getByTestId("kyb-requirements-card");
    expect(card.className).toContain("text-start");
    expect(card.className).not.toContain("text-left");

    const backSvg = screen.getByTestId("kyb-gate-back").querySelector("svg");
    const ctaSvg = screen.getByTestId("kyb-gate-cta").querySelector("svg");
    expect(backSvg?.getAttribute("class")).toContain("rtl:rotate-180");
    expect(ctaSvg?.getAttribute("class")).toContain("rtl:rotate-180");
  });

  it("renders pending state with localized badge, hides requirements and CTA, and enables poller", () => {
    const arKyb = arMessages.createInvoice.kybGate;
    renderGate({ status: "pending", locale: "ar", messages: arMessages });

    expect(screen.getByText(arKyb.subtitlePending)).toBeInTheDocument();
    expect(screen.getByTestId("kyb-pending-badge")).toHaveTextContent(arKyb.ctaPending);
    expect(screen.queryByTestId("kyb-requirements-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kyb-gate-cta")).not.toBeInTheDocument();
    expect(mockPollerSpy).toHaveBeenCalledWith(expect.objectContaining({ enabled: true }));
  });

  it("renders rejected state with localized re-verify CTA and opens Synaps modal", () => {
    const esKyb = esMessages.createInvoice.kybGate;
    const { onBack } = renderGate({ status: "rejected", locale: "es", messages: esMessages });

    expect(screen.getByText(esKyb.subtitleRejected)).toBeInTheDocument();
    expect(screen.getByTestId("kyb-requirements-card")).toBeInTheDocument();
    expect(screen.getByTestId("kyb-gate-cta")).toHaveTextContent(esKyb.ctaRejected);
    expect(screen.queryByTestId("synaps-kyc-modal")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("kyb-gate-cta"));
    expect(screen.getByTestId("synaps-kyc-modal")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("kyb-gate-back"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders null and triggers onVerified idempotently when already verified", () => {
    const onVerified = vi.fn();
    const { rerender } = renderGate({ status: "verified", onVerified });

    expect(screen.queryByTestId("kyb-gate-screen")).not.toBeInTheDocument();
    expect(onVerified).toHaveBeenCalledTimes(1);

    rerender(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        <KybGateScreen onVerified={onVerified} onBack={vi.fn()} />
      </NextIntlClientProvider>
    );
    expect(onVerified).toHaveBeenCalledTimes(1);
  });

  it("reports a typed MISSING_MESSAGE IntlError when createInvoice.kybGate config is missing", () => {
    const errors: Error[] = [];
    renderGate({
      status: "none",
      locale: "en",
      messages: {},
      onError: (err) => errors.push(err),
    });

    expect(errors.length).toBeGreaterThan(0);
    expect((errors[0] as Error & { code?: string }).code).toBe("MISSING_MESSAGE");
  });
});
