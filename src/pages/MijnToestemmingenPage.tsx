// 10a. Mijn toestemmingen (spec, section 10): all of the citizen's consents to companies, across
// properties, in the tabs Actief and Verlopen, a CSV download of the whole overview when the API
// offers it, and the questions of the GBO demo. The tab follows from the API's `groep`; the page
// never derives a group or a status from `status` or a date. It only counts the rows per group.
import { LuxParagraph } from '@lux-design-system/components-react';
import { useLoaderData, useSearchParams } from 'react-router';

import type { ToestemmingenOverzicht } from '../api/schemas';
import { haalToestemmingenCsv } from '../api/wonen';
import { ContentCard } from '../components/ContentCard';
import { PageTitle } from '../components/PageTitle';
import { DownloadKnop } from '../features/toestemmingen/DownloadKnop';
import { ToestemmingenLijst } from '../features/toestemmingen/ToestemmingenLijst';
import {
  type ToestemmingenTab,
  ToestemmingenTabs,
} from '../features/toestemmingen/ToestemmingenTabs';
import styles from './MijnToestemmingenPage.module.scss';
import { HOME, KRUIMELPAD_LABEL, kruimelsToestemmingen, toestemmingPad } from './paginaKader';
import { Vragenkaart } from './paginaOnderdelen';

const TITEL = 'Mijn toestemmingen';

const PER_TAB = {
  actief: {
    kolommen: ['Afnemer', 'Onderwerp', 'Geldig tot'],
    labelZichtbaar: false,
    leeg: 'U heeft geen actieve toestemmingen.',
  },
  verlopen: {
    kolommen: ['Afnemer', 'Onderwerp', 'Status'],
    labelZichtbaar: true,
    leeg: 'U heeft geen verlopen of ingetrokken toestemmingen.',
  },
} satisfies Record<
  ToestemmingenTab,
  { kolommen: [string, string, string]; labelZichtbaar: boolean; leeg: string }
>;

type Props = { haalCsv?: () => Promise<Blob> };

export function MijnToestemmingenPage({ haalCsv = haalToestemmingenCsv }: Props) {
  const { toestemmingen, acties, veelgesteldeVragen } = useLoaderData<ToestemmingenOverzicht>();
  const [zoek] = useSearchParams();
  // Any other value than `verlopen` shows Actief (spec, 10a).
  const open: ToestemmingenTab = zoek.get('tab') === 'verlopen' ? 'verlopen' : 'actief';
  const inGroep = (groep: ToestemmingenTab) => toestemmingen.filter((t) => t.groep === groep);
  const rijen = inGroep(open);
  const tab = PER_TAB[open];
  const download = acties.find((actie) => actie.type === 'download-overzicht');

  return (
    <>
      <PageTitle
        titel={TITEL}
        kruimelpad={{ label: KRUIMELPAD_LABEL, items: kruimelsToestemmingen() }}
        terug={HOME}
      />
      <ContentCard className={styles.kaart}>
        <ToestemmingenTabs
          open={open}
          aantallen={{ actief: inGroep('actief').length, verlopen: inGroep('verlopen').length }}
        />
        {rijen.length > 0 ? (
          <ToestemmingenLijst
            toestemmingen={rijen.map((t) => ({ ...t, naar: toestemmingPad(t.kenmerk) }))}
            kolommen={tab.kolommen}
            labelZichtbaar={tab.labelZichtbaar}
          />
        ) : (
          <LuxParagraph className={styles.leeg}>{tab.leeg}</LuxParagraph>
        )}
        {download && (
          <DownloadKnop
            tekst={download.tekst ?? 'Download overzicht (CSV)'}
            bestandsnaam="toestemmingen.csv"
            haal={haalCsv}
          />
        )}
      </ContentCard>
      <Vragenkaart vragen={veelgesteldeVragen} />
    </>
  );
}
