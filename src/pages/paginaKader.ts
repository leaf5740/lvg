// Shared copy for the top of a page: the breadcrumb label and the first steps of the path.
import { NIET_BESCHIKBAAR_PAD } from '../api/acties';
import type { ToestemmingGroep } from '../api/schemas';
import type { Kruimel } from '../components/Breadcrumb';

export const KRUIMELPAD_LABEL = 'Kruimelpad';
export const WONEN_PAD = '/nl/wonen';
export const KOOPWONINGEN_PAD = '/nl/wonen/koopwoningen';

// MijnOverheid's own home page is outside these pages, so its step has no target here yet.
// `satisfies` keeps `naar` a string, so these steps can serve as back links too.
export const HOME = { tekst: 'Home', naar: NIET_BESCHIKBAAR_PAD } satisfies Kruimel;
export const WONEN = { tekst: 'Wonen', naar: WONEN_PAD } satisfies Kruimel;

/** The page of one property; the id is opaque, from the API. */
export const woningPad = (woningId: string) =>
  `${KOOPWONINGEN_PAD}/${encodeURIComponent(woningId)}`;

/**
 * Toestemmingen: all of the citizen's consents, across properties, as its own item in the
 * MijnOverheid menu (spec, section 10). Part 4 had these pages under Wonen.
 */
export const TOESTEMMINGEN_PAD = '/nl/toestemmingen';
export const TOESTEMMINGEN = { tekst: 'Toestemmingen', naar: TOESTEMMINGEN_PAD } satisfies Kruimel;

/** Whether a path is in the Toestemmingen section: the overview or a page below it. */
export const isToestemmingenPad = (pad: string) =>
  pad === TOESTEMMINGEN_PAD || pad.startsWith(`${TOESTEMMINGEN_PAD}/`);

/** The overview with the tab of a group open (10a): Actief is the default, so it has no query. */
export const toestemmingenTabPad = (groep: ToestemmingGroep) =>
  groep === 'verlopen' ? `${TOESTEMMINGEN_PAD}?tab=verlopen` : TOESTEMMINGEN_PAD;

export const toestemmingPad = (kenmerk: string) =>
  `${TOESTEMMINGEN_PAD}/${encodeURIComponent(kenmerk)}`;

/**
 * The breadcrumb under Toestemmingen (spec, route table): Home › Toestemmingen, then the page
 * (`Overzicht`, `Ingetrokken`) or the company of a consent, a link when a page follows it
 * (`[gedeeldMet] › Intrekken`).
 */
export function kruimelsToestemmingen(
  toestemming?: { kenmerk: string; gedeeldMet: string },
  pagina?: string
): Kruimel[] {
  if (!toestemming) return [HOME, TOESTEMMINGEN, { tekst: pagina ?? 'Overzicht' }];
  const bedrijf = pagina
    ? { tekst: toestemming.gedeeldMet, naar: toestemmingPad(toestemming.kenmerk) }
    : { tekst: toestemming.gedeeldMet };
  return [HOME, TOESTEMMINGEN, bedrijf, ...(pagina ? [{ tekst: pagina }] : [])];
}

export const dakisolatiePad = (woningId: string) =>
  `${woningPad(woningId)}/energielabel/dakisolatie`;

/** The breadcrumb of a step after Dakisolatie: … › Energielabel › Dakisolatie › [pagina]. */
export const kruimelsDakisolatie = (
  woning: { id: string; adresKort: string; overzicht?: 'lijst' | 'direct' },
  pagina: string
): Kruimel[] =>
  kruimelsWoning(woning, pagina, [
    { tekst: 'Energielabel', naar: `${woningPad(woning.id)}/energielabel` },
    { tekst: 'Dakisolatie', naar: dakisolatiePad(woning.id) },
  ]);

/** The breadcrumb to a property's page, and on to one of its detail pages. */
/** Where the property page's back link leads: the list, or Wonen when the list goes straight here. */
export const terugVanWoning = (woning: { overzicht?: 'lijst' | 'direct' }) =>
  woning.overzicht === 'direct'
    ? { tekst: 'Wonen', naar: WONEN_PAD }
    : { tekst: 'Koopwoningen', naar: KOOPWONINGEN_PAD };

export function kruimelsWoning(
  woning: { id: string; adresKort: string; overzicht?: 'lijst' | 'direct' },
  detailpagina?: string,
  /** Pages between the property and this one, such as Energielabel before Dakisolatie. */
  tussenstappen: Kruimel[] = []
): Kruimel[] {
  // With `direct` (from the API) the list only leads back here, so it is no step on the way.
  const pad =
    woning.overzicht === 'direct'
      ? [HOME, WONEN]
      : [HOME, WONEN, { tekst: 'Koopwoningen', naar: KOOPWONINGEN_PAD }];
  return detailpagina
    ? [
        ...pad,
        { tekst: woning.adresKort, naar: woningPad(woning.id) },
        ...tussenstappen,
        { tekst: detailpagina },
      ]
    : [...pad, { tekst: woning.adresKort }];
}
