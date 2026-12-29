// The tabs Actief and Verlopen of the overview (spec, 10a), each with the number of consents in
// its group. Links, not an ARIA tab list: the choice is in the address, so Back works, and no
// arrow-key pattern is needed. They stay on the page they are on and change only the query, so
// focus stays on the chosen tab. The page counts the groups; this only shows the counts.
import { Link } from 'react-router';

import type { ToestemmingGroep } from '../../api/schemas';
import styles from './ToestemmingenTabs.module.scss';

export type ToestemmingenTab = ToestemmingGroep;

type Props = { open: ToestemmingenTab; aantallen: Record<ToestemmingenTab, number> };

const TABS: { tab: ToestemmingenTab; tekst: string; zoek: string }[] = [
  { tab: 'actief', tekst: 'Actief', zoek: '' },
  { tab: 'verlopen', tekst: 'Verlopen', zoek: '?tab=verlopen' },
];

export function ToestemmingenTabs({ open, aantallen }: Props) {
  return (
    <nav aria-label="Soort toestemmingen" className={styles.tabs}>
      <ul className={styles.lijst}>
        {TABS.map(({ tab, tekst, zoek }) => (
          <li key={tab}>
            <Link
              to={{ search: zoek }}
              aria-current={tab === open ? 'page' : undefined}
              className={styles.tab}
            >
              <span className={styles.naam}>{tekst}</span>{' '}
              <span className={styles.aantal}>({aantallen[tab]})</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
