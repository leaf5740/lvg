// "Geschiedenis" of a consent (spec, 10b): what happened to it, oldest first as the API sends
// them, each with a dot, the event in bold and the moment below it. The dot is decoration.
import type { Logregel } from '../../api/schemas';
import { formatDatumTijd } from '../../lib/format';
import styles from './Geschiedenis.module.scss';

export function Geschiedenis({ regels }: { regels: Logregel[] }) {
  return (
    <ol className={styles.geschiedenis}>
      {regels.map((regel) => (
        <li key={`${regel.moment}-${regel.tekst}`} className={styles.regel}>
          <strong>{regel.tekst}</strong>
          <span className={styles.moment}>{formatDatumTijd(regel.moment)}</span>
        </li>
      ))}
    </ol>
  );
}
