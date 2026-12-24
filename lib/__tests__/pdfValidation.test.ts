/**
 * PDF validation unit tests
 *
 * Covers all error code paths for validateInvoiceAttachment, including:
 * - empty files
 * - wrong MIME type or extension
 * - files exceeding MAX_INVOICE_PDF_BYTES
 * - files failing magic byte check
 * - abort signal handling
 * - progress reporting
 */

import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  isValidPdfMagicBytes,
  validateInvoiceAttachment,
  assertValidInvoiceAttachment,
  PdfValidationError,
  PdfValidationAbortedError,
  PDF_MAGIC_BYTES,
} from "@/lib/pdfValidation";
import { MAX_INVOICE_PDF_BYTES } from "@/lib/validations/upload";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function createPdfFile(sizeBytes: number = 1024, name: string = "test.pdf"): File {
  // Create a minimal PDF buffer
  const header = Buffer.from("%PDF-1.4\n");
  const padding = Buffer.alloc(Math.max(0, sizeBytes - header.length), 0);
  const buffer = Buffer.concat([header, padding]);
  return new File([buffer], name, { type: "application/pdf" });
}

function createNonPdfFile(sizeBytes: number = 1024, name: string = "test.txt"): File {
  const buffer = Buffer.alloc(sizeBytes, "not a pdf");
  return new File([buffer], name, { type: "text/plain" });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("validateInvoiceAttachment — error code coverage", () => {
  describe("empty error code", () => {
    it("returns 'empty' for null file", async () => {
      const result = await validateInvoiceAttachment(null);
      expect(result).toBe("empty");
    });

    it("returns 'empty' for undefined file", async () => {
      const result = await validateInvoiceAttachment(undefined);
      expect(result).toBe("empty");
    });

    it("returns 'empty' for zero-sized file", async () => {
      const file = new File([], "empty.pdf", { type: "application/pdf" });
      const result = await validateInvoiceAttachment(file);
      expect(result).toBe("empty");
    });
  });

  describe("invalidType error code", () => {
    it("returns 'invalidType' for file with wrong MIME type", async () => {
      const file = createNonPdfFile(1024, "test.txt");
      const result = await validateInvoiceAttachment(file);
      expect(result).toBe("invalidType");
    });

    it("returns 'invalidType' for file without .pdf extension and without application/pdf MIME", async () => {
      const file = new File([Buffer.from("some data")], "test.doc", { type: "application/msword" });
      const result = await validateInvoiceAttachment(file);
      expect(result).toBe("invalidType");
    });

    it("accepts file with .pdf extension even if MIME type is missing", async () => {
      const pdfFile = createPdfFile(1024, "document.pdf");
      // Override the type to empty string
      Object.defineProperty(pdfFile, "type", { value: "", writable: false });
      const result = await validateInvoiceAttachment(pdfFile);
      // Should not be invalidType; will be invalidHeader or null depending on magic bytes
      expect(result).not.toBe("invalidType");
    });

    it("accepts file with application/pdf MIME even if extension is missing", async () => {
      const pdfFile = new File([Buffer.from("%PDF-1.4\n")], "noinvoice", {
        type: "application/pdf",
      });
      const result = await validateInvoiceAttachment(pdfFile);
      // Should not be invalidType; will pass through to magic byte check
      expect(result).not.toBe("invalidType");
    });
  });

  describe("tooLarge error code", () => {
    it("returns 'tooLarge' for file exceeding MAX_INVOICE_PDF_BYTES", async () => {
      const oversizeFile = createPdfFile(MAX_INVOICE_PDF_BYTES + 1024, "toobig.pdf");
      const result = await validateInvoiceAttachment(oversizeFile);
      expect(result).toBe("tooLarge");
    });

    it("returns 'tooLarge' before checking magic bytes (doesn't read oversized files)", async () => {
      const oversizeFile = createPdfFile(MAX_INVOICE_PDF_BYTES + 1024, "toobig.pdf");
      // Even if the file is not a valid PDF, should return tooLarge first
      const result = await validateInvoiceAttachment(oversizeFile);
      expect(result).toBe("tooLarge");
    });

    it("does not return 'tooLarge' for file at exactly MAX_INVOICE_PDF_BYTES", async () => {
      const maxSizeFile = createPdfFile(MAX_INVOICE_PDF_BYTES, "maxsize.pdf");
      const result = await validateInvoiceAttachment(maxSizeFile);
      expect(result).not.toBe("tooLarge");
      // Will be null (valid) or invalidHeader if magic bytes fail
      expect(result === null || result === "invalidHeader").toBe(true);
    });

    it("does not return 'tooLarge' for file just under MAX_INVOICE_PDF_BYTES", async () => {
      const justUnderFile = createPdfFile(MAX_INVOICE_PDF_BYTES - 1, "almost.pdf");
      const result = await validateInvoiceAttachment(justUnderFile);
      expect(result).not.toBe("tooLarge");
    });
  });

  describe("invalidHeader error code", () => {
    it("returns 'invalidHeader' for file with wrong magic bytes", async () => {
      const file = new File([Buffer.from("FAKE-data-not-pdf")], "fake.pdf", {
        type: "application/pdf",
      });
      const result = await validateInvoiceAttachment(file);
      expect(result).toBe("invalidHeader");
    });

    it("returns null (no error) for valid PDF file", async () => {
      const pdfFile = createPdfFile(5000, "valid.pdf");
      const result = await validateInvoiceAttachment(pdfFile);
      expect(result).toBe(null);
    });
  });

  describe("abort signal handling", () => {
    it("throws PdfValidationAbortedError when signal is aborted before validation", async () => {
      const controller = new AbortController();
      controller.abort();

      const pdfFile = createPdfFile(1024);
      await expect(
        validateInvoiceAttachment(pdfFile, { signal: controller.signal })
      ).rejects.toThrow(PdfValidationAbortedError);
    });

    it("throws PdfValidationAbortedError when signal is aborted during magic byte check", async () => {
      const controller = new AbortController();
      const pdfFile = createPdfFile(1024);

      const promise = validateInvoiceAttachment(pdfFile, { signal: controller.signal });
      // Abort shortly after validation starts
      setTimeout(() => controller.abort(), 10);

      await expect(promise).rejects.toThrow(PdfValidationAbortedError);
    });
  });

  describe("progress reporting", () => {
    it("calls onProgress with increasing values", async () => {
      const progressValues: number[] = [];
      const onProgress = (percent: number) => progressValues.push(percent);

      const pdfFile = createPdfFile(5000);
      await validateInvoiceAttachment(pdfFile, { onProgress });

      expect(progressValues.length).toBeGreaterThan(0);
      // Should start at 0 and end at 100
      expect(progressValues[0]).toBe(0);
      expect(progressValues[progressValues.length - 1]).toBe(100);

      // Values should generally be non-decreasing (allowing for rounding)
      for (let i = 1; i < progressValues.length; i++) {
        expect(progressValues[i]).toBeGreaterThanOrEqual(progressValues[i - 1] - 1);
      }
    });

    it("reports progress even if validation is cancelled", async () => {
      const progressValues: number[] = [];
      const onProgress = (percent: number) => progressValues.push(percent);
      const controller = new AbortController();

      const pdfFile = createPdfFile(5000);
      const promise = validateInvoiceAttachment(pdfFile, {
        onProgress,
        signal: controller.signal,
      });

      setTimeout(() => controller.abort(), 5);
      await expect(promise).rejects.toThrow(PdfValidationAbortedError);

      // Should have reported some progress before abort
      expect(progressValues.length).toBeGreaterThan(0);
    });

    it("does not throw if onProgress callback throws", async () => {
      const onProgress = () => {
        throw new Error("callback error");
      };

      const pdfFile = createPdfFile(5000);
      // Should not throw, validation should continue
      const result = await validateInvoiceAttachment(pdfFile, { onProgress });
      expect(result).toBe(null); // Should complete normally
    });
  });

  describe("error code order (priority)", () => {
    it("checks empty before type", async () => {
      // Empty file with invalid type
      const emptyInvalidFile = new File([], "test.txt", { type: "text/plain" });
      const result = await validateInvoiceAttachment(emptyInvalidFile);
      expect(result).toBe("empty");
    });

    it("checks type before size", async () => {
      // Invalid type with oversized content
      const invalidTypeOversizeFile = new File(
        [Buffer.alloc(MAX_INVOICE_PDF_BYTES + 1024)],
        "test.txt",
        { type: "text/plain" }
      );
      const result = await validateInvoiceAttachment(invalidTypeOversizeFile);
      expect(result).toBe("invalidType");
    });

    it("checks size before header validity", async () => {
      // Oversized file (doesn't matter if it's a valid PDF or not)
      const oversizeFile = new File(
        [Buffer.alloc(MAX_INVOICE_PDF_BYTES + 1024)],
        "toobig.pdf",
        { type: "application/pdf" }
      );
      const result = await validateInvoiceAttachment(oversizeFile);
      expect(result).toBe("tooLarge");
    });
  });

  describe("assertValidInvoiceAttachment", () => {
    it("throws PdfValidationError with 'empty' code for empty file", async () => {
      const file = new File([], "empty.pdf", { type: "application/pdf" });
      await expect(assertValidInvoiceAttachment(file)).rejects.toThrow(
        PdfValidationError
      );
      try {
        await assertValidInvoiceAttachment(file);
      } catch (error) {
        if (error instanceof PdfValidationError) {
          expect(error.code).toBe("empty");
        }
      }
    });

    it("throws PdfValidationError with 'tooLarge' code for oversized file", async () => {
      const file = createPdfFile(MAX_INVOICE_PDF_BYTES + 1024);
      await expect(assertValidInvoiceAttachment(file)).rejects.toThrow(
        PdfValidationError
      );
      try {
        await assertValidInvoiceAttachment(file);
      } catch (error) {
        if (error instanceof PdfValidationError) {
          expect(error.code).toBe("tooLarge");
        }
      }
    });

    it("does not throw for valid PDF", async () => {
      const file = createPdfFile(5000);
      await expect(assertValidInvoiceAttachment(file)).resolves.toBeUndefined();
    });
  });
});

describe("isValidPdfMagicBytes", () => {
  it("returns true for file with valid PDF magic bytes", async () => {
    const pdfFile = createPdfFile(1024);
    const result = await isValidPdfMagicBytes(pdfFile);
    expect(result).toBe(true);
  });

  it("returns false for file with invalid magic bytes", async () => {
    const file = new File([Buffer.from("FAKE-data")], "fake.pdf", {
      type: "application/pdf",
    });
    const result = await isValidPdfMagicBytes(file);
    expect(result).toBe(false);
  });

  it("returns false for file smaller than 5 bytes", async () => {
    const file = new File([Buffer.from("PDF")], "short.pdf", { type: "application/pdf" });
    const result = await isValidPdfMagicBytes(file);
    expect(result).toBe(false);
  });

  it("respects abort signal", async () => {
    const controller = new AbortController();
    controller.abort();

    const pdfFile = createPdfFile(1024);
    await expect(
      isValidPdfMagicBytes(pdfFile, { signal: controller.signal })
    ).rejects.toThrow(PdfValidationAbortedError);
  });
});
