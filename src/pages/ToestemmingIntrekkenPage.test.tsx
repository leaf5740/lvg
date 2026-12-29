// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api/client';
import type { Toestemming } from '../api/schemas';
import { expectNoAxeViolations } from '../test/axe';
import { contractExample } from '../test/contractExamples';
import { verbodenFetch } from '../test/render';
import { Hoofdinhoud } from './Hoofdinhoud';
import {
  ToestemmingIntrekkenPage,
  intrekkenAction,
  intrekkenLoader,
} from './ToestemmingIntrekkenPage';

const TOESTEMMINGEN = '/nl/toestemmingen';
const KENMERK = 'TS-2026-1114-9003';
const opgehaald = () => structuredClone(contractExample('getToestemming', 200)) as Toestemming;
const ingetrokken = () => structuredClone(contractExample('createIntrekking', 201)) as Toestemming;

type TrekIn = (kenmerk: string) => Promise<Toestemming>;

function toon(trekIn: TrekIn = vi.fn(() => Promise.resolve(ingetrokken()))) {
  const router = createMemoryRouter(
    [
      {
        element: <Hoofdinhoud />,
        children: [
          {
            path: '/nl/toestemmingen/:kenmerk/intrekken',
            loader: () => intrekkenLoader(KENMERK, () => Promise.resolve(opgehaald())),
            action: () => intrekkenAction(KENMERK, trekIn),
            element: <ToestemmingIntrekkenPage />,
          },
          { path: '*', element: <p>Andere pagina</p> },
        ],
      },
    ],
    { initialEntries: [`${TOESTEMMINGEN}/${KENMERK}/intrekken`] }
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

describe('intrekkenLoader', () => {
  it('sends the citizen back to the consent when the API offers no withdrawal', async () => {
    const antwoord = await intrekkenLoader(KENMERK, () => Promise.resolve(ingetrokken()));

    expect(antwoord).toBeInstanceOf(Response);
    expect((antwoord as Response).headers.get('Location')).toBe(`${TOESTEMMINGEN}/${KENMERK}`);
  });
});

describe('ToestemmingIntrekkenPage', () => {
  it('has a title and a breadcrumb through the company', async () => {
    toon();

    const kop = await screen.findByRole('heading', { level: 1, name: 'Toestemming intrekken?' });
    await vi.waitFor(() => expect(kop).toHaveFocus());
    const kruimelpad = screen.getByRole('navigation', { name: 'Kruimelpad' });
    expect(
      within(kruimelpad).getByRole('link', { name: 'IsolatieGroep Rotterdam' })
    ).toHaveAttribute('href', `${TOESTEMMINGEN}/${KENMERK}`);
    expect(kruimelpad).toHaveTextContent(
      /^Home.*Toestemmingen.*IsolatieGroep Rotterdam.*Intrekken$/
    );
  });

  it('asks for confirmation and says what happens', async () => {
    toon();

    const lead = await screen.findByText(/^U staat op het punt uw toestemming aan/);
    expect(lead).toHaveClass('utrecht-paragraph--lead');
    expect(lead).toHaveTextContent(
      'U staat op het punt uw toestemming aan IsolatieGroep Rotterdam in te trekken.'
    );
    expect(within(lead).getByText('IsolatieGroep Rotterdam').tagName).toBe('STRONG');
    expect(document.querySelector('main dl')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(
      within(lead.closest('section')!)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual([
      'IsolatieGroep Rotterdam kan vanaf dat moment uw gegevens niet meer opvragen.',
      'Gegevens die het bedrijf al heeft, blijven bij het bedrijf. U kunt het bedrijf vragen ze te verwijderen.',
      'Lopende processen kunnen hierdoor stagneren.',
      'U kunt later opnieuw toestemming geven via dezelfde dienst.',
    ]);
    const knoppen = [
      screen.getByRole('button', { name: 'Ja, intrekken' }),
      screen.getByRole('link', { name: 'Annuleren' }),
    ];
    expect(knoppen[1]).toHaveAttribute('href', `${TOESTEMMINGEN}/${KENMERK}`);
    // The primary first, also on a phone.
    expect(
      knoppen[0]!.compareDocumentPosition(knoppen[1]!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('withdraws and goes on to the confirmation', async () => {
    const user = userEvent.setup();
    const trekIn = vi.fn(() => Promise.resolve(ingetrokken()));
    const router = toon(trekIn);

    await user.click(await screen.findByRole('button', { name: 'Ja, intrekken' }));

    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe(`${TOESTEMMINGEN}/${KENMERK}/ingetrokken`)
    );
    expect(trekIn).toHaveBeenCalledWith(KENMERK);
  });

  it('says what to do when it can no longer be withdrawn, without the button', async () => {
    const user = userEvent.setup();
    toon(() =>
      Promise.reject(
        new ApiError({
          status: 409,
          title: 'Toestemming niet in te trekken',
          burgerActie: 'Deze toestemming is al ingetrokken of verlopen. Bekijk het overzicht.',
        })
      )
    );

    await user.click(await screen.findByRole('button', { name: 'Ja, intrekken' }));

    const melding = await screen.findByRole('alert');
    expect(melding).toHaveTextContent('Deze toestemming is al ingetrokken of verlopen.');
    await vi.waitFor(() => expect(melding.closest('[tabindex]')).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Ja, intrekken' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terug' })).toHaveAttribute(
      'href',
      `${TOESTEMMINGEN}/${KENMERK}`
    );
  });

  it('has no axe violations', async () => {
    toon();
    await screen.findByRole('heading', { level: 1 });

    await expectNoAxeViolations(document.body);
  });
});
