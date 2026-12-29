// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { alleenAnderTabblad, routes } from './routes';
import { expectNoAxeViolations } from './test/axe';
import { contractExample } from './test/contractExamples';

const json = (status: number, body: unknown, type = 'application/json') =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': type } })
  );

// Answers each API path with the contract's example for it.
const api = vi.fn((url: string) => {
  if (url === '/api/v1/wonen') return json(200, contractExample('getWonen', 200));
  if (url === '/api/v1/woningen') return json(200, contractExample('listWoningen', 200));
  return json(404, contractExample('getWoning', 404), 'application/problem+json');
});

const toon = (pad: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [pad] });
  render(<RouterProvider router={router} />);
  return router;
};

afterEach(() => {
  vi.unstubAllGlobals();
  api.mockClear();
});

describe('routes', () => {
  it('sends / to Wonen', async () => {
    vi.stubGlobal('fetch', api);

    const router = toon('/');

    await screen.findByRole('heading', { level: 1 });
    expect(router.state.location.pathname).toBe('/nl/wonen');
    expect(api).toHaveBeenCalledWith('/api/v1/wonen', expect.anything());
  });

  it('shows "Pagina niet gevonden" for an unknown path', async () => {
    vi.stubGlobal('fetch', api);

    toon('/nl/bestaat-niet');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pagina niet gevonden' })
    ).toBeInTheDocument();
    expect(screen.getByText('Deze pagina bestaat niet (meer).')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Naar Wonen/ })).toHaveAttribute('href', '/nl/wonen');
    await expectNoAxeViolations(document.body);
  });

  it('shows "Deze woning is niet gevonden" when the API answers 404', async () => {
    vi.stubGlobal('fetch', api);

    toon('/nl/wonen/koopwoningen/w-0000');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Deze woning is niet gevonden' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Naar Koopwoningen/ })).toHaveAttribute(
      'href',
      '/nl/wonen/koopwoningen'
    );
  });

  it("shows the API's next step and retries when asked", async () => {
    const user = userEvent.setup();
    const kapot = vi.fn(() =>
      json(
        503,
        {
          type: 'about:blank',
          title: 'Gegevens niet beschikbaar',
          status: 503,
          burgerActie: 'Probeer het later opnieuw.',
        },
        'application/problem+json'
      )
    );
    vi.stubGlobal('fetch', kapot);

    toon('/nl/wonen/koopwoningen');

    expect(await screen.findByText('Probeer het later opnieuw.')).toBeInTheDocument();
    expect(screen.getByText('Gegevens niet beschikbaar')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Probeer opnieuw' }));
    expect(kapot).toHaveBeenCalledTimes(2);
    await expectNoAxeViolations(document.body);
  });

  it('says the data is loading while the first page loads', async () => {
    const waarschuwing = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {}))
    );

    toon('/nl/wonen');

    expect(await screen.findByText('Gegevens laden…')).toBeInTheDocument();
    expect(JSON.stringify(waarschuwing.mock.calls)).not.toContain('HydrateFallback');
    waarschuwing.mockRestore();
  });

  // Part 5: Toestemmingen moved out of Wonen; old addresses lead to the same page there, and
  // replace their history entry, so Back does not return to the redirect.
  it.each([
    ['/nl/wonen/beheer-gegevens', '/nl/toestemmingen'],
    ['/nl/wonen/beheer-gegevens/', '/nl/toestemmingen'],
    ['/nl/wonen/beheer-gegevens/TS-2026-1126-9003', '/nl/toestemmingen/TS-2026-1126-9003'],
    [
      '/nl/wonen/beheer-gegevens/TS-2026-1126-9003/intrekken',
      '/nl/toestemmingen/TS-2026-1126-9003/intrekken',
    ],
    [
      '/nl/wonen/beheer-gegevens/TS-2026-1126-9003/ingetrokken',
      '/nl/toestemmingen/TS-2026-1126-9003/ingetrokken',
    ],
    ['/nl/wonen/beheer-gegevens?tab=verlopen', '/nl/toestemmingen?tab=verlopen'],
  ])('sends the old address %s to %s', async (oud, nieuw) => {
    vi.stubGlobal('fetch', api);

    const router = toon(oud);

    await vi.waitFor(() =>
      expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(nieuw)
    );
    expect(router.state.historyAction).toBe('REPLACE');
  });

  // MijnOverheid may mount the pages under its own base path (VITE_BASE_PATH, main.tsx).
  it('keeps the base path, the kenmerk and the query when it sends an old address on', async () => {
    vi.stubGlobal('fetch', api);
    const router = createMemoryRouter(routes, {
      basename: '/mo',
      initialEntries: ['/mo/nl/wonen/beheer-gegevens/TS-2026-1126-9003/intrekken?van=oud'],
    });
    render(<RouterProvider router={router} />);

    await vi.waitFor(() =>
      expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
        '/mo/nl/toestemmingen/TS-2026-1126-9003/intrekken?van=oud'
      )
    );
    expect(router.state.historyAction).toBe('REPLACE');
  });

  // 10a: the tab is in the query; switching it shows the same data, so the overview is not
  // fetched again, and focus stays on the chosen tab.
  it('switches the tab of the overview without fetching it again', async () => {
    const user = userEvent.setup();
    const metOverzicht = vi.fn((url: string) =>
      url === '/api/v1/toestemmingen'
        ? json(200, contractExample('listToestemmingen', 200))
        : api(url)
    );
    vi.stubGlobal('fetch', metOverzicht);
    const overzichtOpgehaald = () =>
      metOverzicht.mock.calls.filter(([url]) => url === '/api/v1/toestemmingen').length;
    const router = toon('/nl/toestemmingen');
    await screen.findByRole('heading', { level: 1, name: 'Mijn toestemmingen' });
    expect(overzichtOpgehaald()).toBe(1);

    const tabs = screen.getByRole('navigation', { name: 'Soort toestemmingen' });
    await user.click(within(tabs).getByRole('link', { name: 'Verlopen (2)' }));

    await vi.waitFor(() => expect(router.state.location.search).toBe('?tab=verlopen'));
    await vi.waitFor(() => expect(router.state.navigation.state).toBe('idle'));
    const verlopen = within(tabs).getByRole('link', { name: 'Verlopen (2)' });
    expect(verlopen).toHaveAttribute('aria-current', 'page');
    expect(verlopen).toHaveFocus();
    await user.click(within(tabs).getByRole('link', { name: 'Actief (2)' }));
    await vi.waitFor(() => expect(router.state.location.search).toBe(''));
    expect(within(tabs).getByRole('link', { name: 'Actief (2)' })).toHaveFocus();
    expect(overzichtOpgehaald()).toBe(1);
  });

  const VERLOPEN_PAD = '/nl/toestemmingen?tab=verlopen';

  it.each([
    ['only the tab changes', '/nl/toestemmingen', '/nl/toestemmingen?tab=verlopen', false],
    ['the tab goes back to Actief', '/nl/toestemmingen?tab=verlopen', '/nl/toestemmingen', false],
    ['another parameter changes', '/nl/toestemmingen', '/nl/toestemmingen?x=1', true],
    ['the path changes', '/nl/toestemmingen/TS-1', '/nl/toestemmingen', true],
    ['the address stays the same', '/nl/toestemmingen?tab=verlopen', VERLOPEN_PAD, true],
  ])('revalidates the overview when %s', (_, van, naar, verwacht) => {
    const url = (pad: string) => new URL(pad, 'http://localhost');
    expect(
      alleenAnderTabblad({
        currentUrl: url(van),
        nextUrl: url(naar),
        defaultShouldRevalidate: true,
      })
    ).toBe(verwacht);
  });

  it('leads back to Toestemmingen when a consent is not found there', async () => {
    vi.stubGlobal('fetch', api);

    toon('/nl/toestemmingen/TS-onbekend');

    const kop = await screen.findByRole('heading', {
      level: 1,
      name: 'Deze toestemming is niet gevonden',
    });
    expect(kop).toBeInTheDocument();
    const kruimelpad = screen.getByRole('navigation', { name: 'Kruimelpad' });
    expect(within(kruimelpad).getByRole('link', { name: 'Toestemmingen' })).toHaveAttribute(
      'href',
      '/nl/toestemmingen'
    );
    expect(kruimelpad).toHaveTextContent(
      /^Home.*Toestemmingen.*Deze toestemming is niet gevonden$/
    );
    expect(kruimelpad).not.toHaveTextContent('Wonen');
    expect(screen.getByRole('link', { name: /Naar Toestemmingen/ })).toHaveAttribute(
      'href',
      '/nl/toestemmingen'
    );
    await expectNoAxeViolations(document.body);
  });

  it.each([
    ['/nl/toestemmingen', 'Toestemmingen', '/nl/toestemmingen'],
    ['/nl/toestemmingen/TS-2026-1126-9003', 'Toestemmingen', '/nl/toestemmingen'],
    ['/nl/wonen/koopwoningen', 'Wonen', '/nl/wonen'],
  ])('shows an error at %s under its own section, %s', async (pad, sectie, naar) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        json(
          503,
          {
            type: 'about:blank',
            title: 'Gegevens niet beschikbaar',
            status: 503,
            burgerActie: 'Probeer het later opnieuw.',
          },
          'application/problem+json'
        )
      )
    );

    toon(pad);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Er ging iets mis' })
    ).toBeVisible();
    const kruimelpad = screen.getByRole('navigation', { name: 'Kruimelpad' });
    expect(within(kruimelpad).getByRole('link', { name: sectie })).toHaveAttribute('href', naar);
    expect(kruimelpad).toHaveTextContent(new RegExp(`^Home.*${sectie}.*Er ging iets mis$`));
    // The back link (mobile) leads to the same section.
    const terug = screen
      .getAllByRole('link', { name: sectie })
      .filter((link) => !kruimelpad.contains(link));
    expect(terug).toHaveLength(1);
    expect(terug[0]).toHaveAttribute('href', naar);
  });

  it('shows "Nog niet beschikbaar" for a placeholder link', async () => {
    vi.stubGlobal('fetch', api);

    toon('/nl/wonen/nog-niet-beschikbaar');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nog niet beschikbaar' })
    ).toBeInTheDocument();
    expect(screen.getByText('Deze pagina is nog in ontwikkeling.')).toBeInTheDocument();
  });
});
