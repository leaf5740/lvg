import { afterEach, describe, expect, it, vi } from 'vitest';

import { expectValidResponse } from '../../test/contract.js';
import { withoutRoofData } from '../../test/roofData.js';
import { contract } from '../core/contract.js';
import { handle } from '../core/router.js';

const get = (path, headers = {}) => handle({ method: 'GET', path, headers });

afterEach(() => {
  vi.useRealTimers();
});

describe('GET /woningen/{id}/energielabel', () => {
  it('returns the label, dates, documents, contact and the roof insulation action', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-19T12:00:00Z'), toFake: ['Date'] });
    const response = await get('/api/v1/woningen/w-7f3a/energielabel');

    expect(response.status).toBe(200);
    expectValidResponse('getEnergielabel', response);
    const body = response.body;
    expect(body.label).toEqual({ klasse: 'C', naam: 'C' });
    expect(body.objectAanduiding).toBe('woning');
    expect(body).toMatchObject({
      registratiedatum: '2021-02-04',
      opnamedatum: '2020-12-06',
      geldigTot: '2030-12-06',
      geldigheid: 'geldig',
    });
    expect(body.labelDocument.tekst).toBe('Energielabel C 3000SS 73 B (pdf)');
    expect(body.opnamegegevens.tekst).toBe('Opnamegegevens (pdf)');
    expect(body.isde.link).toMatchObject({ extern: true });
    expect(body.contact.organisatie).toBe('Rijksdienst voor Ondernemend Nederland (RVO)');
    expect(body.acties).toEqual([
      { type: 'bekijk-dakisolatie', href: '/api/v1/woningen/w-7f3a/dakisolatie' },
    ]);
  });

  it('decides validity from the dates: expired after the end date', async () => {
    vi.useFakeTimers({ now: new Date('2030-12-07T12:00:00Z'), toFake: ['Date'] });
    const response = await get('/api/v1/woningen/w-7f3a/energielabel');

    expect(response.body.geldigheid).toBe('verlopen');
    expectValidResponse('getEnergielabel', response);
  });

  it('says an expired label is no longer valid, and what to do, in RVO wording (#45)', async () => {
    vi.useFakeTimers({ now: new Date('2030-12-07T12:00:00Z'), toFake: ['Date'] });
    const response = await get('/api/v1/woningen/w-7f3a/energielabel');

    expect(response.body.geldigheidTekst).toBe('Niet meer geldig');
    expect(response.body.geldigheidMelding).toEqual({
      titel: 'Dit energielabel is niet meer geldig.',
      tekst:
        'Verkoopt of verhuurt u uw woning? Dan heeft u een nieuw energielabel nodig. Een EP-adviseur maakt het nieuwe label voor u.',
    });
  });

  it("gives the contract's expired example, with the clock on 7 December 2030", async () => {
    vi.useFakeTimers({ now: new Date('2030-12-07T12:00:00Z'), toFake: ['Date'] });
    // The examples show the scenario with three properties, as the first one does.
    vi.stubEnv('LVG_SCENARIOS', 'on');
    const response = await get('/api/v1/woningen/w-7f3a/energielabel', {
      'X-LVG-Scenario': 'drie-woningen',
    });
    vi.unstubAllEnvs();
    const voorbeeld =
      contract.paths['/woningen/{woningId}/energielabel'].get.responses['200'].content[
        'application/json'
      ].examples.energielabelVerlopen.value;

    expect(response.body).toEqual(voorbeeld);
  });

  it('is still valid on the end date itself, without a validity text or message', async () => {
    vi.useFakeTimers({ now: new Date('2030-12-06T12:00:00Z'), toFake: ['Date'] });
    const response = await get('/api/v1/woningen/w-7f3a/energielabel');

    expect(response.body.geldigheid).toBe('geldig');
    expect(response.body).not.toHaveProperty('geldigheidTekst');
    expect(response.body).not.toHaveProperty('geldigheidMelding');
  });

  it('offers no roof insulation action for a property without building data', async () => {
    withoutRoofData('w-7f3a');
    const response = await get('/api/v1/woningen/w-7f3a/energielabel');

    expect(response.status).toBe(200);
    expectValidResponse('getEnergielabel', response);
    expect(response.body.acties).toEqual([]);
  });

  it.each(['w-7f3a', 'w-2c91', 'w-b04e'])(
    'offers the roof insulation action for %s of the three properties',
    async (id) => {
      vi.stubEnv('LVG_SCENARIOS', 'on');
      const response = await get(`/api/v1/woningen/${id}/energielabel`, {
        'X-LVG-Scenario': 'drie-woningen',
      });
      vi.unstubAllEnvs();

      expectValidResponse('getEnergielabel', response);
      expect(response.body.acties).toEqual([
        { type: 'bekijk-dakisolatie', href: `/api/v1/woningen/${id}/dakisolatie` },
      ]);
    }
  );

  it('answers 404 for an unknown property', async () => {
    const response = await get('/api/v1/woningen/w-0000/energielabel');
    expect(response.status).toBe(404);
    expectValidResponse('getEnergielabel', response);
  });
});
