// 8c. Toestemming geregistreerd (spec, section 8; wireframe 2c, with the GBO demo's title and
// sentence from Part 5): a check mark and one lead sentence that says where to withdraw
// (Toestemmingen, in the side menu), what was shared with whom and until when in a shaded
// summary, and the way back to the property as a button. The H1 is the heading; the card
// repeats none.
import { useLoaderData } from 'react-router';

import { routeVoorActie } from '../api/acties';
import type { Toestemming } from '../api/schemas';
import { ContentCard } from '../components/ContentCard';
import { DataList } from '../components/DataList';
import { Vinkje } from '../components/icons';
import { KnopLink } from '../components/KnopLink';
import { Koppeling } from '../components/Koppeling';
import { PageTitle } from '../components/PageTitle';
import { formatDatum } from '../lib/format';
import { dakisolatiePad, KRUIMELPAD_LABEL, kruimelsDakisolatie } from './paginaKader';
import styles from './ToestemmingGegevenPage.module.scss';

const TITEL = 'Toestemming geregistreerd';

export function ToestemmingGegevenPage() {
  const data = useLoaderData<Toestemming>();
  const { woning } = data;
  const doel = (type: string) => {
    const actie = data.acties.find((kandidaat) => kandidaat.type === type);
    return actie ? routeVoorActie(actie, { woningId: woning.id }) : null;
  };
  const toestemmingen = doel('beheer-gegevens');
  const terug = doel('terug-naar-woning');

  return (
    <>
      <PageTitle
        titel={TITEL}
        kruimelpad={{ label: KRUIMELPAD_LABEL, items: kruimelsDakisolatie(woning, 'Bevestiging') }}
        terug={{ tekst: 'Dakisolatie', naar: dakisolatiePad(woning.id) }}
      />
      <ContentCard>
        <div className={styles.bevestiging}>
          <Vinkje className={styles.vinkje} />
          <p className={`utrecht-paragraph utrecht-paragraph--lead ${styles.zin}`}>
            {`U gaf toestemming aan ${data.gedeeldMet}. U kunt deze later intrekken onder `}
            {toestemmingen ? (
              <Koppeling doel={toestemmingen}>Toestemmingen</Koppeling>
            ) : (
              'Toestemmingen'
            )}
            .
          </p>
        </div>
        <div className={styles.samenvatting}>
          <DataList
            items={[
              { label: 'Gedeeld met', waarde: data.gedeeldMet },
              { label: 'Voor', waarde: data.doel },
              {
                label: 'Gedeelde gegevens',
                waarde: (
                  <ul className={styles.sets}>
                    {data.gegevenssets.map((set) => (
                      <li key={set}>{set}</li>
                    ))}
                  </ul>
                ),
              },
              {
                label: 'Geldig tot',
                waarde: `${formatDatum(data.geldigTot)} (${data.termijnDagen} dagen)`,
              },
              { label: 'Toestemmings-ID', waarde: data.kenmerk },
            ]}
          />
        </div>
        {terug && 'naar' in terug && (
          <div className={styles.knop}>
            <KnopLink naar={terug.naar}>Terug naar uw woning</KnopLink>
          </div>
        )}
      </ContentCard>
    </>
  );
}
