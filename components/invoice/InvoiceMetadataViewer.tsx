"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  Hash,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Tag,
  User,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { format } from "date-fns";
import {
  METADATA_VERSION,
  metadataVersionBadge,
  verifyMetadataIntegrity,
} from "@/lib/invoiceMetadata";
import { isRTL } from "@/i18n/config";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/ui/CopyButton";
import { cn } from "@/lib/utils";
import type { Invoice } from "@/types/invoice";
import { safeIpfsUrl, safeStellarTxUrl } from "@/lib/security";
import {
  getEffectiveDebtorPrivacy,
  getMaskedDebtorAddress,
  getMaskedDebtorName,
} from "@/lib/debtorPrivacy";

export type InvoiceMetadataConfigErrorCode = "MISSING_INVOICE" | "EMPTY_METADATA";

export class InvoiceMetadataConfigError extends Error {
  readonly code: InvoiceMetadataConfigErrorCode;

  constructor(code: InvoiceMetadataConfigErrorCode, message: string) {
    super(message);
    this.name = "InvoiceMetadataConfigError";
    this.code = code;
  }
}

export function validateInvoiceMetadataConfig(invoice: Invoice | null | undefined): Invoice {
  if (!invoice || typeof invoice !== "object") {
    throw new InvoiceMetadataConfigError("MISSING_INVOICE", "Invoice configuration is missing.");
  }
  const rawMeta = (invoice as { metadata?: unknown }).metadata;
  if (
    !rawMeta ||
    typeof rawMeta !== "object" ||
    Array.isArray(rawMeta) ||
    Object.keys(rawMeta).length === 0
  ) {
    throw new InvoiceMetadataConfigError(
      "EMPTY_METADATA",
      "Invoice metadata object is empty or invalid."
    );
  }
  return invoice;
}

const KNOWN_METADATA_KEYS = new Set([
  "invoiceNumber",
  "issuerName",
  "issuerAddress",
  "debtorName",
  "debtorAddress",
  "amount",
  "currency",
  "issueDate",
  "dueDate",
  "description",
  "jurisdiction",
  "category",
  "documentHash",
  "documentUrl",
  "image",
  "metadataVersion",
]);

const UNSAFE_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function serializeMetadataKey(meta: unknown): string {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return "";
  const record = meta as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  return JSON.stringify(sortedKeys.map((k) => [k, record[k]]));
}

function formatUnknownFieldValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return "—";
  }
}

interface MetadataFieldProps {
  label: string;
  value: string;
  copyText?: string;
  isLink?: boolean;
  linkUrl?: string;
  isSensitive?: boolean;
  identityHiddenLabel: string;
  ltrValue?: boolean;
}

function MetadataField({
  label,
  value,
  copyText,
  isLink,
  linkUrl,
  isSensitive = false,
  identityHiddenLabel,
  ltrValue = false,
}: MetadataFieldProps) {
  const displayValue = isSensitive ? "••••••••••••" : value || "—";
  const canCopy = Boolean(copyText) && !isSensitive;

  return (
    <div className="group relative flex flex-col gap-1 rounded-lg border border-transparent p-2 transition-colors hover:border-border hover:bg-muted/50">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        {canCopy && copyText && (
          <CopyButton
            text={copyText}
            className="h-6 w-6 opacity-100 focus-visible:opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
          />
        )}
      </div>
      <div className="flex items-center gap-2 overflow-hidden">
        {isSensitive ? (
          <span className="flex items-center gap-1.5 text-xs italic text-muted-foreground">
            <Lock className="h-3 w-3" aria-hidden="true" /> {identityHiddenLabel}
          </span>
        ) : isLink && linkUrl ? (
          <a
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            dir={ltrValue ? "ltr" : undefined}
            className="flex items-center gap-1 truncate text-sm font-medium text-primary hover:underline"
          >
            {displayValue}
            <ExternalLink className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
          </a>
        ) : (
          <span
            dir={ltrValue ? "ltr" : undefined}
            className="truncate text-sm font-medium text-foreground"
            title={displayValue}
          >
            {displayValue}
          </span>
        )}
      </div>
    </div>
  );
}

interface InvoiceMetadataViewerProps {
  invoice: Invoice;
  isFunded?: boolean;
}

export function InvoiceMetadataViewer({ invoice, isFunded = false }: InvoiceMetadataViewerProps) {
  const t = useTranslations("invoiceDetail.metadata");
  const locale = useLocale();
  const rtl = isRTL(locale);

  const [showRaw, setShowRaw] = useState(false);
  const [verificationState, setVerificationState] = useState<"pending" | "verified" | "failed">(
    "pending"
  );

  let validInvoice: Invoice | null = null;
  try {
    validInvoice = validateInvoiceMetadataConfig(invoice);
  } catch {
    validInvoice = null;
  }

  const metadata = validInvoice?.metadata;
  const ipfsCid = validInvoice?.ipfsCid ?? "";
  const metadataKey = useMemo(() => serializeMetadataKey(metadata), [metadata]);

  useEffect(() => {
    let cancelled = false;
    if (!validInvoice || !metadata || !ipfsCid) {
      setVerificationState("failed");
      return () => {
        cancelled = true;
      };
    }

    setVerificationState("pending");

    async function verify() {
      try {
        const result = await verifyMetadataIntegrity(ipfsCid, metadata);
        if (!cancelled) {
          setVerificationState(result ? "verified" : "failed");
        }
      } catch {
        if (!cancelled) {
          setVerificationState("failed");
        }
      }
    }

    void verify();

    return () => {
      cancelled = true;
    };
    // Keyed on canonical metadataKey + ipfsCid so identical re-renders stay idempotent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ipfsCid, metadataKey, Boolean(validInvoice)]);

  if (!validInvoice || !metadata) {
    return (
      <div
        role="alert"
        dir={rtl ? "rtl" : "ltr"}
        data-testid="invoice-metadata-config-error"
        className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-amber-400"
      >
        <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-bold">{t("emptyConfigTitle")}</p>
          <p className="text-xs opacity-80">{t("emptyConfigDesc")}</p>
        </div>
      </div>
    );
  }

  const { tokenId, contractAddress, txHash, createdAt } = validInvoice;
  const effectivePrivacy = getEffectiveDebtorPrivacy(validInvoice, isFunded);
  const isAnonymized = effectivePrivacy === "anonymized";
  const debtorName = getMaskedDebtorName(validInvoice, isFunded);
  const debtorAddress = getMaskedDebtorAddress(validInvoice, isFunded);
  const privacySafeInvoice = {
    ...validInvoice,
    metadata: { ...metadata, debtorName, debtorAddress },
  };

  const schemaVersion = metadata.metadataVersion ?? METADATA_VERSION;
  const versionBadgeTone = metadataVersionBadge(schemaVersion).tone;
  const schemaLabel =
    schemaVersion === "1.0"
      ? t("schemaVersion", { version: METADATA_VERSION })
      : schemaVersion === "legacy"
        ? t("schemaLegacy")
        : t("schemaUnknown");
  const schemaDescription =
    schemaVersion === "1.0"
      ? t("schemaCurrentDesc")
      : schemaVersion === "legacy"
        ? t("schemaLegacyDesc")
        : t("schemaUnknownDesc");

  const isVerified = verificationState === "verified";
  const verificationLabel =
    verificationState === "pending"
      ? t("verifyingLabel")
      : isVerified
        ? t("verifiedLabel")
        : t("warningLabel");
  const verificationCopy =
    verificationState === "pending"
      ? t("verifyingDesc")
      : isVerified
        ? t("verifiedDesc")
        : t("warningDesc");
  const verificationBadgeLabel =
    verificationState === "verified"
      ? t("badgeAuthentic")
      : verificationState === "pending"
        ? t("badgeVerifying")
        : t("badgeUnverified");

  const utcSuffix = t("utcSuffix");
  const formatDateWithTZ = (dateStr: string) => {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return { utc: "—", local: "—" };
    return {
      utc: `${format(new Date(date.getTime() + date.getTimezoneOffset() * 60000), "yyyy-MM-dd HH:mm:ss")} ${utcSuffix}`,
      local: format(date, "yyyy-MM-dd HH:mm:ss (xxx)"),
    };
  };

  const createdDates = formatDateWithTZ(createdAt);
  const issueDates = formatDateWithTZ(metadata.issueDate);
  const dueDates = formatDateWithTZ(metadata.dueDate);
  const unknownEntries = Object.entries(metadata as unknown as Record<string, unknown>).filter(
    ([key, val]) =>
      !KNOWN_METADATA_KEYS.has(key) && !UNSAFE_OBJECT_KEYS.has(key) && val !== undefined
  );
  const hiddenLabel = t("identityHidden");

  return (
    <div className="space-y-6" dir={rtl ? "rtl" : "ltr"}>
      {/* Verification Status Banner */}
      <div
        className={cn(
          "flex items-center justify-between rounded-xl border p-4",
          verificationState === "verified"
            ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
            : verificationState === "pending"
              ? "border-slate-400/20 bg-slate-400/5 text-slate-600"
              : "border-amber-500/20 bg-amber-500/5 text-amber-400"
        )}
      >
        <div className="flex items-center gap-3">
          {verificationState === "verified" ? (
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          ) : verificationState === "pending" ? (
            <Clock className="h-6 w-6" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          )}
          <div>
            <p className="text-sm font-bold">{verificationLabel}</p>
            <p className="text-xs opacity-80">{verificationCopy}</p>
          </div>
        </div>
        <Badge
          variant={
            verificationState === "verified"
              ? "success"
              : verificationState === "pending"
                ? "info"
                : "warning"
          }
          className="h-fit"
        >
          {verificationBadgeLabel}
        </Badge>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* On-Chain Records */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Hash className="h-4 w-4 text-primary" aria-hidden="true" /> {t("onChainTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <MetadataField
              label={t("tokenId")}
              value={tokenId}
              copyText={tokenId}
              identityHiddenLabel={hiddenLabel}
              ltrValue
            />
            <MetadataField
              label={t("contractAddress")}
              value={contractAddress}
              copyText={contractAddress}
              isLink={Boolean(contractAddress)}
              linkUrl={
                contractAddress
                  ? `https://stellar.expert/explorer/testnet/contract/${contractAddress}`
                  : undefined
              }
              identityHiddenLabel={hiddenLabel}
              ltrValue
            />
            <MetadataField
              label={t("mintTransaction")}
              value={txHash || t("pending")}
              copyText={txHash}
              isLink={Boolean(txHash)}
              linkUrl={txHash ? safeStellarTxUrl(txHash) : undefined}
              identityHiddenLabel={hiddenLabel}
              ltrValue={Boolean(txHash)}
            />
            <div className="flex flex-col gap-1 p-2">
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {t("blockTimestamp")}
              </span>
              <div className="flex flex-col">
                <span dir="ltr" className="text-sm font-medium text-foreground">
                  {createdDates.local}
                </span>
                <span dir="ltr" className="text-[10px] text-muted-foreground">
                  {createdDates.utc}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* IPFS Metadata */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" /> {t("ipfsTitle")}
              </span>
              <Badge
                variant={
                  versionBadgeTone === "success"
                    ? "success"
                    : versionBadgeTone === "warning"
                      ? "warning"
                      : "info"
                }
                className="h-fit"
                title={schemaDescription}
              >
                {schemaLabel}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <MetadataField
              label={t("ipfsCid")}
              value={ipfsCid}
              copyText={ipfsCid || undefined}
              isLink={Boolean(ipfsCid)}
              linkUrl={ipfsCid ? safeIpfsUrl(ipfsCid, "https://ipfs.io/ipfs") : undefined}
              identityHiddenLabel={hiddenLabel}
              ltrValue
            />
            <div className="grid grid-cols-2 gap-2">
              <MetadataField
                label={t("invoiceNumber")}
                value={metadata.invoiceNumber}
                copyText={metadata.invoiceNumber}
                identityHiddenLabel={hiddenLabel}
                ltrValue
              />
              <MetadataField
                label={t("currency")}
                value={metadata.currency}
                identityHiddenLabel={hiddenLabel}
              />
            </div>
            <MetadataField
              label={t("issuer")}
              value={metadata.issuerName}
              copyText={metadata.issuerName}
              identityHiddenLabel={hiddenLabel}
            />
            <MetadataField
              label={t("debtor")}
              value={debtorName}
              copyText={debtorName}
              isSensitive={isAnonymized}
              identityHiddenLabel={hiddenLabel}
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1 p-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {t("issueDate")}
                </span>
                <span dir="ltr" className="text-sm font-medium text-foreground">
                  {issueDates.local}
                </span>
                <span dir="ltr" className="text-[10px] text-muted-foreground">
                  {issueDates.utc}
                </span>
              </div>
              <div className="flex flex-col gap-1 p-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {t("dueDate")}
                </span>
                <span dir="ltr" className="text-sm font-medium text-foreground">
                  {dueDates.local}
                </span>
                <span dir="ltr" className="text-[10px] text-muted-foreground">
                  {dueDates.utc}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Expanded Metadata Sections */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("detailedInfoTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
              <Building className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  {t("issuerAddress")}
                </span>
                <div className="flex items-center gap-1 overflow-hidden">
                  <span
                    dir="ltr"
                    className="truncate text-xs text-foreground"
                    title={metadata.issuerAddress}
                  >
                    {metadata.issuerAddress || "—"}
                  </span>
                  {metadata.issuerAddress && (
                    <CopyButton text={metadata.issuerAddress} className="h-5 w-5 shrink-0 p-1" />
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
              <User className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  {t("debtorAddress")}
                </span>
                <div className="flex items-center gap-1 overflow-hidden">
                  <span className="truncate text-xs text-foreground" title={debtorAddress}>
                    {debtorAddress || "—"}
                  </span>
                  {effectivePrivacy === "full" && debtorAddress && (
                    <CopyButton text={debtorAddress} className="h-5 w-5 shrink-0 p-1" />
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
              <Globe className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div className="flex flex-col gap-0.5 overflow-hidden">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  {t("jurisdiction")}
                </span>
                <span className="text-xs text-foreground">{metadata.jurisdiction || "—"}</span>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg bg-muted/30 p-3">
              <Tag className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div className="flex flex-col gap-0.5 overflow-hidden">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  {t("category")}
                </span>
                <span className="text-xs capitalize text-foreground">
                  {metadata.category || "—"}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-lg bg-muted/30 p-3 sm:col-span-2">
              <FileText className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div className="flex flex-col gap-0.5 overflow-hidden">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  {t("description")}
                </span>
                <p className="text-xs leading-relaxed text-foreground">
                  {metadata.description || t("noDescription")}
                </p>
              </div>
            </div>
          </div>

          {unknownEntries.length > 0 && (
            <div className="space-y-2 border-t pt-4" data-testid="unknown-metadata-fields">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {t("additionalFieldsTitle")}
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {unknownEntries.map(([key, rawVal]) => {
                  const formattedVal = formatUnknownFieldValue(rawVal);
                  return (
                    <div key={key} className="flex flex-col gap-0.5 rounded-lg bg-muted/30 p-2.5">
                      <span
                        dir="ltr"
                        className="truncate font-mono text-[10px] text-muted-foreground"
                        title={key}
                      >
                        {key}
                      </span>
                      <span className="truncate text-xs text-foreground" title={formattedVal}>
                        {formattedVal}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Raw JSON Section */}
      <div className="rounded-xl border bg-muted/20">
        <button
          type="button"
          onClick={() => setShowRaw(!showRaw)}
          aria-expanded={showRaw}
          aria-controls="raw-metadata-json"
          className="flex w-full items-center justify-between p-4 text-sm font-medium transition-colors hover:bg-muted/30"
        >
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {t("viewRawJson")}
          </span>
          {showRaw ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {showRaw && (
          <div id="raw-metadata-json" className="border-t p-4">
            <div className="relative">
              <CopyButton
                text={JSON.stringify(privacySafeInvoice, null, 2)}
                className="absolute end-2 top-2 z-10 bg-background/80 backdrop-blur-sm"
              />
              <pre
                dir="ltr"
                className="scrollbar-thin scrollbar-thumb-zinc-800 max-h-[400px] overflow-auto rounded-lg bg-zinc-950 p-4 text-[11px] leading-relaxed text-zinc-400"
                aria-label={t("rawJsonAriaLabel")}
              >
                {JSON.stringify(privacySafeInvoice, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
