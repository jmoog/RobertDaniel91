// ════════════════════════════════════════════════════════════════════
// DONNÉES STRUCTURÉES — SOURCE UNIQUE (déc. 2026)
//
// Tout le JSON-LD du site sort d'ici, sur le principe du moteur de schémas
// de SEOPress : une identité déclarée une seule fois (entreprise, logo, site)
// puis, sur chaque page, un graphe unique dont les nœuds sont reliés par @id :
//
//   entreprise  ←  site  ←  page  →  fil d'Ariane
//        ↑                    ↓
//     provider  ←  service de la page
//
// Les pages ne décrivent que ce qui leur est propre (leur service, leurs
// photos, leur FAQ) et le passent à BaseLayout par `extraSchemas`.
// `construireGraphe` assemble le tout, remplace les redites par des
// références et refuse une référence qui ne mène nulle part.
// Le contrôle après construction est dans integrations/verifier-schemas.mjs.
// ════════════════════════════════════════════════════════════════════
import villes from '../data/villes.json';
import services from '../data/services.json';
import realisations from '../data/realisations.json';
import { sousPagesZinguerie } from '../data/zinguerie';

export const SITE = 'https://robert-daniel-couverture.fr';

/** URL absolue d'un chemin du site. */
export const abs = (chemin: string) => new URL(chemin, `${SITE}/`).toString();

// ── Identité : la seule déclaration du site ─────────────────────────
export const NOM_SITE = 'Robert Daniel Couverture';

export const ENTREPRISE = {
  nom: NOM_SITE,
  raisonSociale: 'SAS MR ROBERT',
  autresNoms: ['Robert Daniel', 'MR ROBERT'],
  description:
    "Entreprise de couverture artisanale dans l'Essonne (91) : rénovation, réparation et démoussage de toiture, zinguerie, isolation, pose de fenêtres de toit Velux, ramonage et vérification de toiture par drone. Garantie décennale.",
  telephone: '+33683961518',
  email: 'robert.entreprise@outlook.fr',
  dirigeant: { nom: 'Robert Daniel', fonction: 'Président' },
  adresse: { rue: '42 Grande Rue', codePostal: '91580', ville: 'Étréchy', region: 'Île-de-France', pays: 'FR' },
  geo: { latitude: 48.4929035, longitude: 2.1912066 },
  ficheGoogle: 'https://maps.google.com/?cid=15045529930066125536',
  siren: '937889236',
  tva: 'FR69937889236',
  // Horaires de la fiche Google, qui fait référence
  horaires: [
    { jours: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as string | string[], ouvre: '08:00', ferme: '18:00' },
    { jours: 'Saturday' as string | string[], ouvre: '10:00', ferme: '17:00' },
    { jours: 'Sunday' as string | string[], ouvre: '08:00', ferme: '14:00' },
  ],
  logo: {
    chemin: '/images/logo-robert-daniel.png',
    largeur: 1024,
    hauteur: 512,
    legende: "Logo Robert Daniel Couverture, artisan couvreur dans l'Essonne",
  },
  photo: '/images/hero-renovation-toiture-etrechy.jpg',
  prestations: [
    'Rénovation de toiture',
    'Remplacement de toiture',
    'Réparation de toiture',
    'Nettoyage et démoussage de toiture',
    'Charpente',
    'Isolation de toiture',
    'Pose de fenêtres de toit Velux',
    'Zinguerie et gouttières',
    'Inspection de toiture par drone',
    'Ramonage de cheminée',
  ],
  savoirFaire: [
    'Couverture', 'Zinguerie', 'Charpente', 'Rénovation de toiture', 'Remplacement de toiture',
    'Réparation de toiture', 'Nettoyage de toiture', 'Isolation de toiture',
    'Pose de fenêtres de toit Velux', 'Inspection de toiture par drone', 'Ramonage de cheminée', 'Gouttières',
  ],
};

// ── Identifiants des nœuds communs à tout le site ───────────────────
export const ID = {
  entreprise: `${SITE}/#localbusiness`,
  site: `${SITE}/#website`,
  logo: `${SITE}/#logo`,
};
export const idPage = (url: string) => `${url}#webpage`;
export const idService = (url: string) => `${url}#service`;
export const idFilAriane = (url: string) => `${url}#breadcrumb`;

/** Référence vers l'entreprise, à utiliser pour provider, author, publisher, creator. */
export const refEntreprise = { '@id': ID.entreprise };

type Noeud = Record<string, any>;
export interface ElementAriane { label: string; href?: string }

// ── Nœuds d'identité ────────────────────────────────────────────────
function noeudEntreprise(): Noeud {
  const e = ENTREPRISE;
  const logo = abs(e.logo.chemin);
  return {
    '@type': 'RoofingContractor',
    '@id': ID.entreprise,
    name: e.nom,
    legalName: e.raisonSociale,
    alternateName: e.autresNoms,
    description: e.description,
    url: `${SITE}/`,
    // Logo de l'entité : c'est lui que Google reprend dans ses résultats et dans le panneau de droite
    logo: { '@type': 'ImageObject', '@id': ID.logo, url: logo, contentUrl: logo, width: e.logo.largeur, height: e.logo.hauteur, caption: e.logo.legende },
    image: [abs(e.photo), logo],
    telephone: e.telephone,
    email: e.email,
    contactPoint: { '@type': 'ContactPoint', telephone: e.telephone, email: e.email, contactType: 'customer service', areaServed: 'FR', availableLanguage: 'French' },
    founder: { '@type': 'Person', name: e.dirigeant.nom, jobTitle: e.dirigeant.fonction },
    priceRange: '€€',
    currenciesAccepted: 'EUR',
    paymentAccepted: 'Espèces, Chèque, Virement bancaire',
    taxID: e.tva,
    vatID: e.tva,
    iso6523Code: `0002:${e.siren}`,
    isicV4: '4391',
    naics: '238160',
    address: { '@type': 'PostalAddress', streetAddress: e.adresse.rue, postalCode: e.adresse.codePostal, addressLocality: e.adresse.ville, addressRegion: e.adresse.region, addressCountry: e.adresse.pays },
    geo: { '@type': 'GeoCoordinates', latitude: e.geo.latitude, longitude: e.geo.longitude },
    hasMap: e.ficheGoogle,
    sameAs: [e.ficheGoogle],
    areaServed: [
      { '@type': 'AdministrativeArea', name: 'Essonne' },
      // Le code postal d'une commune se porte par son adresse : schema.org ne connaît pas postalCode sur City
      ...villes.map((v) => ({ '@type': 'City', name: v.nom, address: { '@type': 'PostalAddress', postalCode: v.codePostal, addressLocality: v.nom, addressCountry: 'FR' } })),
    ],
    openingHoursSpecification: e.horaires.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.jours, opens: h.ouvre, closes: h.ferme })),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Services de couverture',
      itemListElement: e.prestations.map((n) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: n } })),
    },
    knowsAbout: e.savoirFaire,
  };
}

function noeudSite(): Noeud {
  return {
    '@type': 'WebSite',
    '@id': ID.site,
    url: `${SITE}/`,
    // Nom du site affiché par Google au-dessus du résultat : identique à og:site_name
    name: NOM_SITE,
    alternateName: ['Robert Daniel'],
    inLanguage: 'fr-FR',
    publisher: refEntreprise,
  };
}

// ── Registre : ce qu'on sait des autres pages du site ───────────────
// Sert à remplacer une référence vers un nœud d'une AUTRE page par un nœud
// court (type, nom, adresse) : une référence doit toujours se résoudre dans
// la page où elle est écrite.
const registre = new Map<string, Noeud>();
const inscrire = (id: string, type: string, name: string, url: string) => registre.set(id, { '@type': type, '@id': id, name, url });

inscrire(idService(`${SITE}/`), 'Service', "Couvreur à Étréchy et dans l'Essonne", `${SITE}/`);
for (const s of services) {
  const url = abs(`/${s.slug}/`);
  inscrire(idService(url), 'Service', s.label, url);
  inscrire(idPage(url), 'WebPage', s.label, url);
}
for (const sp of sousPagesZinguerie) {
  const url = abs(`/zinguerie/${sp.slug}/`);
  inscrire(idService(url), 'Service', sp.label, url);
  inscrire(idPage(url), 'WebPage', sp.label, url);
}
for (const v of villes as Array<{ slug: string; nom: string; url?: string }>) {
  const url = abs(v.url ?? `/${v.slug}/`);
  if (url !== `${SITE}/`) inscrire(idService(url), 'Service', `Couvreur à ${v.nom}`, url);
  inscrire(idPage(url), 'WebPage', `Couvreur à ${v.nom}`, url);
}
for (const r of realisations as Array<{ url: string; h1: string }>) {
  inscrire(idPage(abs(r.url)), 'WebPage', r.h1, abs(r.url));
}

// ── Outils ──────────────────────────────────────────────────────────
const estObjet = (v: unknown): v is Noeud => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Une référence pure : un @id, éventuellement un @type, rien d'autre. */
const estReference = (o: Noeud) => typeof o['@id'] === 'string' && Object.keys(o).every((k) => k === '@id' || k === '@type');

/** Parcourt une valeur en profondeur ; `visiter` peut remplacer chaque objet imbriqué. */
function parcourir(valeur: any, visiter: (o: Noeud) => Noeud): any {
  if (Array.isArray(valeur)) return valeur.map((v) => parcourir(v, visiter));
  if (!estObjet(valeur)) return valeur;
  const o = visiter(valeur);
  const sortie: Noeud = {};
  for (const [k, v] of Object.entries(o)) sortie[k] = parcourir(v, visiter);
  return sortie;
}

/** Date d'un chantier → date et heure complètes au fuseau de Paris (exigé par Google pour les vidéos). */
export function dateHeureParis(date: string, heure = '12:00:00'): string {
  if (/T\d/.test(date)) return date;
  const decalage = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${date}T${heure}Z`))
    .find((p) => p.type === 'timeZoneName')?.value.replace('GMT', '') || '+01:00';
  return `${date}T${heure}${decalage}`;
}

// ── Assemblage du graphe d'une page ─────────────────────────────────
export interface OptionsGraphe {
  /** URL canonique de la page */
  url: string;
  titre: string;
  description: string;
  /** Image principale de la page (celle d'og:image), si elle en a une en propre */
  image?: string;
  /** Fil d'Ariane affiché sur la page : le même sert au nœud BreadcrumbList */
  ariane?: ElementAriane[];
  /** WebPage par défaut ; AboutPage, ContactPage… */
  typePage?: string;
  /** Page sans nœud WebPage (404) */
  sansPage?: boolean;
  /** Nœuds propres à la page */
  extras?: object[];
}

export function construireGraphe(o: OptionsGraphe) {
  const { url, titre, description, image, ariane, typePage = 'WebPage', sansPage = false, extras = [] } = o;
  const erreur = (message: string) => new Error(`[schémas] ${url} : ${message}`);

  // 1. Nœuds apportés par la page, mis à plat
  const apportes: Noeud[] = [];
  for (const extra of extras as Noeud[]) {
    const liste = Array.isArray(extra['@graph']) ? extra['@graph'] : [extra];
    for (const n of liste) {
      const { '@context': _contexte, ...reste } = n;
      apportes.push(reste);
    }
  }

  // 2. Nœuds communs
  const noeuds = new Map<string, Noeud>();
  noeuds.set(ID.entreprise, noeudEntreprise());
  noeuds.set(ID.site, noeudSite());
  if (!sansPage) {
    noeuds.set(idPage(url), {
      '@type': typePage,
      '@id': idPage(url),
      url,
      name: titre,
      description: description.replace(/^✓\s*/, ''),
      inLanguage: 'fr-FR',
      isPartOf: { '@id': ID.site },
      ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: abs(image) } } : {}),
      ...(ariane?.length ? { breadcrumb: { '@id': idFilAriane(url) } } : {}),
    });
  }
  if (ariane?.length) {
    noeuds.set(idFilAriane(url), {
      '@type': 'BreadcrumbList',
      '@id': idFilAriane(url),
      itemListElement: ariane.map((it, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: it.label,
        ...(it.href ? { item: abs(it.href) } : {}),
      })),
    });
  }

  // 3. Fusion des nœuds de la page
  const sansId: Noeud[] = [];
  for (const n of apportes) {
    let id = n['@id'] as string | undefined;
    if (!id && n['@type'] === 'FAQPage') id = n['@id'] = `${url}#faq`;
    if (!id) { sansId.push(n); continue; }
    if (id === ID.entreprise || id === ID.site || id === ID.logo) {
      throw erreur(`l'identité (${id}) se déclare uniquement dans src/lib/schemas.ts`);
    }
    if (id === idFilAriane(url)) throw erreur("le fil d'Ariane se passe à BaseLayout par la propriété ariane");
    noeuds.set(id, { ...(noeuds.get(id) || {}), ...n });
  }

  // 4. Sujet de la page : son service s'il existe, sinon l'entreprise pour l'accueil, À propos et contact
  const page = noeuds.get(idPage(url));
  if (page && !page.about) {
    if (noeuds.has(idService(url))) page.about = { '@id': idService(url) };
    else if (url === `${SITE}/` || typePage !== 'WebPage') page.about = refEntreprise;
  }

  // 5. Mise aux normes : les redites de l'identité deviennent des références,
  //    la date d'une vidéo reçoit son heure et son fuseau
  const communs = new Set([ID.entreprise, ID.site, ID.logo]);
  const normaliser = (obj: Noeud): Noeud => {
    if (communs.has(obj['@id'])) return { '@id': obj['@id'] };
    if (obj['@type'] === 'VideoObject' && typeof obj.uploadDate === 'string') return { ...obj, uploadDate: dateHeureParis(obj.uploadDate) };
    return obj;
  };
  const graphe = [...noeuds.values(), ...sansId].map((n) => {
    const estIdentite = communs.has(n['@id']);
    const sortie: Noeud = {};
    for (const [k, v] of Object.entries(n)) sortie[k] = estIdentite ? v : parcourir(v, normaliser);
    return sortie;
  });

  // 6. Toute référence doit mener à un nœud décrit dans la page
  const definis = new Set<string>();
  const recenser = (o: Noeud) => { if (typeof o['@id'] === 'string' && !estReference(o)) definis.add(o['@id']); return o; };
  for (const n of graphe) parcourir(n, recenser);
  const resolu = graphe.map((n) => {
    const sortie: Noeud = {};
    for (const [k, v] of Object.entries(n)) {
      sortie[k] = parcourir(v, (obj) => {
        if (!estReference(obj) || definis.has(obj['@id'])) return obj;
        const connu = registre.get(obj['@id']);
        if (!connu) throw erreur(`référence vers ${obj['@id']}, qui n'est décrit nulle part`);
        definis.add(obj['@id']);
        return { ...connu };
      });
    }
    return sortie;
  });

  return { '@context': 'https://schema.org', '@graph': resolu };
}
