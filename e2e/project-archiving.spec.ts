import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("archive a project, find it under Show archived, and unarchive it", async ({ page }) => {
  // The e2e table outlives a run, so give this project a name no other run uses.
  const name = `Archive me ${randomUUID().slice(0, 8)}`;
  const projects = page.getByRole("complementary");
  const showArchived = projects.getByRole("switch", { name: "Show archived" });

  await page.goto("/");
  await projects.getByRole("textbox", { name: "New project name" }).fill(name);
  await projects.getByRole("button", { name: "Add project" }).click();
  await expect(projects.getByRole("button", { name, exact: true })).toBeVisible();

  // Archived projects drop out of the default list.
  await projects.getByRole("button", { name: `Archive ${name}`, exact: true }).click();
  await expect(projects.getByRole("button", { name, exact: true })).toHaveCount(0);
  await expect(showArchived).not.toBeChecked();

  // The switch brings them back, marked as archived.
  await showArchived.check();
  await expect(
    projects.getByRole("button", { name: `${name} Archived`, exact: true }),
  ).toBeVisible();

  // Unarchived projects stay in the list once the switch is off again.
  await projects.getByRole("button", { name: `Unarchive ${name}`, exact: true }).click();
  await expect(projects.getByRole("button", { name, exact: true })).toBeVisible();
  await showArchived.uncheck();
  await expect(projects.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(
    projects.getByRole("button", { name: `Archive ${name}`, exact: true }),
  ).toBeVisible();
});
