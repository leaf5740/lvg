// The top of every page: breadcrumb (desktop) or back link (mobile), and the H1. Sets the
// document title, with the environment marker (ACC · / LOCAL ·), and moves focus to the H1, so a screen reader announces the new page.
// The H1 is a native element with LUX's heading class: LuxHeading does not forward the ref
// that focusing needs. `bijTitel` (a status tag, 10b) sits beside the H1 and outside it, so the
// H1's name stays the title. The effect runs on `titel` only: a tab that changes only the query
// does not move focus away from that tab (10a).
import { type ReactNode, useEffect, useRef } from 'react';

import { getDocumentTitle } from '../lib/siteInfo';
import { Breadcrumb, type Kruimel } from './Breadcrumb';
import { ChevronLinks } from './icons';
import { LinkNaar } from './LinkNaar';
import styles from './PageTitle.module.scss';

type Props = {
  titel: string;
  kruimelpad: { label: string; items: Kruimel[] };
  terug: { tekst: string; naar: string };
  bijTitel?: ReactNode;
};

export function PageTitle({ titel, kruimelpad, terug, bijTitel }: Props) {
  const kop = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = getDocumentTitle(titel);
    kop.current?.focus();
  }, [titel]);

  const kopElement = (
    <h1 ref={kop} tabIndex={-1} className={`utrecht-heading-1 ${styles.kop}`}>
      {titel}
    </h1>
  );

  return (
    <header className={styles.titel}>
      <Breadcrumb label={kruimelpad.label} items={kruimelpad.items} className={styles.desktop} />
      <LinkNaar
        naar={terug.naar}
        className={styles.mobiel}
        icon={<ChevronLinks />}
        iconPosition="start"
      >
        {terug.tekst}
      </LinkNaar>
      {bijTitel ? (
        <div className={styles.kopregel}>
          {kopElement}
          {bijTitel}
        </div>
      ) : (
        kopElement
      )}
    </header>
  );
}
