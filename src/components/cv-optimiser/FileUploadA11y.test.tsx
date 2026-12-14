import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FileUpload from "./FileUpload";
import { TooltipProvider } from "@/components/ui/tooltip";
import { describe, it, expect, vi } from "vitest";

global.ResizeObserver = class {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
};

describe("FileUpload Accessibility", () => {
  it("should have accessible clear button and show tooltip on hover", async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <FileUpload
          label="Test Upload"
          onTextExtracted={() => {}}
          onError={() => {}}
          fileName="test-file.pdf"
          selectedModel="gemini"
        />
      </TooltipProvider>
    );

    const clearButton = screen.getByLabelText("Remove file");
    expect(clearButton).toBeInTheDocument();

    await user.hover(clearButton);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Remove file");
  });

  it("should have accessible dropdown trigger and delete button, and show tooltip on hover", async () => {
    const user = userEvent.setup();
    const savedCVs = [
      { name: "My CV", content: "test", date: 123 },
    ];

    render(
      <TooltipProvider>
        <FileUpload
          label="Test Upload"
          onTextExtracted={() => {}}
          onError={() => {}}
          savedCVs={savedCVs}
          selectedModel="gemini"
        />
      </TooltipProvider>
    );

    const dropdownTrigger = screen.getByLabelText("Select saved CV");
    expect(dropdownTrigger).toBeInTheDocument();

    await user.click(dropdownTrigger);

    const deleteButton = screen.getByLabelText("Delete My CV");
    expect(deleteButton).toBeInTheDocument();

    await user.hover(deleteButton);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Delete My CV");
  });
});
