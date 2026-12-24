import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  InvoiceMetadataConfigError,
  InvoiceMetadataViewer,
  validateInvoiceMetadataConfig,
} from "../InvoiceMetadataViewer";
import type { Invoice } from "@/types/invoice";
import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import arMessages from "@/messages/ar.json";
import ptBRMessages from "@/messages/pt-BR.json";

const verifyMock = vi.fn<(cid: string, metadata: unknown) => Promise<boolean>>();

vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_ENABLE_MOCK_DATA: false,
    NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    NEXT_PUBLIC_STELLAR_RPC_URL: "https://soroban-testnet.stellar.org",
    NEXT_PUBLIC_STELLAR_HORIZON_URL: "https://horizon-testnet.stellar.org",
    NEXT_PUBLIC_IPFS_GATEWAY: "https://ipfs.io/ipfs",
  },
}));

vi.mock("@/lib/invoiceMetadata", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/invoiceMetadata")>("@/lib/invoiceMetadata");
  return {
    ...actual,
    verifyMetadataIntegrity: (cid: string, metadata: unknown) => verifyMock(cid, metadata),
  };
});

function buildInvoice(overrides: Partial<Invoice> = {}): Invoice {
  const base: Invoice = {
    id: "inv-1385",
    tokenId: "TOK-1385",
    contractAddress: "CB23ContractAddrStellarTestnet00001",
    ipfsCid: "QmValidCid1234567890abcdefghijklmnopqrstuv",
    txHash: "a1b2c3d4e5f60718293a4b5c6d7e8f901234567890abcdef1234567890abcdef",
    metadata: {
      invoiceNumber: "INV-2026-1385",
      issuerName: "Kora Agro Exports",
      issuerAddress: "GISSUERADDRESS0000000000000000000000000000000000000001",
      debtorName: "Sao Paulo Retail Group",
      debtorAddress: "Av. Paulista 1000, Sao Paulo, SP",
      amount: 25000,
      currency: "USDC",
      issueDate: "2026-06-01T00:00:00.000Z",
      dueDate: "2026-08-01T00:00:00.000Z",
      description: "Cross-border coffee shipment Q3",
      jurisdiction: "US",
      category: "agriculture",
      documentHash: "QmDocCid12345",
      documentUrl: "https://ipfs.io/ipfs/QmDocCid12345",
      metadataVersion: "1.0",
    },
    terms: {
      discountRate: 0.05,
      apr: 12.5,
      financingAmount: 23750,
      minInvestment: 500,
      maxInvestment: 23750,
      tenor: 60,
      repaymentDate: "2026-08-01T00:00:00.000Z",
    },
    funding: {
      totalRaised: 10000,
      targetAmount: 23750,
      fundingProgress: 0.42,
      investorCount: 3,
      remainingCapacity: 13750,
    },
    riskTier: "A",
    riskScore: 88,
    debtorPrivacy: "full",
    status: "listed",
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-02T12:00:00.000Z",
    ownerAddress: "GISSUERADDRESS0000000000000000000000000000000000000001",
  };
  return { ...base, ...overrides } as Invoice;
}

function renderViewer(
  invoice: Invoice,
  options: {
    locale?: string;
    messages?: typeof enMessages;
    isFunded?: boolean;
  } = {}
) {
  const { locale = "en", messages = enMessages, isFunded = false } = options;
  return render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages}>
      <InvoiceMetadataViewer invoice={invoice} isFunded={isFunded} />
    </NextIntlClientProvider>
  );
}

describe("InvoiceMetadataViewer", () => {
  beforeEach(() => {
    verifyMock.mockReset();
    verifyMock.mockResolvedValue(true);
  });

  it("renders localized English labels, verified banner, schema badge, and fallbacks", async () => {
    const inv = buildInvoice({
      txHash: undefined,
      metadata: {
        ...buildInvoice().metadata,
        description: "",
      },
    });
    renderViewer(inv);

    await waitFor(() => {
      expect(screen.getByText("Metadata Verified")).toBeInTheDocument();
    });
    expect(screen.getByText("Authentic")).toBeInTheDocument();
    expect(screen.getByText("On-Chain Ledger Records")).toBeInTheDocument();
    expect(screen.getByText("IPFS Content Metadata")).toBeInTheDocument();
    expect(screen.getByText("Detailed Information")).toBeInTheDocument();
    expect(screen.getByText("Schema v1.0")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("No description provided.")).toBeInTheDocument();
  });

  it("renders full pt-BR translations with no hardcoded English labels", async () => {
    const inv = buildInvoice({
      txHash: undefined,
      debtorPrivacy: "anonymized",
      metadata: {
        ...buildInvoice().metadata,
        description: "",
        metadataVersion: "legacy",
      },
    });
    renderViewer(inv, {
      locale: "pt-BR",
      messages: ptBRMessages as unknown as typeof enMessages,
    });

    await waitFor(() => {
      expect(screen.getByText("Metadados verificados")).toBeInTheDocument();
    });
    expect(screen.getByText("Autêntico")).toBeInTheDocument();
    expect(screen.getByText("Registros do razão on-chain")).toBeInTheDocument();
    expect(screen.getByText("Metadados de conteúdo IPFS")).toBeInTheDocument();
    expect(screen.getByText("Esquema legado")).toBeInTheDocument();
    expect(screen.getByText("Informações detalhadas")).toBeInTheDocument();
    expect(screen.getByText("Pendente")).toBeInTheDocument();
    expect(screen.getByText("Identidade oculta")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma descrição fornecida.")).toBeInTheDocument();
    expect(screen.getByText("Fatura #")).toBeInTheDocument();
    expect(screen.getByText("Moeda")).toBeInTheDocument();
    expect(screen.getByText("Emissor")).toBeInTheDocument();
    expect(screen.getByText("Devedor")).toBeInTheDocument();
    expect(screen.getByText("Ver JSON bruto dos metadados")).toBeInTheDocument();
    expect(screen.queryByText("On-Chain Ledger Records")).not.toBeInTheDocument();
    expect(screen.queryByText("IPFS Content Metadata")).not.toBeInTheDocument();
  });

  it("applies dir=rtl for Arabic while preserving dir=ltr on raw JSON and technical identifiers", async () => {
    const { container } = renderViewer(buildInvoice(), {
      locale: "ar",
      messages: arMessages as unknown as typeof enMessages,
    });

    await waitFor(() => {
      expect(screen.getByText(arMessages.invoiceDetail.metadata.verifiedLabel)).toBeInTheDocument();
    });
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute("dir", "rtl");

    const toggle = screen.getByRole("button", {
      name: arMessages.invoiceDetail.metadata.viewRawJson,
    });
    fireEvent.click(toggle);
    const pre = screen.getByLabelText(arMessages.invoiceDetail.metadata.rawJsonAriaLabel);
    expect(pre).toHaveAttribute("dir", "ltr");
  });

  it("renders Spanish (es) warning state when IPFS dependency is degraded or throws", async () => {
    verifyMock.mockRejectedValueOnce(new Error("IPFS gateway paused"));
    renderViewer(buildInvoice(), {
      locale: "es",
      messages: esMessages as unknown as typeof enMessages,
    });

    await waitFor(() => {
      expect(screen.getByText(esMessages.invoiceDetail.metadata.warningLabel)).toBeInTheDocument();
    });
    expect(screen.getByText(esMessages.invoiceDetail.metadata.badgeUnverified)).toBeInTheDocument();
  });

  it("fails closed with typed InvoiceMetadataConfigError and localized alert on missing or empty metadata", () => {
    expect(() => validateInvoiceMetadataConfig(null)).toThrowError(InvoiceMetadataConfigError);
    try {
      validateInvoiceMetadataConfig({ ...buildInvoice(), metadata: {} as Invoice["metadata"] });
      expect.unreachable("expected EMPTY_METADATA");
    } catch (err) {
      expect(err).toBeInstanceOf(InvoiceMetadataConfigError);
      expect((err as InvoiceMetadataConfigError).code).toBe("EMPTY_METADATA");
    }

    renderViewer(
      { ...buildInvoice(), metadata: {} as Invoice["metadata"] },
      { locale: "pt-BR", messages: ptBRMessages as unknown as typeof enMessages }
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(ptBRMessages.invoiceDetail.metadata.emptyConfigTitle);
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it("redacts anonymized debtor PII in raw JSON, reveals post-fund, and keeps identical re-renders idempotent", async () => {
    const anon = buildInvoice({ debtorPrivacy: "anonymized" });
    const { rerender } = render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        <InvoiceMetadataViewer invoice={anon} isFunded={false} />
      </NextIntlClientProvider>
    );

    await waitFor(() => expect(verifyMock).toHaveBeenCalledTimes(1));

    // Re-render with cloned metadata object — verification must not re-run
    rerender(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        <InvoiceMetadataViewer
          invoice={{ ...anon, metadata: { ...anon.metadata } }}
          isFunded={false}
        />
      </NextIntlClientProvider>
    );
    expect(verifyMock).toHaveBeenCalledTimes(1);

    const toggle = screen.getByRole("button", { name: "View Raw Metadata JSON" });
    fireEvent.click(toggle);
    const pre = screen.getByLabelText("Raw invoice metadata JSON");
    expect(pre.textContent).not.toContain("Sao Paulo Retail Group");
    expect(pre.textContent).not.toContain("Av. Paulista 1000");

    // Post-fund reveal exposes debtor name
    rerender(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
        <InvoiceMetadataViewer invoice={anon} isFunded={true} />
      </NextIntlClientProvider>
    );
    expect(screen.getByLabelText("Raw invoice metadata JSON").textContent).toContain(
      "Sao Paulo Retail Group"
    );
  });

  it("renders unknown metadata field keys and values safely as plain text", async () => {
    const inv = buildInvoice({
      metadata: {
        ...buildInvoice().metadata,
        purchaseOrderRef: "PO-2026-881",
        "<img src=x onerror=alert(1)>": "<b>custom-note</b>",
      } as Invoice["metadata"],
    });
    renderViewer(inv);

    await waitFor(() => {
      expect(screen.getByText("Metadata Verified")).toBeInTheDocument();
    });
    const section = screen.getByTestId("unknown-metadata-fields");
    expect(section).toHaveTextContent("Additional Metadata Fields");
    expect(section).toHaveTextContent("purchaseOrderRef");
    expect(section).toHaveTextContent("PO-2026-881");
    expect(section).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(section.querySelector("img")).toBeNull();
  });
});
