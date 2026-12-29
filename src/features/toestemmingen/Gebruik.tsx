// "Gebruik" of a consent (spec, 10b): every fetch, newest first as the API sends them, with the
// moment (on the left from 768 px), what was received, and the purpose it was for. The page
// shows its own text when the list is empty.
import type { Logregel } from '../../api/schemas';
import { formatDatumTijd } from '../../lib/format';
import styles from './Gebruik.module.scss';

export function Gebruik({ regels, doel }: { regels: Logregel[]; doel: string }) {
  return (
    <ol className={styles.gebruik}>
      {regels.map((regel) => (
        <li key={`${regel.moment}-${regel.tekst}`} className={styles.regel}>
          <span className={styles.moment}>{formatDatumTijd(regel.moment)}</span>
          <span className={styles.wat}>
            <span>{regel.tekst}</span>
            <span>{`Voor: ${doel}`}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
