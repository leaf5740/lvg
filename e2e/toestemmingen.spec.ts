// Toestemmingen with the real API: the side menu, the overview with its tabs Actief and Verlopen,
// the detail of a consent, withdrawing it by keyboard, the CSV download, and the sandbox per
// browser tab with "Opnieuw beginnen". Each step is checked with axe; CSP violations fail the
// test.
//
// Every Playwright test has its own browser context, so its own sandbox session (Task 30a):
// the tests see the delivered history plus only their own changes, and can count exactly.
import { readFile } from 'node:fs/promises';

import { type Page } from '@playwright/test';

import { expect, expectAccessible, test } from './support';

const DAK = '/nl/wonen/koopwoningen/w-7f3a/energielabel/dakisolatie';
const TOESTEMMINGEN = '/nl/toestemmingen';
const BOM = String.fromCharCode(0xfeff);

/** Gives a consent to IsolatieGroep Rotterdam through 8b and returns its reference. */
async function geefToestemming(page: Page): Promise<string> {
  await page.goto(`${DAK}/toestemming?aannemer=a-91d2`);
  await page.getByRole('checkbox', { name: /Ik heb gelezen/ }).check();
  await page.getByRole('button', { name: 'Geef toestemming' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Toestemming geregistreerd' })
  ).toBeVisible();
  const kenmerk = new URL(page.url()).pathname.split('/').pop()!;
  expect(kenmerk).toMatch(/^TS-/);
  return kenmerk;
}

const overzicht = (page: Page) => page.getByRole('main');
const rijen = (page: Page) => overzicht(page).locator(`a[href^="${TOESTEMMINGEN}/TS-"]`);
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Soort toestemmingen' });
const OP_VERLOPEN = new RegExp(`${TOESTEMMINGEN}\\?tab=verlopen$`);

async function naarOverzicht(page: Page) {
  await page.goto(TOESTEMMINGEN);
  await expect(page.getByRole('heading', { level: 1, name: 'Mijn toestemmingen' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('lvg-scenario', 'een-woning'));
});

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu MijnOverheid' });

// Part 5: Toestemmingen is its own item in the side menu, on a phone too (both projects).
test('from Wonen through the side menu to the overview and back to Wonen', async ({ page }) => {
  await page.goto('/nl/wonen');
  await expect(page.getByRole('heading', { level: 1, name: 'Wonen' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Uw toestemmingen' })).toHaveCount(0);
  await expect(menu(page).getByRole('link', { name: 'Wonen' })).toHaveAttribute(
    'aria-current',
    'page'
  );

  await menu(page).getByRole('link', { name: 'Toestemmingen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mijn toestemmingen' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${TOESTEMMINGEN}$`));
  await expect(menu(page).getByRole('link', { name: 'Toestemmingen' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(menu(page).locator('[aria-current]')).toHaveCount(1);
  await expectAccessible(page);

  await menu(page).getByRole('link', { name: 'Wonen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Wonen' })).toBeVisible();
  await expect(page).toHaveURL(/\/nl\/wonen$/);
});

test('an old address under Wonen leads to the same consent under Toestemmingen', async ({
  page,
}) => {
  await page.goto('/nl/wonen/beheer-gegevens/TS-2026-1126-9003');

  await expect(page).toHaveURL(/\/nl\/toestemmingen\/TS-2026-1126-9003$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the tabs: three rows on Actief after giving a consent, two on Verlopen', async ({ page }) => {
  await naarOverzicht(page);
  await expect(page).toHaveURL(new RegExp(`${TOESTEMMINGEN}$`));
  await expect(tabs(page).getByRole('link', { name: 'Actief (2)' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(rijen(page)).toHaveCount(2);
  await expectAccessible(page);

  const kenmerk = await geefToestemming(page);
  await page.getByRole('main').getByRole('link', { name: 'Toestemmingen' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Mijn toestemmingen' })).toBeVisible();
  await expect(rijen(page)).toHaveCount(3);
  await expect(rijen(page).first()).toHaveAttribute('href', `${TOESTEMMINGEN}/${kenmerk}`);
  await expect(rijen(page).first()).toContainText('Gegevens over uw woning (LVG)');
  await expect(rijen(page).first()).toContainText('Nog niet gebruikt');

  // The tab is a link: the choice is in the address, focus stays on it, and Back works.
  const verlopen = tabs(page).getByRole('link', { name: 'Verlopen (2)' });
  await verlopen.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(OP_VERLOPEN);
  await expect(verlopen).toHaveAttribute('aria-current', 'page');
  await expect(verlopen).toBeFocused();
  await expect(rijen(page)).toHaveCount(2);
  await expect(overzicht(page).locator('a[href$="-9001"]')).toContainText('Ingetrokken op');
  await expect(overzicht(page).locator('a[href$="-9002"]')).toContainText('Verlopen op');
  await expectAccessible(page);

  await page.goBack();
  await expect(tabs(page).getByRole('link', { name: 'Actief (3)' })).toHaveAttribute(
    'aria-current',
    'page'
  );
});

test('withdrawing a fetched consent by keyboard, with the AVG box', async ({ page }) => {
  await naarOverzicht(page);
  const rij = overzicht(page).locator('a[href$="-9003"]');
  await expect(rij).toContainText('Gebruikt');
  await rij.focus();
  await page.keyboard.press('Enter');

  // 10b: the consent, its status beside the title, the shared data, its use and its history.
  await expect(
    page.getByRole('heading', { level: 1, name: 'IsolatieGroep Rotterdam' })
  ).toBeVisible();
  await expect(page.getByRole('main').locator('header')).toContainText('Actief');
  await expect(page.getByRole('region', { name: 'Gebruik' })).toContainText(
    'IsolatieGroep Rotterdam heeft gegevens ontvangen van'
  );
  await expect(page.getByRole('region', { name: 'Geschiedenis' })).toContainText('Uitgegeven');
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Toestemming intrekken' }).focus();
  await page.keyboard.press('Enter');

  // 10c: the question and the consequences; confirm with the primary button.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Toestemming intrekken?' })
  ).toBeVisible();
  await expect(page.getByText(/^U staat op het punt uw toestemming aan/)).toHaveText(
    'U staat op het punt uw toestemming aan IsolatieGroep Rotterdam in te trekken.'
  );
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Ja, intrekken' }).focus();
  await page.keyboard.press('Enter');

  // 10d: the confirmation, and the AVG box because the company already fetched data.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Toestemming ingetrokken' })
  ).toBeVisible();
  await expect(page).toHaveURL(/-9003\/ingetrokken$/);
  const avg = page.getByRole('region', { name: 'Al opgehaalde gegevens verwijderen?' });
  await expect(avg).toBeVisible();
  await expect(
    avg.getByRole('link', { name: 'privacy@isolatiegroep-rotterdam.example' })
  ).toHaveAttribute('href', 'mailto:privacy@isolatiegroep-rotterdam.example');
  await expectAccessible(page);

  await expect(page.getByText(/^De toestemming staat nu in het overzicht onder/)).toBeVisible();

  // Through "Terug naar overzicht" to the tab Verlopen, where the consent now is.
  await page.getByRole('link', { name: 'Terug naar overzicht' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Mijn toestemmingen' })).toBeVisible();
  await expect(page).toHaveURL(OP_VERLOPEN);
  await expect(tabs(page).getByRole('link', { name: 'Verlopen (3)' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(overzicht(page).locator('a[href$="-9003"]')).toContainText('Ingetrokken op');

  // 10b of the withdrawn consent: still the AVG box, no withdrawing, and back to Verlopen.
  await overzicht(page).locator('a[href$="-9003"]').click();
  await expect(
    page.getByRole('region', { name: 'Al opgehaalde gegevens verwijderen?' })
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Toestemming intrekken' })).toHaveCount(0);
  await expectAccessible(page);
  await page.getByRole('link', { name: /Terug naar overzicht/ }).click();
  await expect(page).toHaveURL(OP_VERLOPEN);

  // The confirmation page cannot be opened again to withdraw twice.
  const pad = new URL(page.url()).pathname;
  const detail = await overzicht(page).locator('a[href$="-9003"]').getAttribute('href');
  await page.goto(`${detail}/intrekken`);
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
  expect(pad).toBe(TOESTEMMINGEN);
});

for (const pad of [TOESTEMMINGEN, `${TOESTEMMINGEN}?tab=verlopen`]) {
  test(`downloads both groups as toestemmingen.csv from ${pad}`, async ({ page }) => {
    const kenmerk = await geefToestemming(page);
    await page.goto(pad);
    await expect(page.getByRole('heading', { level: 1, name: 'Mijn toestemmingen' })).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Download overzicht \(CSV\)/ }).click(),
    ]);

    expect(download.suggestedFilename()).toBe('toestemmingen.csv');
    const tekst = (await readFile(await download.path(), 'utf8')).replace(BOM, '');
    const regels = tekst.trim().split(/\r?\n/);
    expect(regels[0]).toBe(
      'Kenmerk;Bedrijf;Doel;Woning;Status;Gegeven op;Geldig tot;Ingetrokken op;Gebruik'
    );
    expect(regels).toHaveLength(6);
    expect(regels[1]!.split(';')[0]).toBe(kenmerk);
    const statussen = regels.slice(1).map((regel) => regel.split(';')[4]);
    expect(statussen).toEqual(expect.arrayContaining(['Actief', 'Ingetrokken', 'Verlopen']));
  });
}

test('without consents the overview says so and offers no download', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('lvg-scenario', 'geen-woning'));
  await page.goto(TOESTEMMINGEN);

  await expect(page.getByRole('heading', { level: 1, name: 'Mijn toestemmingen' })).toBeVisible();
  await expect(page.getByText('U heeft geen actieve toestemmingen.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Download overzicht/ })).toHaveCount(0);
  await expectAccessible(page);

  await tabs(page).getByRole('link', { name: 'Verlopen (0)' }).click();
  await expect(page.getByText('U heeft geen verlopen of ingetrokken toestemmingen.')).toBeVisible();
  await expectAccessible(page);
});

test('Opnieuw beginnen brings back the history as delivered', async ({ page }) => {
  const kenmerk = await geefToestemming(page);
  await naarOverzicht(page);
  await overzicht(page).locator('a[href$="-9003"]').click();
  await page.getByRole('link', { name: 'Toestemming intrekken' }).click();
  await page.getByRole('button', { name: 'Ja, intrekken' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Toestemming ingetrokken' })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Opnieuw beginnen' }).click();

  await expect(page).toHaveURL(/\/nl\/wonen$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await naarOverzicht(page);
  await expect(rijen(page)).toHaveCount(2);
  await expect(overzicht(page).locator(`a[href="${TOESTEMMINGEN}/${kenmerk}"]`)).toHaveCount(0);
  await expect(overzicht(page).locator('a[href$="-9003"]')).toContainText('Geldig tot');
  await page.goto(`${TOESTEMMINGEN}/${kenmerk}`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Deze toestemming is niet gevonden' })
  ).toBeVisible();
});

test('another browser tab does not see the consents given here', async ({ browser, page }) => {
  const kenmerk = await geefToestemming(page);

  const ander = await browser.newContext();
  const tabblad = await ander.newPage();
  await tabblad.addInitScript(() => sessionStorage.setItem('lvg-scenario', 'een-woning'));
  await naarOverzicht(tabblad);

  await expect(rijen(tabblad)).toHaveCount(2);
  await expect(overzicht(tabblad).locator(`a[href="${TOESTEMMINGEN}/${kenmerk}"]`)).toHaveCount(0);
  await ander.close();
});
