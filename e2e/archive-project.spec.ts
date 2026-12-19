import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("archive a project, find it under Show archived, and unarchive it", async ({ page }) => {
  // The e2e table is shared between runs, so give the project a unique name.
  const name = `Archive me ${randomUUID().slice(0, 8)}`;
  const project = page.getByRole("button", { name, exact: true });
  const archivedProject = page.getByRole("button", { name: `${name} (archived)` });
  const showArchived = page.getByRole("switch", { name: "Show archived" });

  await page.goto("/");
  await page.getByLabel("New project name").fill(name);
  await page.getByRole("button", { name: "Add project" }).click();
  await expect(project).toBeVisible();

  await page.getByRole("button", { name: `Archive ${name}` }).click();
  await expect(project).toBeHidden();
  await expect(archivedProject).toBeHidden();

  await showArchived.check();
  await expect(archivedProject).toBeVisible();

  await page.getByRole("button", { name: `Unarchive ${name}` }).click();
  await expect(project).toBeVisible();

  await showArchived.uncheck();
  await expect(project).toBeVisible();
});
