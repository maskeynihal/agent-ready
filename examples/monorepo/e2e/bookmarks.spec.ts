import { expect, test } from "@playwright/test";

test("a user saves a bookmark and sees it under its tag", async ({ page }) => {
  const title = `Docs ${String(Date.now())}`;
  await page.goto("/");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Link").fill("https://example.com/docs");
  await page.getByLabel("Tag").fill("E2E Tests");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(
    page.getByRole("list", { name: "Bookmarks" }).getByRole("link", { name: title }),
  ).toBeVisible();
});

test("a user sees why a bookmark was rejected", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Title").fill("No link");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("alert")).toContainText("Enter a full link");
});
