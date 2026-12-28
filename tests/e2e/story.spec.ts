import { expect, test } from "@playwright/test";
import { go, signInAs, watch } from "./helpers";

test.use({ video: { mode: "on", size: { width: 1440, height: 900 } } });

test("the full story", async ({ page }) => {
  const seen = watch(page);
  const tile = () => page.getByTestId("tile-value");

  await test.step("1. admin uploads the sample policy and 11 clauses arrive", async () => {
    await signInAs(page, "Admin");
    await go(page, "Policies");
    await page.getByRole("button", { name: "Upload policy" }).click();
    await page.getByTestId("sample-card").dragTo(page.getByTestId("drop-area"));
    await expect(page).toHaveURL(/policies\/POL-COMP/);
    await expect(page.getByText("Reading", { exact: true }).first()).toBeVisible();
    await page.waitForTimeout(6000);
    await page.screenshot({ path: "screenshots/story-policy-reading.png" });
    await page.getByRole("button", { name: "2x" }).click();
    await expect(page.getByText("Checks that used this policy")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("ol > li")).toHaveCount(11);
  });

  await test.step("2. analyst runs the analysis at normal speed, with a refresh in the middle", async () => {
    await signInAs(page, "Analyst");
    await go(page, "New analysis");
    await page.getByTestId("sample-card").dragTo(page.getByTestId("drop-area"));
    await expect(page.getByText("2 need OCR")).toBeVisible();
    await page.getByRole("button", { name: "Run analysis" }).click();
    await expect(page).toHaveURL(/RUN-006\/live/);
    await page.waitForTimeout(7000);
    await page.screenshot({ path: "screenshots/story-live-reading.png" });
    await expect(page.locator("b", { hasText: "OCR complete" })).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: "screenshots/story-ocr-complete.png" });
    await page.getByRole("tab", { name: /Verifier/ }).click();
    await expect(page.getByText("never saw the Extractor")).toBeVisible();
    await page.screenshot({ path: "screenshots/story-live-readers.png" });
    await page.getByRole("button", { name: /Logs ·/ }).click();
    await page.getByRole("tab", { name: /Extractor/ }).click();
    await page.getByRole("button", { name: "Back to live" }).click();
    await go(page, "Dashboard");
    await page.getByRole("button", { name: /Activity, 1 running/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Failed Digital Payments/ }).click();
    await page.reload();
    await expect(page).toHaveURL(/RUN-006\/live/);
    await expect(page.getByRole("heading", { name: "The argument" })).toBeVisible({ timeout: 40_000 });
    await page.getByRole("tab", { name: /Advocate/ }).click();
    await page.getByRole("tab", { name: /Challenger/ }).click();
    await expect(page.getByRole("heading", { name: "Adjudicator’s ruling" })).toBeVisible();
    await page.screenshot({ path: "screenshots/story-live-argument.png", fullPage: true });
    await page.getByRole("button", { name: "Back to live" }).click();
    await expect(page.getByRole("heading", { name: "Comparing circular, policy and live rule" })).toBeVisible();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: "screenshots/story-live-compare.png" });
    await expect(page.getByRole("heading", { name: "Gaps and suggested changes" })).toBeVisible();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: "screenshots/story-live-changes.png" });
  });

  await test.step("3. graph, result, a disputed obligation and its quote", async () => {
    await expect(page).toHaveURL(/RUN-006\/graph/, { timeout: 30_000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: "screenshots/story-graph.png" });
    await page.locator('[data-node="C"]').click();
    await expect(page.getByRole("dialog")).toContainText("Produced");
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Open result" }).click();
    await expect(page.getByText("7 differences found. 6 need a decision.")).toBeVisible();
    await page.screenshot({ path: "screenshots/story-result.png" });
    await page.getByRole("button", { name: "Pay first even when another bank caused the delay" }).click();
    await expect(page.getByRole("dialog")).toContainText("Why the system decided this");
    await page.screenshot({ path: "screenshots/story-obligation.png" });
    await page.getByRole("link", { name: /Open page 4/ }).click();
    await expect(page.getByRole("heading", { name: "Page 4 of 5" })).toBeVisible();
    await page.screenshot({ path: "screenshots/story-quote-on-page.png" });
  });

  await test.step("4. approver approves, drafts, backtests and submits", async () => {
    await signInAs(page, "Approver");
    await expect(tile().first()).toHaveText("9");
    await go(page, "Decisions");
    await page.getByRole("button", { name: /RUN-006-C1 · Rule change/ }).click();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
    await page.getByRole("button", { name: "Create draft for RUN-006-C1" }).click();
    await go(page, "Drafts");
    await page.getByRole("button", { name: /RULE-PAY-ATM:v2/ }).click();
    await page.getByRole("button", { name: "Run backtest" }).click();
    await expect(page.getByText("Would change")).toBeVisible();
    await page.screenshot({ path: "screenshots/story-draft.png" });
    await page.getByRole("button", { name: "Submit for signatures" }).click();
    await expect(page.getByText("Next: compliance, risk and IT sign.")).toBeVisible();
  });

  await test.step("5. compliance, risk and IT sign", async () => {
    for (const role of ["Compliance", "Risk", "IT"]) {
      await signInAs(page, role);
      await go(page, "Sign-off");
      await page.getByRole("button", { name: /RULE-PAY-ATM:v2 · since/ }).click();
      await page.getByRole("button", { name: "Sign", exact: true }).click();
      const box = page.getByRole("alertdialog");
      await box.getByRole("textbox").fill("Matches the circular.");
      await box.getByRole("button", { name: "Sign" }).click();
      await expect(page.getByText("you have signed it")).toBeVisible();
    }
  });

  await test.step("6. admin rolls it to 100 percent, then back", async () => {
    await signInAs(page, "Admin");
    await go(page, "Rollout");
    await page.getByRole("button", { name: /RULE-PAY-ATM:v2/ }).click();
    for (const name of ["Start at 5%", "Advance to 25%", "Advance to 50%", "Advance to 100%"]) await page.getByRole("button", { name }).click();
    await expect(page.getByText("live for every case")).toBeVisible();
    const hold = page.getByRole("button", { name: "Hold to roll back" });
    await hold.hover();
    await page.mouse.down();
    await page.waitForTimeout(1200);
    await page.mouse.up();
    await expect(page.getByText("Rolled back", { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: "screenshots/story-rolled-back.png" });
  });

  await test.step("7. viewer sees it all and finds no action button", async () => {
    await signInAs(page, "Viewer");
    const actions = /^(Approve|Reject|Sign|Send back|Create draft|Submit|Run backtest|Replay|Upload|Withdraw|Delete|Advance|Start at|Hold to|Accept|Report|Acknowledge|Mark resolved|Run analysis|Export|Pause|Skip)/;
    for (const path of ["/dashboard", "/runs", "/runs/RUN-006", "/runs/RUN-006/graph", "/runs/RUN-006/live", "/rules", "/audit"]) {
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
      await expect(page.getByRole("main").getByRole("button", { name: actions })).toHaveCount(0);
    }
    await page.goto("/rollout");
    await expect(page.getByText("Your role cannot open this page")).toBeVisible();
  });

  await test.step("8. replay the five earlier runs at 4x", async () => {
    await signInAs(page, "Analyst");
    for (const id of ["RUN-001", "RUN-002", "RUN-003", "RUN-004", "RUN-005"]) {
      await page.goto(`/runs/${id}/graph`);
      await page.getByRole("button", { name: "Replay" }).click();
      await page.getByRole("button", { name: "4x" }).click();
      if (id === "RUN-003") { await page.waitForTimeout(3000); await page.screenshot({ path: "screenshots/story-replay-scanned.png" }); }
      if (id === "RUN-005") await expect(page.getByText("Not needed").first()).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${id}/graph`), { timeout: 40_000 });
      await page.waitForTimeout(800);
    }
  });

  await test.step("9. a file that is not a sample", async () => {
    await page.goto("/analysis");
    await page.getByRole("button", { name: "Choose another file" }).click();
    await page.getByLabel("Choose a PDF file").setInputFiles({ name: "other.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 other") });
    await expect(page.getByText("This demo reads only the supplied sample files.")).toBeVisible();
    await page.screenshot({ path: "screenshots/story-not-a-sample.png" });
  });

  await page.video()?.path();
  expect(seen.outside, "requests to other sites").toEqual([]);
  expect(seen.errors, "console errors").toEqual([]);
});
