import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DateRangePicker } from "../DateRangePicker";

const MESSAGES: Record<string, string> = {
  "presets.days7": "7D",
  "presets.days30": "30D",
  "presets.days90": "90D",
  "presets.year": "1Y",
  "presets.ytd": "YTD",
  "presets.all": "All",
  "presets.custom": "Custom",
  "presets.apply": "Apply",
  "a11y.fromDate": "From date",
  "a11y.toDate": "To date",
  "validation.invalidRange": "Start date must be before end date",
};

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => MESSAGES[key] ?? key,
}));

describe("DateRangePicker validation announcements (#1398)", () => {
  it("links both date inputs to the role=alert error via aria-invalid and aria-describedby when from > to", async () => {
    const onChange = vi.fn();
    render(<DateRangePicker value="custom" onChange={onChange} />);

    const fromInput = screen.getByLabelText("From date");
    const toInput = screen.getByLabelText("To date");
    const applyBtn = screen.getByRole("button", { name: "Apply" });

    expect(fromInput).not.toHaveAttribute("aria-invalid");
    expect(toInput).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.change(fromInput, { target: { value: "2026-06-10" } });
    fireEvent.change(toInput, { target: { value: "2026-06-01" } });

    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    const alert = alerts[0];
    expect(alert).toHaveTextContent("Start date must be before end date");
    expect(alert.id).toBeTruthy();

    expect(fromInput).toHaveAttribute("aria-invalid", "true");
    expect(fromInput).toHaveAttribute("aria-describedby", alert.id);
    expect(toInput).toHaveAttribute("aria-invalid", "true");
    expect(toInput).toHaveAttribute("aria-describedby", alert.id);
    expect(applyBtn).toBeDisabled();

    await userEvent.click(applyBtn);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("removes aria-invalid, aria-describedby, and alert when the range becomes valid", async () => {
    const onChange = vi.fn();
    render(<DateRangePicker value="custom" onChange={onChange} />);

    const fromInput = screen.getByLabelText("From date");
    const toInput = screen.getByLabelText("To date");
    const applyBtn = screen.getByRole("button", { name: "Apply" });

    fireEvent.change(fromInput, { target: { value: "2026-06-10" } });
    fireEvent.change(toInput, { target: { value: "2026-06-01" } });
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.change(toInput, { target: { value: "2026-06-15" } });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fromInput).not.toHaveAttribute("aria-invalid");
    expect(fromInput).not.toHaveAttribute("aria-describedby");
    expect(toInput).not.toHaveAttribute("aria-invalid");
    expect(toInput).not.toHaveAttribute("aria-describedby");
    expect(applyBtn).not.toBeDisabled();

    await userEvent.click(applyBtn);
    expect(onChange).toHaveBeenCalledWith("custom", {
      from: new Date("2026-06-10"),
      to: new Date("2026-06-15"),
    });
  });

  it("treats equal start and end dates as valid", () => {
    render(<DateRangePicker value="custom" onChange={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-06-10" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-06-10" } });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).not.toBeDisabled();
  });

  it("keeps presets unaffected and hides validation alert when switching to a preset", async () => {
    const onChange = vi.fn();
    render(
      <DateRangePicker
        value="custom"
        customRange={{ from: new Date("2026-06-10"), to: new Date("2026-06-01") }}
        onChange={onChange}
      />
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "30D" }));

    expect(onChange).toHaveBeenCalledWith("30d");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("handles invalid dates without throwing and keeps Apply disabled", () => {
    render(
      <DateRangePicker
        value="custom"
        customRange={{ from: new Date("invalid"), to: new Date("2026-06-01") }}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByLabelText("From date")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });
});
