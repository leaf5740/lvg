// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Toestemming } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample } from '../test/contractExamples';
import { verbodenFetch } from '../test/render';
import { Hoofdinhoud } from './Hoofdinhoud';
import { ToestemmingIngetrokkenPage, ingetrokkenLoader } from './ToestemmingIngetrokkenPage';

const TOESTEMMINGEN = '/nl/toestemmingen';
const KENMERK = 'TS-2026-1114-9003';
const opgehaald = () => structuredClone(contractExample('getToestemming', 200)) as Toestemming;
const ingetrokken = () => structuredClone(contractExample('createIntrekking', 201)) as Toestemming;

function toon(data: Toestemming = ingetrokken()) {
  const router = createMemoryRouter(
    [
      {
        element: <Hoofdinhoud />,
        children: [
          {
            path: '/nl/toestemmingen/:kenmerk/ingetrokken',
            loader: () => ingetrokkenLoader(KENMERK, () => Promise.resolve(data)),
            element: <ToestemmingIngetrokkenPage />,
          },
          { path: '*', element: <p>Andere pagina</p> },
        ],
      },
    ],
    { initialEntries: [`${TOESTEMMINGEN}/${KENMERK}/ingetrokken`] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  vi.stubGlobal('fetch', verbodenFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ingetrokkenLoader', () => {
  it('sends the citizen to the consent unless it is withdrawn', async () => {
    const antwoord = await ingetrokkenLoader(KENMERK, () => Promise.resolve(opgehaald()));

    expect(antwoord).toBeInstanceOf(Response);
    expect((antwoord as Response).headers.get('Location')).toBe(`${TOESTEMMINGEN}/${KENMERK}`);
  });
});

describe('ToestemmingIngetrokkenPage', () => {
  it('confirms the withdrawal and says where the consent is now', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1, name: 'Toestemming ingetrokken' });
    await vi.waitFor(() => expect(kop).toHaveFocus());
    const melding = screen
      .getByText(/kan deze gegevens niet meer ophalen/)
      .closest('.utrecht-alert')!;
    expect(melding).toHaveClass('utrecht-alert--ok');
    expect(melding).toHaveTextContent(
      'IsolatieGroep Rotterdam kan deze gegevens niet meer ophalen. Het toestemmingsregister is direct bijgewerkt; bij een volgende aanvraag krijgt IsolatieGroep Rotterdam een weigering.'
    );
    const waar = screen.getByText(/^De toestemming staat nu in het overzicht onder/);
    expect(waar).toHaveTextContent('De toestemming staat nu in het overzicht onder Verlopen.');
    expect(within(waar).getByText('Verlopen').tagName).toBe('STRONG');
    expect(document.querySelector('main dl:not(section dl)')).toBeNull();
    const terug = screen.getByRole('link', { name: 'Terug naar overzicht' });
    expect(terug).toHaveAttribute('href', `${TOESTEMMINGEN}?tab=verlopen`);
    expect(terug).toHaveClass('utrecht-button--primary-action');
  });

  it('has the breadcrumb Home › Toestemmingen › Ingetrokken', async () => {
    toon();

    await screen.findByRole('heading', { level: 1, name: 'Toestemming ingetrokken' });
    const kruimelpad = screen.getByRole('navigation', { name: 'Kruimelpad' });
    expect(within(kruimelpad).getByRole('link', { name: 'Toestemmingen' })).toHaveAttribute(
      'href',
      TOESTEMMINGEN
    );
    expect(kruimelpad).toHaveTextContent(/^Home.*Toestemmingen.*Ingetrokken$/);
    expect(kruimelpad).not.toHaveTextContent('IsolatieGroep Rotterdam');
  });

  it('explains the AVG rights with a mail link when the company already fetched data', async () => {
    toon();

    const avg = (
      await screen.findByRole('heading', { level: 2, name: 'Al opgehaalde gegevens verwijderen?' })
    ).closest('section')!;
    expect(avg).toHaveTextContent('Dat is uw recht volgens de privacywet (AVG).');
    expect(avg).toHaveTextContent('ContactPrivacyfunctionaris');
    expect(
      within(avg).getByRole('link', { name: 'privacy@isolatiegroep-rotterdam.example' })
    ).toHaveAttribute('href', 'mailto:privacy@isolatiegroep-rotterdam.example');
  });

  it('shows no AVG box when nothing was fetched', async () => {
    const zonder = ingetrokken();
    delete zonder.opgehaaldeGegevens;
    toon(zonder);

    await screen.findByRole('heading', { level: 1 });
    expect(
      screen.queryByRole('heading', { name: 'Al opgehaalde gegevens verwijderen?' })
    ).not.toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    await expectNoAxeViolations(document.body);
  });
});
