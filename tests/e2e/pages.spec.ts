import { expect, test } from "@playwright/test";
import { signInAs, watch } from "./helpers";

const PAGES: Record<string, string[]> = {
  Admin: ["/dashboard", "/policies", "/policies/POL-KYC", "/rulebook", "/rollout", "/issues", "/users", "/runs"],
  Analyst: ["/dashboard", "/analysis", "/runs", "/drafts", "/runs/RUN-001", "/runs/RUN-003/graph", "/runs/RUN-003/live", "/runs/RUN-001/page/1"],
  Approver: ["/dashboard", "/decisions", "/drafts", "/runs"],
  Compliance: ["/dashboard", "/signoff", "/signed", "/runs"],
  Risk: ["/dashboard", "/signoff", "/signed", "/runs"],
  IT: ["/dashboard", "/signoff", "/signed", "/runs"],
  Viewer: ["/dashboard", "/runs", "/rules", "/audit"],
};

test("every page of every role, at six widths, with screenshots at two", async ({ page }) => {
  const seen = watch(page);
  const overflow: string[] = [];
  await page.goto("/signin");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/signin");
    await page.waitForTimeout(700);
    await page.screenshot({ path: `screenshots/${width}/signin.png`, fullPage: true });
  }
  for (const [role, paths] of Object.entries(PAGES)) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, role);
    for (const path of paths) {
      for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
        const shot = width === 1440 || width === 390;
        await page.setViewportSize({ width, height: 900 });
        if (width === 360) await page.goto(path);
        await page.waitForTimeout(shot ? 1500 : 250);
        const wide = await page.evaluate(() => {
          const main = document.querySelector("main")!;
          const extra = Math.max(main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - innerWidth);
          const out = [...main.querySelectorAll<HTMLElement>("*")].filter((el) => {
            if (el.getBoundingClientRect().right <= innerWidth + 1) return false;
            for (let p = el.parentElement; p && p !== main; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return false;
            return true;
          });
          return extra > 1 || out.length ? `${extra}px ${out.slice(0, 3).map((e) => `${e.tagName}.${String(e.className).slice(0, 60)}`).join(" | ")}` : "";
        });
        if (wide) overflow.push(`${role} ${path} @${width}: ${wide}`);
        if (shot) {
          // The page scrolls inside <main>, so grow the window to photograph all of it.
          const height = await page.evaluate(() => { const m = document.querySelector("main")!; return Math.ceil(m.scrollHeight + m.getBoundingClientRect().top); });
          await page.setViewportSize({ width, height: Math.min(3200, Math.max(900, height)) });
          await page.waitForTimeout(150);
          await page.screenshot({ path: `screenshots/${width}/${role.toLowerCase()}${path.replaceAll("/", "-")}.png` });
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  expect(overflow, "sideways overflow").toEqual([]);
  expect(seen.outside, "requests to other sites").toEqual([]);
  expect(seen.errors, "console errors").toEqual([]);
});

test("loading, empty and failed states", async ({ page }) => {
  await signInAs(page, "Admin");
  await page.goto("/dashboard?state=loading");
  await expect(page.getByLabel("Loading")).toBeVisible();
  await page.screenshot({ path: "screenshots/state-loading.png" });
  await page.goto("/policies?state=empty");
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await page.goto("/runs?state=failed");
  await page.screenshot({ path: "screenshots/state-failed.png" });
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Runs" })).toBeVisible();
  await page.goto("/nowhere");
  await expect(page.getByText("This page does not exist")).toBeVisible();
});
