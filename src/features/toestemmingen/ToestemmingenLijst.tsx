// The consents of one tab as a list of full-width links, in the API's order (spec, 10a). Each row:
// the company; the subject, with the property and whether it was used below it; and the date
// that goes with the status. From 768 px a header line names the columns. It is hidden from
// screen readers, because each row says it itself: on Actief the date's label is visually
// hidden from 768 px, on Verlopen it is always shown, so a withdrawn consent reads differently
// from an expired one. Below 768 px the cells stack and the label is visible.
import { Link } from 'react-router';

import type { ToestemmingInLijst } from '../../api/schemas';
import { ChevronRechts } from '../../components/icons';
import { formatDatum } from '../../lib/format';
import styles from './ToestemmingenLijst.module.scss';

type Rij = ToestemmingInLijst & { naar: string };

type Props = {
  toestemmingen: Rij[];
  /** The names of the columns, for the header line. */
  kolommen: [string, string, string];
  /** Whether the date's label shows from 768 px too (Verlopen), or only below (Actief). */
  labelZichtbaar: boolean;
};

export function ToestemmingenLijst({ toestemmingen, kolommen, labelZichtbaar }: Props) {
  return (
    <div>
      <div aria-hidden="true" className={styles.kop}>
        {kolommen.map((kolom) => (
          <span key={kolom}>{kolom}</span>
        ))}
      </div>
      <ul className={styles.lijst}>
        {toestemmingen.map((t) => (
          <li key={t.kenmerk}>
            <Link to={t.naar} className={styles.rij}>
              <span className={styles.naam}>{t.gedeeldMet}</span>{' '}
              <span className={styles.onderwerp}>
                {t.onderwerp}{' '}
                <span className={styles.regel}>{`${t.woning.adresKort} · ${t.gebruikTekst}`}</span>
              </span>{' '}
              <span className={styles.datum}>
                <span className={labelZichtbaar ? undefined : styles.labelMobiel}>
                  {t.datum.label}
                </span>{' '}
                {formatDatum(t.datum.waarde)}
              </span>
              <ChevronRechts className={styles.pijl} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
