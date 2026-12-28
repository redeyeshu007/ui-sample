import { expect, type Page } from "@playwright/test";

export function watch(page: Page) {
  const outside: string[] = [], errors: string[] = [];
  page.on("request", (r) => { const u = r.url(); if (!u.startsWith("http://localhost:4173") && !u.startsWith("data:") && !u.startsWith("blob:")) outside.push(u); });
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return { outside, errors };
}
export async function signInAs(page: Page, label: string) {
  await page.goto("/signin");
  await page.getByRole("region", { name: "Quick sign-in" }).getByRole("button", { name: new RegExp(`^${label}`) }).click();
  await expect(page).toHaveURL(/dashboard/);
}
export const go = (page: Page, tab: string) => page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: tab, exact: true }).click();
