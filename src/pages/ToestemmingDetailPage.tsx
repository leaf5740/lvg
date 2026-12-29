// 10b. Toestemming voor [gedeeldMet] (spec, section 10), in the order of the GBO demo: what the
// consent covers, the shared data, its use and its history, then withdrawing it when the API
// offers that, and the way back to the tab of its group. A withdrawn consent whose data was
// already fetched shows what the citizen can still do under the AVG.
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData } from 'react-router';

import { routeVoorActie } from '../api/acties';
import type { Toestemming } from '../api/schemas';
import { ContentCard } from '../components/ContentCard';
import { DataList } from '../components/DataList';
import { KnopLink } from '../components/KnopLink';
import { Koppeling } from '../components/Koppeling';
import { PageTitle } from '../components/PageTitle';
import { StatusLabel } from '../components/StatusLabel';
import { AvgKader } from '../features/toestemmingen/AvgKader';
import { Gebruik } from '../features/toestemmingen/Gebruik';
import { Geschiedenis } from '../features/toestemmingen/Geschiedenis';
import { formatDatum } from '../lib/format';
import {
  KRUIMELPAD_LABEL,
  kruimelsToestemmingen,
  TOESTEMMINGEN,
  TOESTEMMINGEN_PAD,
  toestemmingenTabPad,
} from './paginaKader';
import styles from './ToestemmingDetailPage.module.scss';

export function ToestemmingDetailPage() {
  const t = useLoaderData<Toestemming>();
  const trekIn = t.acties.find((actie) => actie.type === 'trek-in');
  const intrekken = trekIn && routeVoorActie(trekIn, { kenmerk: t.kenmerk });

  return (
    <>
      <PageTitle
        titel={t.gedeeldMet}
        kruimelpad={{ label: KRUIMELPAD_LABEL, items: kruimelsToestemmingen(t) }}
        terug={{ tekst: TOESTEMMINGEN.tekst, naar: TOESTEMMINGEN_PAD }}
        bijTitel={<StatusLabel status={t.status} tekst={t.statusTekst} />}
      />
      <ContentCard>
        <DataList
          items={[
            { label: 'Toestemmings-ID', waarde: t.kenmerk },
            { label: 'Onderwerp', waarde: t.onderwerp },
            { label: 'Woning', waarde: t.woning.adres },
            { label: 'Doel', waarde: t.doel },
            { label: t.datum.label, waarde: formatDatum(t.datum.waarde) },
          ]}
        />
      </ContentCard>
      <ContentCard titel="Gedeelde gegevens">
        <ul className={styles.sets}>
          {t.gegevenssets.map((set) => (
            <li key={set}>{set}</li>
          ))}
        </ul>
        <p className={styles.klein}>U ziet hier niet de gegevens zelf.</p>
      </ContentCard>
      <ContentCard titel="Gebruik">
        {t.gebruik.length > 0 ? (
          <Gebruik regels={t.gebruik} doel={t.doel} />
        ) : (
          <LuxParagraph>Deze toestemming is nog niet gebruikt.</LuxParagraph>
        )}
      </ContentCard>
      <ContentCard titel="Geschiedenis">
        <Geschiedenis regels={t.geschiedenis} />
      </ContentCard>
      {t.status === 'ingetrokken' && t.opgehaaldeGegevens && (
        <AvgKader gegevens={t.opgehaaldeGegevens} />
      )}
      <div className={styles.acties}>
        {trekIn && intrekken && 'naar' in intrekken && (
          <KnopLink naar={intrekken.naar} soort="secundair">
            {trekIn.tekst ?? 'Toestemming intrekken'}
          </KnopLink>
        )}
        <Koppeling doel={{ naar: toestemmingenTabPad(t.groep) }} pijl opAchtergrond>
          Terug naar overzicht
        </Koppeling>
      </div>
    </>
  );
}
