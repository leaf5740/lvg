// 8b. Toestemming geven (spec, section 8; wireframe 2b, in the GBO demo's frame from Part 5). The
// loader finds the chosen contractor in the API's list; the form posts the consent through the
// route's action. Which sets are required, the default duration and the end dates all come from
// the API; the API stays the authority on the request (its 400). Refusing sends nothing.
import { LuxButton, LuxCheckbox, LuxParagraph } from '@lux-design-system/components-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Form, redirect, useActionData, useLoaderData, useNavigate } from 'react-router';

import { ApiError } from '../api/client';
import type {
  Aannemer,
  AannemersOverzicht,
  Toestemming,
  ToestemmingAanvraag,
} from '../api/schemas';
import { geefToestemming, haalAannemers } from '../api/wonen';
import { ContentCard } from '../components/ContentCard';
import { Melding } from '../components/Melding';
import { PageTitle } from '../components/PageTitle';
import { Gegevenssets } from '../features/toestemming/Gegevenssets';
import { JuridischeTekst } from '../features/toestemming/JuridischeTekst';
import { TermijnKeuze } from '../features/toestemming/TermijnKeuze';
import { formatDatum } from '../lib/format';
import formulier from './Formulier.module.scss';
import styles from './ToestemmingPage.module.scss';
import { dakisolatiePad, KRUIMELPAD_LABEL, kruimelsDakisolatie } from './paginaKader';

const titel = (naam: string) => `Welke gegevens mag ${naam} opvragen?`;
const GELEZEN =
  'Ik heb gelezen wie mijn gegevens opvraagt, met welk doel, welke gegevens dat zijn en tot wanneer de toestemming geldt.';
const EERST_AANVINKEN =
  'Bevestig eerst dat u de informatie hebt gelezen. Daarna kunt u toestemming geven.';

type ToestemmingData = Pick<AannemersOverzicht, 'woning' | 'doel'> & { aannemer: Aannemer };

/** The contractor from `?aannemer=`; without a known one, back to the choice (8a). */
export async function toestemmingLoader(
  woningId: string,
  url: URL,
  haal: (woningId: string) => Promise<AannemersOverzicht> = haalAannemers
): Promise<ToestemmingData | Response> {
  const id = url.searchParams.get('aannemer');
  const terug = redirect(`${dakisolatiePad(woningId)}/aannemer`);
  if (!id) return terug;
  const { woning, doel, aannemers } = await haal(woningId);
  const aannemer = aannemers.find((kandidaat) => kandidaat.id === id);
  return aannemer ? { woning, doel, aannemer } : terug;
}

const tekstUit = (waarde: FormDataEntryValue | null) => (typeof waarde === 'string' ? waarde : '');

/** Posts the consent; on 201 to its confirmation (8c), on 400 back with the API's advice. */
export async function toestemmingAction(
  woningId: string,
  formulier: FormData,
  geef: (woningId: string, aanvraag: ToestemmingAanvraag) => Promise<Toestemming> = geefToestemming
): Promise<Response | { burgerActie: string }> {
  const aanvraag: ToestemmingAanvraag = {
    aannemerId: tekstUit(formulier.get('aannemerId')),
    gegevenssets: formulier.getAll('gegevenssets').map(tekstUit),
    termijnDagen: Number(formulier.get('termijnDagen')),
  };
  try {
    const toestemming = await geef(woningId, aanvraag);
    return redirect(
      `${dakisolatiePad(woningId)}/toestemming/${encodeURIComponent(toestemming.kenmerk)}`
    );
  } catch (fout) {
    if (fout instanceof ApiError && fout.status === 400) return { burgerActie: fout.burgerActie };
    throw fout;
  }
}

/** The juridical text's paragraphs: the API separates them by a blank line. */
const alineas = (tekst: string) =>
  tekst
    .split(/\n\s*\n/)
    .map((alinea) => alinea.trim())
    .filter(Boolean);

/**
 * A numbered step of the form, as in wireframe 2b: the number in a circle, a compact heading.
 * The heading's name keeps the number ("1. Welke …") for a screen reader.
 */
type StapProps = { nummer: number; kop: string; kopId?: string; children: ReactNode };

function Stap({ nummer, kop, kopId, children }: StapProps) {
  const eigenId = useId();
  const id = kopId ?? eigenId;
  return (
    <section aria-labelledby={id} className={styles.stap}>
      <h2 id={id} className={styles.stapKop}>
        <span className={styles.nummer} aria-hidden="true">
          {nummer}
        </span>
        <span className={styles.verborgen}>{`${nummer}.`}</span> {kop}
      </h2>
      {children}
    </section>
  );
}

export function ToestemmingPage() {
  const { woning, doel, aannemer } = useLoaderData<ToestemmingData>();
  const fout = useActionData<{ burgerActie: string }>();
  const navigate = useNavigate();
  const hintId = useId();
  const gelezenId = useId();
  const foutRef = useRef<HTMLDivElement>(null);
  const dakisolatie = dakisolatiePad(woning.id);

  // Controlled, so the choices survive a refused request (the page stays as it was).
  const [gekozen, setGekozen] = useState(
    () => new Set(aannemer.gegevenssets.filter((set) => set.standaardAan).map((set) => set.id))
  );
  const standaard = aannemer.termijnen.find((termijn) => termijn.standaard);
  const [termijn, setTermijn] = useState(standaard ? String(standaard.dagen) : '');
  const [termijnOpen, setTermijnOpen] = useState(false);
  const termijnKop = useId();
  const [gelezen, setGelezen] = useState(false);
  // Looked up, not calculated: the API gives each duration its end date.
  const geldigTot = aannemer.termijnen.find((kandidaat) => String(kandidaat.dagen) === termijn);
  // The sets that will be shared, required ones included, of all sets (presentation only).
  const geselecteerd = aannemer.gegevenssets.filter(
    (set) => set.verplicht || gekozen.has(set.id)
  ).length;

  useEffect(() => {
    // After a refused request the choices are open, with the citizen's choice in them.
    if (fout) {
      setTermijnOpen(true);
      foutRef.current?.focus();
    }
  }, [fout]);

  const kies = (id: string, delen: boolean) =>
    setGekozen((huidig) => {
      const nieuw = new Set(huidig);
      if (delen) nieuw.add(id);
      else nieuw.delete(id);
      return nieuw;
    });

  return (
    <>
      <PageTitle
        titel={titel(aannemer.naam)}
        kruimelpad={{
          label: KRUIMELPAD_LABEL,
          items: kruimelsDakisolatie(woning, 'Toestemming geven'),
        }}
        terug={{ tekst: 'Aannemer kiezen', naar: `${dakisolatie}/aannemer` }}
      />
      <ContentCard className={styles.kaart}>
        {/* The GBO demo's summary: label above value, two columns from 768 px. */}
        <dl className={styles.samenvatting}>
          <div>
            <dt>Wie vraagt</dt>
            <dd>
              <strong>{aannemer.naam}</strong>
              <span className={styles.gecontroleerd}>Vooraf gecontroleerde organisatie</span>
            </dd>
          </div>
          <div>
            <dt>Doel</dt>
            <dd>
              <strong>{doel}</strong>
            </dd>
          </div>
          {geldigTot && (
            <div>
              <dt>Geldig tot</dt>
              <dd>
                <strong>{formatDatum(geldigTot.verlooptOp)}</strong>
              </dd>
            </div>
          )}
        </dl>
        <LuxParagraph className={styles.intro}>
          Kies welke gegevens u wilt delen. U kunt uw toestemming later intrekken onder{' '}
          <strong>Toestemmingen</strong>.
        </LuxParagraph>
        <Form method="post">
          {fout && (
            <div ref={foutRef} tabIndex={-1} className={styles.fout}>
              <Melding type="error">
                <LuxParagraph>{fout.burgerActie}</LuxParagraph>
              </Melding>
            </div>
          )}
          <input type="hidden" name="aannemerId" value={aannemer.id} />
          <Stap nummer={1} kop="Welke gegevens worden gedeeld?">
            <p className={styles.uitleg}>
              U ziet hier niet de gegevens zelf, alleen wélke gegevens worden gedeeld. Binnen een
              set kunt u geen losse gegevens uitzetten.
            </p>
            <Gegevenssets sets={aannemer.gegevenssets} gekozen={gekozen} onKies={kies} />
          </Stap>
          <Stap nummer={2} kop="Hoe lang mag het bedrijf de gegevens ophalen?" kopId={termijnKop}>
            <TermijnKeuze
              termijnen={aannemer.termijnen}
              gekozen={termijn}
              onKies={setTermijn}
              open={termijnOpen}
              onOpen={setTermijnOpen}
              kopId={termijnKop}
            />
          </Stap>
          <Stap nummer={3} kop="In het kort">
            <LuxParagraph>{aannemer.toestemmingstekst.kort}</LuxParagraph>
            <JuridischeTekst
              label="Lees de volledige juridische tekst"
              alineas={alineas(aannemer.toestemmingstekst.juridisch)}
            />
          </Stap>
          <div className={styles.afronden}>
            <div className={styles.vinkje}>
              <LuxCheckbox
                id={gelezenId}
                checked={gelezen}
                onChange={(event) => setGelezen(event.target.checked)}
              />
              <label
                htmlFor={gelezenId}
                className="utrecht-form-label utrecht-form-label--checkbox"
              >
                {GELEZEN}
              </label>
            </div>
            {/* After the checkbox in the DOM: under the buttons on desktop, under the checkbox
                on mobile. */}
            {!gelezen && (
              <p id={hintId} className={styles.hint}>
                {EERST_AANVINKEN}
              </p>
            )}
            <div className={`${formulier.knoppen} ${styles.knoppen}`}>
              <LuxButton
                type="submit"
                appearance="primary-action-button"
                disabled={!gelezen}
                aria-describedby={gelezen ? undefined : hintId}
              >
                Geef toestemming
              </LuxButton>
              <LuxButton
                type="button"
                appearance="secondary-action-button"
                onClick={() => void navigate(dakisolatie, { state: { geweigerd: true } })}
              >
                Weiger
              </LuxButton>
            </div>
            {/* A polite status: after ticking a set, the checkbox's own state is announced
                first, then the new count. */}
            <p role="status" className={styles.teller}>
              {`${geselecteerd} van ${aannemer.gegevenssets.length} onderdelen geselecteerd`}
            </p>
            <p className={styles.uitleg}>
              Meedoen is vrijwillig. U kunt ook zelf contact opnemen met een aannemer.
            </p>
          </div>
        </Form>
      </ContentCard>
    </>
  );
}
