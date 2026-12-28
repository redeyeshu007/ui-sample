import { expect, test } from "@playwright/test";
import { signInAs, watch } from "./helpers";

test("the real sample files are recognised, and the policy loads beside the circular", async ({ page }) => {
  const seen = watch(page);
  await signInAs(page, "Analyst");
  await page.goto("/analysis");
  await page.getByLabel("Choose a PDF file").setInputFiles("public/demo/pdf/CIR-2026-044.pdf");
  await expect(page.getByRole("button", { name: "Run analysis" })).toBeDisabled();
  await page.getByRole("button", { name: "Load sample policy" }).click();
  await page.getByRole("button", { name: "4x" }).click();
  await expect(page.getByRole("radio", { name: /Customer Compensation Policy/ })).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: "screenshots/story-analysis-ready.png" });
  await expect(page.getByRole("button", { name: "Run analysis" })).toBeEnabled();
  await signInAs(page, "Admin");
  await page.goto("/policies");
  await page.getByRole("button", { name: "Upload policy" }).click();
  await page.getByLabel("Choose a PDF file").setInputFiles("public/demo/pdf/POLICY-COMP.pdf");
  await expect(page.getByText("This policy is already stored")).toBeVisible();
  await expect(page).toHaveURL(/policies\/POL-COMP/);
  expect(seen.outside).toEqual([]);
  expect(seen.errors).toEqual([]);
});
