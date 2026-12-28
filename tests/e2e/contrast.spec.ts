import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { measure, type Reading } from "./contrast";
import { signInAs } from "./helpers";

const PAGES: Record<string, string[]> = {
  Admin: ["/dashboard", "/policies", "/policies/POL-KYC", "/rulebook", "/rollout", "/issues", "/users", "/runs"],
  Analyst: ["/dashboard", "/analysis", "/runs", "/drafts", "/runs/RUN-001", "/runs/RUN-003/graph", "/runs/RUN-003/live", "/runs/RUN-001/page/1"],
  Approver: ["/dashboard", "/decisions", "/drafts"],
  Compliance: ["/dashboard", "/signoff", "/signed"],
  Risk: ["/dashboard", "/signoff"],
  IT: ["/dashboard", "/signoff"],
  Viewer: ["/dashboard", "/runs", "/rules", "/audit"],
};

const readings: Reading[] = [];
const look = async (page: Page, where: string, wait = 1700) => {
  await page.waitForTimeout(wait);
  readings.push(...(await measure(page, where)));
};

test("every piece of text on the finished screens has a contrast of at least 4.5 to 1", async ({ page }) => {
  test.setTimeout(900_000);

  // Sign-in with its animation running: several moments of it, at both widths, and with a role button pressed over.
  for (const [width, height] of [[1440, 900], [390, 1900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/signin");
    await page.waitForTimeout(1800);
    for (let i = 0; i < 6; i++) await look(page, `sign-in @${width}, moment ${i + 1}`, 1300);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("region", { name: "Quick sign-in" }).getByRole("button", { name: /^Analyst/ }).hover();
  await look(page, "sign-in, role button under the pointer", 500);
  await page.getByRole("textbox", { name: "E-mail" }).fill("nobody@example.invalid");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await look(page, "sign-in, form error", 500);

  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [role, paths] of Object.entries(PAGES)) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await signInAs(page, role);
      for (const path of paths) {
        await page.goto(path);
        await page.waitForTimeout(900);
        const height = await page.evaluate(() => { const m = document.querySelector("main")!; return Math.ceil(m.scrollHeight + m.getBoundingClientRect().top); });
        await page.setViewportSize({ width, height: Math.min(4000, Math.max(900, height)) });
        await look(page, `${role} ${path} @${width}`, 900);
        await page.setViewportSize({ width, height: 900 });
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 1400 });
  await signInAs(page, "Admin");
  await page.goto("/dashboard");
  for (const name of [/Activity/, /Notifications/, "Search", "Account"]) {
    await page.getByRole("navigation", { name: "Tools" }).getByRole("button", { name }).click();
    await look(page, `panel ${name}`, 700);
    await page.keyboard.press("Escape");
  }
  for (const state of ["loading", "empty", "failed"]) {
    await page.goto(`/dashboard?state=${state}`);
    await look(page, `${state} state`, 800);
  }

  // Policy upload while it is being read.
  await page.goto("/policies");
  await page.getByRole("button", { name: "Upload policy" }).click();
  await look(page, "upload sheet", 900);
  await page.getByTestId("sample-card").dragTo(page.getByTestId("drop-area"));
  await page.waitForTimeout(5000);
  await page.getByRole("button", { name: "Pause" }).click();
  await look(page, "policy being read", 500);
  await page.getByRole("button", { name: "Skip to result" }).click();
  await look(page, "policy read", 1200);

  // A live run, stopped at several moments, then each stage of the finished run.
  await signInAs(page, "Analyst");
  await page.goto("/analysis");
  await page.getByTestId("sample-card").dragTo(page.getByTestId("drop-area"));
  await look(page, "analysis ready", 1200);
  await page.getByRole("button", { name: "Run analysis" }).click();
  await page.getByRole("button", { name: "2x" }).click();
  for (let i = 0; i < 9; i++) {
    await page.waitForTimeout(3600);
    // The run may finish at any moment, which takes the playback buttons away.
    if (!(await page.getByRole("button", { name: "Pause" }).click({ timeout: 2000 }).then(() => true, () => false))) break;
    await look(page, `live run, moment ${i + 1}`, 700);
    await page.getByRole("button", { name: "Resume" }).click();
  }
  await page.getByRole("button", { name: "Skip to result" }).click({ timeout: 2000 }).catch(() => {});
  await page.goto("/runs/RUN-006/live");
  for (const stage of ["Reading", "Readers", "Checks", "Argument", "Comparison", "Changes"]) {
    await page.getByRole("list", { name: "Stages" }).getByRole("button", { name: new RegExp(`^${stage}`) }).click();
    await look(page, `finished run, ${stage}`, 900);
  }
  await page.goto("/runs/RUN-006/graph");
  await look(page, "graph", 1500);
  await page.locator('[data-node="C"]').click();
  await look(page, "graph node sheet", 900);
  await page.goto("/runs/RUN-006");
  await look(page, "open result", 1200);
  for (const tab of [/Suggested changes/, /Gaps/, /Pages/, /Logs/, /Audit/]) {
    await page.getByRole("tab", { name: tab }).click();
    await look(page, `result tab ${tab}`, 900);
  }
  await page.getByRole("tab", { name: /Obligations/ }).click();
  await page.getByRole("button", { name: "Pay first even when another bank caused the delay" }).click();
  await look(page, "result side sheet", 1000);

  // Popups: the question before an action, and the message after it.
  await signInAs(page, "Approver");
  await page.goto("/decisions");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await look(page, "confirm question", 800);
  await page.getByRole("alertdialog").getByRole("button", { name: "Reject" }).click();
  await look(page, "confirm question, reason missing", 300);
  await page.getByRole("alertdialog").getByRole("textbox").fill("Checked against the circular.");
  await page.getByRole("alertdialog").getByRole("button", { name: "Reject" }).click();
  await look(page, "message after a decision", 700);

  const bySpot = new Map<string, Reading>();
  for (const r of readings.filter((x) => x.ratio < 4.5)) bySpot.set(`${r.text}|${r.colour}|${r.under}`, r);
  const low = [...bySpot.values()].sort((a, b) => a.ratio - b.ratio);
  const lowest = [...readings].sort((a, b) => a.ratio - b.ratio)[0]!;
  writeFileSync("contrast-report.json", JSON.stringify({ measured: readings.length, lowest, below: low }, null, 2));
  expect(low.slice(0, 40), `${low.length} places below 4.5 to 1`).toEqual([]);
});
