// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import type { ToestemmingenOverzicht } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample } from '../test/contractExamples';
import { verbodenFetch } from '../test/render';
import { MijnToestemmingenPage } from './MijnToestemmingenPage';
import { Hoofdinhoud } from './Hoofdinhoud';

const TOESTEMMINGEN = '/nl/toestemmingen';
const VERLOPEN = `${TOESTEMMINGEN}?tab=verlopen`;
const overzicht = () =>
  structuredClone(contractExample('listToestemmingen', 200)) as ToestemmingenOverzicht;

function toon(
  data: ToestemmingenOverzicht = overzicht(),
  pad = TOESTEMMINGEN,
  haalCsv: () => Promise<Blob> = () => Promise.resolve(new Blob(['csv'], { type: 'text/csv' }))
) {
  const router = createMemoryRouter(
    [
      {
        element: <Hoofdinhoud />,
        children: [
          {
            path: TOESTEMMINGEN,
            loader: () => data,
            element: <MijnToestemmingenPage haalCsv={haalCsv} />,
          },
          { path: '*', element: <p>Andere pagina</p> },
        ],
      },
    ],
    { initialEntries: [pad] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

const tabs = () => screen.getByRole('navigation', { name: 'Soort toestemmingen' });
const rijen = () =>
  within(screen.getByRole('main'))
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href')?.startsWith(`${TOESTEMMINGEN}/`));

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MijnToestemmingenPage', () => {
  // Part 5: its own item in the side menu, outside Wonen (spec, route table).
  it('is titled Mijn toestemmingen, under Toestemmingen, with a back link to Home', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1, name: 'Mijn toestemmingen' });
    await vi.waitFor(() => expect(kop).toHaveFocus());
    expect(document.title).toContain('Mijn toestemmingen');
    const kruimelpad = screen.getByRole('navigation', { name: 'Kruimelpad' });
    expect(within(kruimelpad).getByRole('link', { name: 'Toestemmingen' })).toHaveAttribute(
      'href',
      TOESTEMMINGEN
    );
    expect(kruimelpad).toHaveTextContent(/^Home.*Toestemmingen.*Overzicht$/);
    expect(kruimelpad).not.toHaveTextContent('Wonen');
    const terug = screen
      .getAllByRole('link', { name: 'Home' })
      .filter((link) => !kruimelpad.contains(link));
    expect(terug).toHaveLength(1);
  });

  it('has two tabs whose counts add up to all consents, Actief open', async () => {
    const data = overzicht();
    toon(data);
    await screen.findByRole('heading', { level: 1 });

    const actief = within(tabs()).getByRole('link', { name: 'Actief (2)' });
    const verlopen = within(tabs()).getByRole('link', { name: 'Verlopen (2)' });
    expect(actief).toHaveAttribute('href', TOESTEMMINGEN);
    expect(actief).toHaveAttribute('aria-current', 'page');
    expect(verlopen).toHaveAttribute('href', VERLOPEN);
    expect(verlopen).not.toHaveAttribute('aria-current');
    const aantallen = within(tabs())
      .getAllByRole('link')
      .map((link) => Number(/\((\d+)\)/.exec(link.textContent ?? '')![1]));
    expect(aantallen.reduce((som, n) => som + n, 0)).toBe(data.toestemmingen.length);
  });

  it('lists the active group in the API order, each row one link to the consent', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    expect(rijen().map((link) => link.getAttribute('href'))).toEqual([
      `${TOESTEMMINGEN}/TS-2026-1117-9004`,
      `${TOESTEMMINGEN}/TS-2026-1114-9003`,
    ]);
    const [eerste, tweede] = rijen();
    expect(eerste).toHaveAccessibleName(/EcoTherm Isolatie/);
    expect(eerste).toHaveAccessibleName(/Gegevens over uw woning \(LVG\)/);
    expect(eerste).toHaveAccessibleName(/Geldig tot 1 december 2026/);
    expect(eerste).toHaveTextContent('Voorbeeldlaan 73 B · Nog niet gebruikt');
    expect(tweede).toHaveTextContent('Voorbeeldlaan 73 B · Gebruikt');
    // Whether data was fetched is in words, not in a status tag (spec, 10).
    expect(eerste).not.toHaveTextContent('Actief');
  });

  it('names the columns in a header line that screen readers skip', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    const kop = screen.getByText('Afnemer').parentElement!;
    expect(kop).toHaveAttribute('aria-hidden', 'true');
    expect(kop).toHaveTextContent(/^AfnemerOnderwerpGeldig tot$/);
  });

  it('shows the withdrawn and expired consents under Verlopen, with what happened when', async () => {
    toon(overzicht(), VERLOPEN);
    await screen.findByRole('heading', { level: 1 });

    expect(within(tabs()).getByRole('link', { name: 'Verlopen (2)' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(rijen().map((link) => link.getAttribute('href'))).toEqual([
      `${TOESTEMMINGEN}/TS-2026-1025-9001`,
      `${TOESTEMMINGEN}/TS-2026-1010-9002`,
    ]);
    expect(rijen()[0]).toHaveTextContent('Regenboogweg 9 · Nog niet gebruikt');
    expect(rijen()[0]).toHaveAccessibleName(/Ingetrokken op 30 oktober 2026/);
    expect(rijen()[1]).toHaveAccessibleName(/Verlopen op 9 november 2026/);
    expect(screen.getByText('Afnemer').parentElement).toHaveTextContent(/^AfnemerOnderwerpStatus$/);
  });

  it('groups by the API group, never by status', async () => {
    const data = overzicht();
    data.toestemmingen[0]!.groep = 'verlopen';
    toon(data, VERLOPEN);
    await screen.findByRole('heading', { level: 1 });

    expect(rijen().map((link) => link.getAttribute('href'))).toContain(
      `${TOESTEMMINGEN}/TS-2026-1117-9004`
    );
    expect(within(tabs()).getByRole('link', { name: 'Actief (1)' })).toBeInTheDocument();
  });

  it('shows Actief for any other tab value', async () => {
    toon(overzicht(), `${TOESTEMMINGEN}?tab=iets`);
    await screen.findByRole('heading', { level: 1 });

    expect(within(tabs()).getByRole('link', { name: 'Actief (2)' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(rijen()).toHaveLength(2);
  });

  it('keeps focus on the chosen tab, not on the title', async () => {
    const user = userEvent.setup();
    const router = toon();
    const kop = await screen.findByRole('heading', { level: 1 });
    await vi.waitFor(() => expect(kop).toHaveFocus());

    const verlopen = within(tabs()).getByRole('link', { name: 'Verlopen (2)' });
    await user.click(verlopen);

    await vi.waitFor(() => expect(router.state.location.search).toBe('?tab=verlopen'));
    await vi.waitFor(() =>
      expect(within(tabs()).getByRole('link', { name: 'Verlopen (2)' })).toHaveAttribute(
        'aria-current',
        'page'
      )
    );
    expect(within(tabs()).getByRole('link', { name: 'Verlopen (2)' })).toHaveFocus();
    expect(rijen()).toHaveLength(2);
    expect(rijen()[0]).toHaveAttribute('href', `${TOESTEMMINGEN}/TS-2026-1025-9001`);
  });

  it.each([
    [TOESTEMMINGEN, 'actief', 'U heeft geen actieve toestemmingen.'],
    [VERLOPEN, 'verlopen', 'U heeft geen verlopen of ingetrokken toestemmingen.'],
  ] as const)('on %s says so when the group is empty', async (pad, groep, tekst) => {
    const data = overzicht();
    data.toestemmingen = data.toestemmingen.filter((t) => t.groep !== groep);
    toon(data, pad);

    expect(await screen.findByText(tekst)).toBeInTheDocument();
    expect(rijen()).toHaveLength(0);
    // The file holds both groups, so the download stays.
    expect(screen.getByRole('button', { name: /Download overzicht \(CSV\)/ })).toBeVisible();
  });

  it.each([TOESTEMMINGEN, VERLOPEN])('offers the CSV download on %s', async (pad) => {
    toon(overzicht(), pad);

    expect(
      await screen.findByRole('button', { name: /Download overzicht \(CSV\)/ })
    ).toBeInTheDocument();
  });

  it('offers the CSV download only when the API does', async () => {
    toon({ ...overzicht(), acties: [] });
    await screen.findByRole('heading', { level: 1 });

    expect(
      screen.queryByRole('button', { name: /Download overzicht \(CSV\)/ })
    ).not.toBeInTheDocument();
  });

  it('shows the four questions of the API', async () => {
    toon();

    const vragen = (
      await screen.findByRole('heading', { level: 2, name: 'Veelgestelde vragen' })
    ).closest('section')!;
    expect(
      within(vragen)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent)
    ).toEqual([
      'Wat is een toestemming?',
      'Hoe trek ik een toestemming in?',
      'Welke organisaties kunnen mij om toestemming vragen?',
      'Ik heb een vraag over een toestemming.',
    ]);
  });

  it('downloads the overview as toestemmingen.csv and keeps nothing', async () => {
    const user = userEvent.setup();
    const blob = new Blob(['csv'], { type: 'text/csv' });
    const haalCsv = vi.fn(() => Promise.resolve(blob));
    const maak = vi.fn(() => 'blob:lvg/1');
    const ruim = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: maak, revokeObjectURL: ruim }));
    const klik = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      expect(this.download).toBe('toestemmingen.csv');
      expect(this.href).toBe('blob:lvg/1');
    });
    toon(overzicht(), TOESTEMMINGEN, haalCsv);

    await user.click(await screen.findByRole('button', { name: /Download overzicht \(CSV\)/ }));

    await vi.waitFor(() => expect(ruim).toHaveBeenCalledWith('blob:lvg/1'));
    expect(maak).toHaveBeenCalledWith(blob);
    expect(klik).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('says what to do when the download fails, with focus on the message', async () => {
    const user = userEvent.setup();
    toon(overzicht(), TOESTEMMINGEN, () =>
      Promise.reject(
        new ApiError({ status: 503, title: 'Niet beschikbaar', burgerActie: 'Probeer het later.' })
      )
    );

    await user.click(await screen.findByRole('button', { name: /Download overzicht \(CSV\)/ }));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent('Probeer het later.');
    await vi.waitFor(() => expect(melding.closest('[tabindex]')).toHaveFocus());
  });

  it.each([TOESTEMMINGEN, VERLOPEN])('has no axe violations on %s', async (pad) => {
    toon(overzicht(), pad);
    await screen.findByRole('heading', { level: 1 });

    await expectNoAxeViolations(document.body);
  });
});
