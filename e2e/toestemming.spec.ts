// The consent flow with the real API, by keyboard only: from Dakisolatie to a contractor, the
// consent and its confirmation; and refusing, back to Dakisolatie with the message. Each step is
// checked with axe; CSP violations fail the test, as in every walkthrough. Elements get focus
// through the keyboard (Tab, or focus on a control), and are operated with Space and Enter.
import { ADVIES_BEREKEND, expect, expectAccessible, test } from './support';

const DAK = '/nl/wonen/koopwoningen/w-7f3a/energielabel/dakisolatie';
const TITEL_8B = 'Welke gegevens mag IsolatieGroep Rotterdam opvragen?';
const HINT = 'Bevestig eerst dat u de informatie hebt gelezen. Daarna kunt u toestemming geven.';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('lvg-scenario', 'een-woning'));
  await page.goto(DAK);
  await expect(page.getByRole('heading', { level: 1, name: 'Dakisolatie' })).toBeVisible(
    ADVIES_BEREKEND
  );
});

test('from Dakisolatie to a given consent, by keyboard', async ({ page }) => {
  await page.getByRole('link', { name: 'Offerte aanvragen bij een aannemer' }).focus();
  await page.keyboard.press('Enter');

  // 8a: without a choice the page asks for one and puts focus on the group.
  await expect(page.getByRole('heading', { level: 1, name: 'Kies een aannemer' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Volgende' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Kies een aannemer.')).toBeVisible();
  const eerste = page.getByRole('radio', { name: 'IsolatieGroep Rotterdam' });
  await expect(eerste).toBeFocused();
  await page.keyboard.press('Space');
  await expect(eerste).toBeChecked();
  await page.getByRole('button', { name: 'Volgende' }).focus();
  await page.keyboard.press('Enter');

  // 8b: the consent form; the button waits for the read checkbox.
  await expect(page.getByRole('heading', { level: 1, name: TITEL_8B })).toBeVisible();
  await expect(page).toHaveURL(/\/toestemming\?aannemer=a-91d2$/);
  await expectAccessible(page);

  // The counter counts the required and the ticked sets.
  const teller = page.getByRole('status');
  await expect(teller).toHaveText('3 van 4 onderdelen geselecteerd');
  await page.getByRole('checkbox', { name: 'Delen Advies dakisolatie' }).focus();
  await page.keyboard.press('Space');
  await expect(teller).toHaveText('4 van 4 onderdelen geselecteerd');
  const samenvatting = page.locator('main dl').first();
  const voor = await samenvatting.textContent();

  // The duration: the default on one line; Aanpassen opens the choices, 30 days changes the line.
  const stap = page.getByRole('region', {
    name: '2. Hoe lang mag het bedrijf de gegevens ophalen?',
  });
  await expect(stap).toContainText('14 dagen (standaard) · verloopt op');
  const aanpassen = stap.getByRole('button', { name: 'Aanpassen' });
  await aanpassen.focus();
  await page.keyboard.press('Enter');
  await expect(aanpassen).toHaveAttribute('aria-expanded', 'true');
  await stap.getByRole('radio', { name: '30 dagen' }).focus();
  await page.keyboard.press('Space');
  await expect(stap.getByRole('radio', { name: '30 dagen' })).toBeChecked();
  await expect(stap).toContainText('30 dagen · verloopt op');
  await expect(stap).not.toContainText('(standaard)');
  // Geldig tot in the summary follows the chosen duration (the API's end date).
  await expect(samenvatting).not.toHaveText(voor!);
  const einde = (await stap.locator('p > span').first().textContent())!
    .split('verloopt op ')[1]!
    .trim();
  await expect(samenvatting).toContainText(`Geldig tot${einde}`);
  await expectAccessible(page);

  const geven = page.getByRole('button', { name: 'Geef toestemming' });
  await expect(geven).toBeDisabled();
  await page.getByRole('checkbox', { name: /Ik heb gelezen/ }).focus();
  await page.keyboard.press('Space');
  await expect(geven).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(geven).toBeFocused();
  await page.keyboard.press('Enter');

  // 8c: the confirmation with its id, and the way to Toestemmingen in the lead sentence.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Toestemming geregistreerd' })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/toestemming\/TS-[\w-]+$/);
  await expect(
    page.getByText(
      'U gaf toestemming aan IsolatieGroep Rotterdam. U kunt deze later intrekken onder Toestemmingen.'
    )
  ).toBeVisible();
  await expect(page.getByText(/^TS-/)).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Toestemmingen' })).toHaveAttribute(
    'href',
    '/nl/toestemmingen'
  );
  await expectAccessible(page);
});

test('refusing shares nothing and returns to Dakisolatie with a message', async ({ page }) => {
  await page.goto(`${DAK}/toestemming?aannemer=a-91d2`);
  await expect(page.getByRole('heading', { level: 1, name: TITEL_8B })).toBeVisible();

  await page.getByRole('button', { name: 'Weiger' }).focus();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: 'Dakisolatie' })).toBeVisible(
    ADVIES_BEREKEND
  );
  await expect(
    page.getByText('U gaf geen toestemming. Er zijn geen gegevens gedeeld.')
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${DAK}$`));
  await expectAccessible(page);
});

test('without a known contractor the consent step sends the citizen to the choice', async ({
  page,
}) => {
  await page.goto(`${DAK}/toestemming?aannemer=a-onbekend`);

  await expect(page.getByRole('heading', { level: 1, name: 'Kies een aannemer' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${DAK}/aannemer$`));
});

test('on a desktop the hint sits under the buttons, the counter beside them', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'mobiel', 'a desktop layout');
  await page.goto(`${DAK}/toestemming?aannemer=a-91d2`);
  await expect(page.getByRole('heading', { level: 1, name: TITEL_8B })).toBeVisible();

  const [h, g, t] = await Promise.all(
    [
      page.getByText(HINT),
      page.getByRole('button', { name: 'Geef toestemming' }),
      page.getByRole('status'),
    ].map((l) => l.boundingBox())
  );
  expect(h!.y).toBeGreaterThan(g!.y + g!.height - 1);
  expect(t!.x).toBeGreaterThan(g!.x + g!.width);
  expect(t!.y).toBeLessThan(g!.y + g!.height);
});

test('on a phone the hint follows the read checkbox, and the buttons fill the width', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobiel', 'a mobile layout');
  await page.goto(`${DAK}/toestemming?aannemer=a-91d2`);
  await expect(page.getByRole('heading', { level: 1, name: TITEL_8B })).toBeVisible();

  const vinkje = page.getByRole('checkbox', { name: /Ik heb gelezen/ });
  const hint = page.getByText(HINT);
  const geven = page.getByRole('button', { name: 'Geef toestemming' });
  const weigeren = page.getByRole('button', { name: 'Weiger' });
  const teller = page.getByRole('status');

  // In the DOM, and on screen: checkbox, hint, then the buttons, primary first, then the counter.
  const volgorde = await page.evaluate(() => {
    const vink = document.querySelector('input[type="checkbox"]:not([name])');
    const tekst = [...document.querySelectorAll('p')].find((s) =>
      s.textContent?.startsWith('Bevestig eerst')
    );
    return Boolean(
      vink && tekst && vink.compareDocumentPosition(tekst) & Node.DOCUMENT_POSITION_FOLLOWING
    );
  });
  expect(volgorde).toBe(true);
  const [v, h, g, w, t] = await Promise.all(
    [vinkje, hint, geven, weigeren, teller].map((l) => l.boundingBox())
  );
  expect(h!.y).toBeGreaterThan(v!.y);
  expect(g!.y).toBeGreaterThan(h!.y);
  expect(w!.y).toBeGreaterThan(g!.y);
  expect(t!.y).toBeGreaterThan(w!.y);

  // No page wider than the phone.
  const { breedte, zichtbaar } = await page.evaluate(() => ({
    breedte: document.documentElement.scrollWidth,
    zichtbaar: document.documentElement.clientWidth,
  }));
  expect(breedte).toBeLessThanOrEqual(zichtbaar);

  const kaart = await page.locator('main section').first().boundingBox();
  expect(g!.width).toBeGreaterThan(kaart!.width * 0.75);
  expect(w!.width).toBeCloseTo(g!.width, 0);
});
