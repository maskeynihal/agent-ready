import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("archive a project, find it under Show archived, then unarchive it", async ({ page }) => {
  // The e2e table is shared between runs, so use a name no other run has.
  const name = `Archive me ${randomUUID().slice(0, 8)}`;
  await page.goto("/");

  const projects = page.getByRole("list");
  const showArchived = page.getByRole("switch", { name: "Show archived" });
  await expect(showArchived).not.toBeChecked();

  await page.getByLabel("New project name").fill(name);
  await page.getByRole("button", { name: "Add project" }).click();
  await expect(projects.getByRole("button", { name, exact: true })).toBeVisible();

  // Archived projects leave the default list.
  await page.getByRole("button", { name: `Archive ${name}` }).click();
  await expect(projects.getByRole("button", { name, exact: true })).toBeHidden();

  // The toggle shows them, labelled.
  await showArchived.check();
  const row = projects.getByRole("listitem").filter({ hasText: name });
  await expect(row.getByText("Archived", { exact: true })).toBeVisible();

  // Unarchive, hide archived again: it is back in the default list.
  await row.getByRole("button", { name: `Unarchive ${name}` }).click();
  await expect(row.getByText("Archived", { exact: true })).toBeHidden();
  await showArchived.uncheck();
  await expect(projects.getByRole("button", { name, exact: true })).toBeVisible();
});
