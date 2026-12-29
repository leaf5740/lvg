// 10d. Toestemming ingetrokken (spec, section 10): the GBO demo's confirmation, where the consent
// is now, and, when the company already fetched data, what the citizen can do under the AVG
// (FR-24, FR-25). Only for a withdrawn consent: any other status returns to the consent (10b).
import { LuxParagraph } from '@lux-design-system/components-react';
import { redirect, useLoaderData } from 'react-router';

import type { Toestemming } from '../api/schemas';
import { haalToestemming } from '../api/wonen';
import { ContentCard } from '../components/ContentCard';
import { KnopLink } from '../components/KnopLink';
import { Melding } from '../components/Melding';
import { PageTitle } from '../components/PageTitle';
import { AvgKader } from '../features/toestemmingen/AvgKader';
import {
  KRUIMELPAD_LABEL,
  kruimelsToestemmingen,
  TOESTEMMINGEN,
  TOESTEMMINGEN_PAD,
  toestemmingenTabPad,
  toestemmingPad,
} from './paginaKader';

const TITEL = 'Toestemming ingetrokken';

export async function ingetrokkenLoader(
  kenmerk: string,
  haal: (kenmerk: string) => Promise<Toestemming> = haalToestemming
): Promise<Toestemming | Response> {
  const toestemming = await haal(kenmerk);
  return toestemming.status === 'ingetrokken' ? toestemming : redirect(toestemmingPad(kenmerk));
}

export function ToestemmingIngetrokkenPage() {
  const t = useLoaderData<Toestemming>();

  return (
    <>
      <PageTitle
        titel={TITEL}
        kruimelpad={{
          label: KRUIMELPAD_LABEL,
          items: kruimelsToestemmingen(undefined, 'Ingetrokken'),
        }}
        terug={{ tekst: TOESTEMMINGEN.tekst, naar: TOESTEMMINGEN_PAD }}
      />
      <ContentCard>
        <Melding type="ok">
          <LuxParagraph>
            <strong>{t.gedeeldMet}</strong>
            {` kan deze gegevens niet meer ophalen. Het toestemmingsregister is direct bijgewerkt; bij een volgende aanvraag krijgt ${t.gedeeldMet} een weigering.`}
          </LuxParagraph>
        </Melding>
        <LuxParagraph>
          De toestemming staat nu in het overzicht onder <strong>Verlopen</strong>.
        </LuxParagraph>
        {t.opgehaaldeGegevens && <AvgKader gegevens={t.opgehaaldeGegevens} />}
        <div>
          <KnopLink naar={toestemmingenTabPad('verlopen')}>Terug naar overzicht</KnopLink>
        </div>
      </ContentCard>
    </>
  );
}
