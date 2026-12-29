// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import type { Toestemming } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample } from '../test/contractExamples';
import { renderPagina, verbodenFetch } from '../test/render';
import { Hoofdinhoud } from './Hoofdinhoud';
import { RouteFout } from './RouteFout';
import { ToestemmingDetailPage } from './ToestemmingDetailPage';

const TOESTEMMINGEN = '/nl/toestemmingen';
const PATROON = '/nl/toestemmingen/:kenmerk';
const opgehaald = () => structuredClone(contractExample('getToestemming', 200)) as Toestemming;
const ingetrokken = () => structuredClone(contractExample('createIntrekking', 201)) as Toestemming;

const toon = (data: Toestemming = opgehaald()) =>
  renderPagina({
    patroon: PATROON,
    pad: `${TOESTEMMINGEN}/${data.kenmerk}`,
    data,
    element: <ToestemmingDetailPage />,
  });

const kaart = (titel: string) =>
  screen.getByRole('heading', { level: 2, name: titel }).closest('section')!;

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ToestemmingDetailPage', () => {
  it('is named after the company, with a breadcrumb through Toestemmingen', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1, name: 'IsolatieGroep Rotterdam' });
    await vi.waitFor(() => expect(kop).toHaveFocus());
    const kruimelpad = screen.getByRole('navigation', { name: 'Kruimelpad' });
    expect(within(kruimelpad).getByRole('link', { name: 'Toestemmingen' })).toHaveAttribute(
      'href',
      TOESTEMMINGEN
    );
    expect(kruimelpad).toHaveTextContent(/^Home.*Toestemmingen.*IsolatieGroep Rotterdam$/);
    expect(kruimelpad).not.toHaveTextContent('Wonen');
    const terug = screen
      .getAllByRole('link', { name: 'Toestemmingen' })
      .filter((link) => !kruimelpad.contains(link));
    expect(terug.map((link) => link.getAttribute('href'))).toEqual([TOESTEMMINGEN]);
  });

  it('shows the status tag beside the title, outside its name', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1 });
    expect(kop).toHaveAccessibleName('IsolatieGroep Rotterdam');
    expect(kop).not.toHaveTextContent('Actief');
    const tag = screen.getByText('Actief');
    expect(kop.contains(tag)).toBe(false);
    expect(kop.parentElement!.contains(tag)).toBe(true);
  });

  it('describes the consent in a data list without a title', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    const lijst = document.querySelector('main dl')!;
    expect(lijst.closest('section')!.querySelector('h2')).toBeNull();
    expect(
      within(lijst as HTMLElement)
        .getAllByRole('term')
        .map((dt) => dt.textContent)
    ).toEqual(['Toestemmings-ID', 'Onderwerp', 'Woning', 'Doel', 'Geldig tot']);
    expect(lijst).toHaveTextContent('Toestemmings-IDTS-2026-1114-9003');
    expect(lijst).toHaveTextContent('OnderwerpGegevens over uw woning (LVG)');
    expect(lijst).toHaveTextContent('WoningVoorbeeldlaan 73 B, 3000 SS Rotterdam');
    expect(lijst).toHaveTextContent('DoelOfferte voor dakisolatie maken');
    expect(lijst).toHaveTextContent('Geldig tot28 november 2026');
  });

  it('lists the shared data sets', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    const sets = kaart('Gedeelde gegevens');
    expect(
      within(sets)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['Woning en dak', 'Huidige isolatie', 'Energiegegevens']);
    expect(sets).toHaveTextContent('U ziet hier niet de gegevens zelf.');
  });

  it('shows each use with its moment, text and purpose', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    const gebruik = kaart('Gebruik');
    const regels = within(gebruik).getAllByRole('listitem');
    expect(regels[0]!.closest('ol')).not.toBeNull();
    expect(regels.map((li) => li.textContent)).toEqual([
      '14 november 2026, 10:14IsolatieGroep Rotterdam heeft gegevens ontvangen van de Landelijke Voorziening Gebouwen en RVO.Voor: Offerte voor dakisolatie maken',
    ]);
  });

  it('says when the consent was not used yet', async () => {
    const data = opgehaald();
    data.gebruik = [];
    toon(data);
    await screen.findByRole('heading', { level: 1 });

    const gebruik = kaart('Gebruik');
    expect(gebruik).toHaveTextContent('Deze toestemming is nog niet gebruikt.');
    expect(within(gebruik).queryByRole('list')).toBeNull();
  });

  it('shows the history in the API order, and no log', async () => {
    toon(ingetrokken());
    await screen.findByRole('heading', { level: 1 });

    const geschiedenis = kaart('Geschiedenis');
    expect(
      within(geschiedenis)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['Uitgegeven14 november 2026, 10:12', 'Ingetrokken19 november 2026, 12:00']);
    expect(screen.queryByRole('heading', { name: 'Logboek' })).not.toBeInTheDocument();
  });

  it('offers withdrawing with the API action trek-in, and the way back to Actief', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    expect(screen.getByRole('link', { name: 'Toestemming intrekken' })).toHaveAttribute(
      'href',
      `${TOESTEMMINGEN}/TS-2026-1114-9003/intrekken`
    );
    expect(screen.getByRole('link', { name: /Terug naar overzicht/ })).toHaveAttribute(
      'href',
      TOESTEMMINGEN
    );
    expect(
      screen.queryByRole('heading', { name: 'Al opgehaalde gegevens verwijderen?' })
    ).not.toBeInTheDocument();
  });

  it('offers no withdrawing without trek-in', async () => {
    const data = opgehaald();
    data.acties = data.acties.filter((a) => a.type !== 'trek-in');
    toon(data);
    await screen.findByRole('heading', { level: 1 });

    expect(screen.queryByRole('link', { name: 'Toestemming intrekken' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the AVG box for a withdrawn consent with fetched data, back to Verlopen', async () => {
    toon(ingetrokken());
    const kop = await screen.findByRole('heading', { level: 1 });

    expect(within(kop.parentElement!).getByText('Ingetrokken')).toBeInTheDocument();
    const avg = kaart('Al opgehaalde gegevens verwijderen?');
    expect(avg).toHaveTextContent(
      'Op 14 november 2026 heeft IsolatieGroep Rotterdam al gegevens opgehaald.'
    );
    expect(
      within(avg).getByRole('link', { name: 'privacy@isolatiegroep-rotterdam.example' })
    ).toHaveAttribute('href', 'mailto:privacy@isolatiegroep-rotterdam.example');
    expect(screen.queryByRole('link', { name: 'Toestemming intrekken' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terug naar overzicht/ })).toHaveAttribute(
      'href',
      `${TOESTEMMINGEN}?tab=verlopen`
    );
  });

  it('leads an expired consent back to Verlopen, without the AVG box', async () => {
    const verlopen = opgehaald();
    verlopen.status = 'verlopen';
    verlopen.groep = 'verlopen';
    verlopen.acties = verlopen.acties.filter((a) => a.type !== 'trek-in');
    toon(verlopen);
    await screen.findByRole('heading', { level: 1 });

    expect(
      screen.queryByRole('heading', { name: 'Al opgehaalde gegevens verwijderen?' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terug naar overzicht/ })).toHaveAttribute(
      'href',
      `${TOESTEMMINGEN}?tab=verlopen`
    );
  });

  it('leads back to the tab of the API group, not of the status', async () => {
    const data = opgehaald();
    data.status = 'actief';
    data.groep = 'verlopen';
    toon(data);
    await screen.findByRole('heading', { level: 1 });

    expect(screen.getByRole('link', { name: /Terug naar overzicht/ })).toHaveAttribute(
      'href',
      `${TOESTEMMINGEN}?tab=verlopen`
    );
  });

  it('says a consent it does not know is not found, with the way back to Toestemmingen', async () => {
    const router = createMemoryRouter(
      [
        {
          element: <Hoofdinhoud />,
          children: [
            {
              errorElement: <RouteFout />,
              children: [
                {
                  path: PATROON,
                  loader: () => {
                    throw new ApiError({ status: 404, title: 'Niet gevonden', burgerActie: '' });
                  },
                  element: <ToestemmingDetailPage />,
                },
              ],
            },
          ],
        },
      ],
      { initialEntries: [`${TOESTEMMINGEN}/TS-onbekend`] }
    );
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Deze toestemming is niet gevonden' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Naar Toestemmingen/ })).toHaveAttribute(
      'href',
      TOESTEMMINGEN
    );
  });

  it.each([
    ['fetched', opgehaald],
    ['withdrawn', ingetrokken],
  ])('has no axe violations when %s', async (_, data) => {
    toon(data());
    await screen.findByRole('heading', { level: 1 });

    await expectNoAxeViolations(document.body);
  });
});
