import { expect, test } from "@playwright/test";
import { columnCells, dataRows, expectSort, header, headers } from "./support/table";

const TITLE = 2;

const ENGLISH_HEADERS = ["Id", "Title", "Author", "Publish Date", "Read Date", "Description"];
const GERMAN_HEADERS = ["Id", "Titel", "Autor", "Veröffentlichungsdatum", "Lesedatum", "Beschreibung"];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("starts in English", async ({ page }) => {
  await expect(headers(page)).toHaveText(ENGLISH_HEADERS);
  await expect(page.getByRole("button")).toHaveText("Click to change language");
});

test("switches between English and German", async ({ page }) => {
  const button = page.getByRole("button");

  await button.click();
  await expect(headers(page)).toHaveText(GERMAN_HEADERS);
  await expect(button).toHaveText("Klicken um Sprache zu ändern");

  await button.click();
  await expect(headers(page)).toHaveText(ENGLISH_HEADERS);
  await expect(button).toHaveText("Click to change language");
});

test("keeps the rows when switching the language", async ({ page }) => {
  await page.getByRole("button").click();
  await expect(headers(page)).toHaveText(GERMAN_HEADERS);

  await expect(columnCells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "Ulysses",
  ]);
});

test("sorts by a translated column", async ({ page }) => {
  await page.getByRole("button").click();

  const title = header(page, "Titel");
  await title.click();

  await expectSort(title, "ascending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Nineteen Eighty-Four",
    "The Grapes of Wrath",
    "The Great Gatsby",
    "Ulysses",
  ]);

  await title.click();

  await expectSort(title, "descending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Ulysses",
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
  ]);
});

test("keeps the sorting when switching the language", async ({ page }) => {
  await header(page, "Title").click();
  await expectSort(header(page, "Title"), "ascending");

  await page.getByRole("button").click();

  await expectSort(header(page, "Titel"), "ascending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Nineteen Eighty-Four",
    "The Grapes of Wrath",
    "The Great Gatsby",
    "Ulysses",
  ]);
});
