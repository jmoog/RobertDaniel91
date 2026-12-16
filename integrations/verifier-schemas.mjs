// ════════════════════════════════════════════════════════════════════
// CONTRÔLE DES DONNÉES STRUCTURÉES À CHAQUE CONSTRUCTION (déc. 2026)
//
// Branché sur `astro build` (voir astro.config.mjs). Il relit toutes les
// pages construites et arrête la construction, donc la mise en ligne, si
// les schémas ne sont plus cohérents :
//   - entre eux (références @id, nœuds obligatoires, identité identique partout) ;
//   - avec ce que la page affiche (téléphone, adresse, horaires, fil d'Ariane,
//     balise canonique, nom du site) ;
//   - avec le site (pages et images citées qui existent, logo aux bonnes dimensions).
// Il contrôle aussi le plan de site XML : toutes les pages indexables, elles seules,
// et ses copies aux adresses /sitemap.xml et /sitemaps.xml.
//
// Lancement seul :  node integrations/verifier-schemas.mjs dist/client
// ════════════════════════════════════════════════════════════════════
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ID_ENTREPRISE = '#localbusiness';
const ID_SITE = '#website';

// ── Outils ──────────────────────────────────────────────────────────
const estObjet = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const estReference = (o) => typeof o['@id'] === 'string' && Object.keys(o).every((k) => k === '@id' || k === '@type');
const types = (n) => [].concat(n['@type'] || []);

function fichiersHtml(dossier) {
  const sortie = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiersHtml(chemin));
    else if (nom.endsWith('.html')) sortie.push(chemin);
  }
  return sortie;
}

function parcourir(valeur, visiter, cle = null) {
  if (Array.isArray(valeur)) { valeur.forEach((v) => parcourir(v, visiter, cle)); return; }
  if (!estObjet(valeur)) { visiter(valeur, cle); return; }
  visiter(valeur, cle);
  for (const [k, v] of Object.entries(valeur)) parcourir(v, visiter, k);
}

const decoder = (t) => t
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&rsaquo;/g, '›').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const texte = (html) => decoder(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' '))
  .replace(/ | /g, ' ').replace(/\s+/g, ' ').trim();
const attribut = (html, motif) => { const m = html.match(motif); return m ? decoder(m[1]) : null; };

/** Dimensions d'un PNG (en-tête IHDR). */
function dimensionsPng(chemin) {
  const b = readFileSync(chemin);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { largeur: b.readUInt32BE(16), hauteur: b.readUInt32BE(20) };
}

// ── Contrôle ────────────────────────────────────────────────────────
export function verifier(racine) {
  const erreurs = [];
  const avertissements = [];
  const fichiers = fichiersHtml(racine).sort();
  let controlees = 0;
  let reference = null; // nœud entreprise de la page d'accueil
  const entreprises = new Map(); // empreinte → pages
  const indexables = new Set(); // adresses canoniques des pages à faire figurer dans le plan de site XML
  const datesDeclarees = new Map(); // adresse canonique → dateModified du nœud de page

  // Une adresse du site existe-t-elle dans la construction ?
  const existe = (origine, url) => {
    const u = new URL(url);
    if (u.origin !== origine) return true;
    const chemin = decodeURIComponent(u.pathname);
    const cible = join(racine, ...chemin.split('/').filter(Boolean));
    return chemin.endsWith('/') ? existsSync(join(cible, 'index.html')) : existsSync(cible);
  };

  for (const fichier of fichiers) {
    const page = '/' + relative(racine, fichier).split(sep).join('/').replace(/index\.html$/, '');
    const html = readFileSync(fichier, 'utf8');
    const ko = (message) => erreurs.push(`${page} : ${message}`);
    const attention = (message) => avertissements.push(`${page} : ${message}`);

    const blocs = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const robots = attribut(html, /<meta name="robots" content="([^"]*)"/) || '';
    const redirection = /<meta http-equiv="refresh"/i.test(html);
    if (!blocs.length) {
      if (!redirection) ko('aucune donnée structurée');
      continue;
    }
    controlees++;
    if (page.endsWith('/') && !/noindex/.test(robots)) indexables.add(attribut(html, /<link rel="canonical" href="([^"]+)"/));

    // 1. Un seul bloc, lisible, sous forme de graphe
    if (blocs.length > 1) ko(`${blocs.length} blocs JSON-LD au lieu d'un seul graphe`);
    let graphe = [];
    try {
      for (const b of blocs) {
        const d = JSON.parse(b);
        graphe.push(...(Array.isArray(d['@graph']) ? d['@graph'] : [d]));
      }
    } catch (e) { ko(`JSON-LD illisible (${e.message})`); continue; }

    // 2. Identifiants : uniques au premier niveau, références toutes résolues
    const definis = new Set();
    const vus = new Set();
    for (const n of graphe) {
      if (!n['@id']) { ko(`nœud ${types(n).join('/')} sans @id`); continue; }
      if (vus.has(n['@id'])) ko(`@id déclaré deux fois : ${n['@id']}`);
      vus.add(n['@id']);
    }
    parcourir(graphe, (o) => { if (estObjet(o) && typeof o['@id'] === 'string' && !estReference(o)) definis.add(o['@id']); });
    parcourir(graphe, (o) => { if (estObjet(o) && estReference(o) && !definis.has(o['@id'])) ko(`référence sans cible : ${o['@id']}`); });

    // 3. Balises de la page
    const canonique = attribut(html, /<link rel="canonical" href="([^"]+)"/);
    if (!canonique) { ko('pas de balise canonique'); continue; }
    const origine = new URL(canonique).origin;
    const estErreur404 = page === '/404.html';
    const parId = (suffixe) => graphe.find((n) => n['@id'] === suffixe);

    // 4. Entreprise : présente, complète, identique sur tout le site
    const entreprise = parId(`${origine}/${ID_ENTREPRISE}`);
    if (!entreprise) { ko("nœud de l'entreprise absent"); continue; }
    for (const champ of ['name', 'url', 'logo', 'image', 'telephone', 'address', 'geo', 'openingHoursSpecification', 'priceRange']) {
      if (entreprise[champ] == null) ko(`entreprise : champ ${champ} manquant`);
    }
    const empreinte = JSON.stringify(entreprise);
    entreprises.set(empreinte, [...(entreprises.get(empreinte) || []), page]);
    if (page === '/') reference = entreprise;

    // 5. Site : nom identique à og:site_name, relié à l'entreprise
    const site = parId(`${origine}/${ID_SITE}`);
    if (!site) ko('nœud WebSite absent');
    else {
      const ogNom = attribut(html, /<meta property="og:site_name" content="([^"]*)"/);
      if (site.name !== ogNom) ko(`nom du site différent entre WebSite (« ${site.name} ») et og:site_name (« ${ogNom} »)`);
      if (site.url !== `${origine}/`) ko(`WebSite.url = ${site.url}`);
      if (site.publisher?.['@id'] !== entreprise['@id']) ko("WebSite.publisher ne désigne pas l'entreprise");
    }

    // 6. Page : une seule, à l'adresse canonique, rattachée au site
    if (!estErreur404) {
      const pageWeb = parId(`${canonique}#webpage`);
      if (!pageWeb) ko(`nœud de page absent (${canonique}#webpage)`);
      else {
        if (pageWeb.url !== canonique) ko(`page : url ${pageWeb.url} différente de la balise canonique ${canonique}`);
        if (!pageWeb.name || !pageWeb.description) ko('page : name ou description manquant');
        datesDeclarees.set(canonique, pageWeb.dateModified);
        const rattachements = [].concat(pageWeb.isPartOf || []).map((x) => x['@id']);
        if (!rattachements.includes(site?.['@id'])) ko("page : isPartOf ne désigne pas le site");
      }
      if (canonique !== `${origine}${page}`) attention(`balise canonique ${canonique} différente de l'adresse de la page`);
    }

    // 7. Fil d'Ariane : celui du schéma est celui qui est affiché
    const nav = html.match(/<nav class="fil-ariane"[^>]*>([\s\S]*?)<\/nav>/);
    const fil = graphe.find((n) => types(n).includes('BreadcrumbList'));
    if (nav && !fil) ko("fil d'Ariane affiché mais absent des données structurées");
    if (!nav && fil) ko("fil d'Ariane déclaré mais pas affiché");
    if (nav && fil) {
      const affiches = [...nav[1].matchAll(/<(a|span)(?![^>]*aria-hidden)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => texte(m[2]));
      const declares = fil.itemListElement.map((e) => e.name);
      if (JSON.stringify(affiches) !== JSON.stringify(declares)) ko(`fil d'Ariane affiché (${affiches.join(' › ')}) différent du fil déclaré (${declares.join(' › ')})`);
      fil.itemListElement.forEach((e, i) => {
        if (e.position !== i + 1) ko("fil d'Ariane : positions non consécutives");
        if (i < fil.itemListElement.length - 1 && !e.item) ko(`fil d'Ariane : « ${e.name} » sans lien`);
      });
      if (fil['@id'] !== `${canonique}#breadcrumb`) ko(`fil d'Ariane : @id ${fil['@id']}`);
    }
    if (!nav && !estErreur404 && page !== '/' && !/noindex/.test(robots)) attention("page indexable sans fil d'Ariane");

    // 8. Services : rattachés à l'entreprise, nommés, situés
    parcourir(graphe, (o) => {
      if (!estObjet(o) || !types(o).includes('Service') || !o.provider) return;
      if (o.provider['@id'] !== entreprise['@id']) ko(`service « ${o.name} » : provider autre que l'entreprise`);
    });
    for (const n of graphe.filter((x) => types(x).includes('Service'))) {
      for (const champ of ['name', 'url', 'provider', 'areaServed']) if (n[champ] == null) ko(`service ${n['@id']} : champ ${champ} manquant`);
    }

    // 9. Vidéos et photos : formats attendus par Google
    parcourir(graphe, (o) => {
      if (!estObjet(o)) return;
      if (types(o).includes('VideoObject')) {
        for (const champ of ['name', 'description', 'thumbnailUrl', 'uploadDate']) if (o[champ] == null) ko(`vidéo : champ ${champ} manquant`);
        if (o.uploadDate && !/T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(o.uploadDate)) ko(`vidéo : uploadDate « ${o.uploadDate} » sans heure ni fuseau`);
      }
      if (types(o).includes('ImageObject') && typeof o.creator === 'string') ko('photo : creator doit être une référence, pas un texte');
      // Vocabulaire : un code postal se déclare dans une adresse, pas sur une commune ou un lieu
      if (o.postalCode != null && !types(o).some((t) => ['PostalAddress', 'GeoCoordinates', 'GeoShape', 'DefinedRegion'].includes(t))) ko(`${types(o).join('/')} « ${o.name || ''} » : postalCode n'existe pas sur ce type, le placer dans address`);
    });

    // 10. Adresses du site citées dans les schémas : la page ou le fichier existe
    parcourir(graphe, (v, cle) => {
      if (typeof v !== 'string' || cle === '@id' || !v.startsWith(`${origine}/`)) return;
      if (!existe(origine, v)) ko(`adresse citée introuvable dans le site : ${v} (${cle})`);
    });
    for (const m of html.matchAll(/<meta property="og:image" content="([^"]+)"/g)) {
      if (m[1].startsWith(`${origine}/`) && !existe(origine, m[1])) ko(`og:image introuvable : ${m[1]}`);
    }

    // 11. Ce que la page affiche correspond à l'entreprise déclarée
    const national = String(entreprise.telephone || '').replace(/^\+33/, '0');
    if (!html.includes(`href="tel:${national}"`)) ko(`téléphone ${national} déclaré mais aucun lien tel: correspondant sur la page`);
    const adresses = [...html.matchAll(/<address[^>]*>([\s\S]*?)<\/address>/g)].map((m) => texte(m[1]));
    const a = entreprise.address || {};
    for (const bloc of adresses) {
      if (!bloc.includes(a.streetAddress) || !bloc.includes(`${a.postalCode} ${a.addressLocality}`)) ko(`adresse affichée (« ${bloc} ») différente de l'adresse déclarée`);
    }
    const visible = texte(html.replace(/<head[\s\S]*?<\/head>/, ''));
    // Horaires : chaque plage affichée à côté d'un jour doit être celle déclarée pour ce jour
    const jours = { 'lundi au vendredi': 'Monday', samedi: 'Saturday', dimanche: 'Sunday' };
    const hhmm = (h, m) => `${String(h).padStart(2, '0')}:${m || '00'}`;
    const plages = [...visible.matchAll(/(lundi au vendredi|samedi|dimanche)\s*[:,]?\s*(?:de\s)?(\d{1,2}) h(?: (\d{2}))? (?:–|-|à) (\d{1,2}) h(?: (\d{2}))?/gi)];
    for (const [, jour, h1, m1, h2, m2] of plages) {
      const prevu = (entreprise.openingHoursSpecification || []).find((h) => [].concat(h.dayOfWeek).includes(jours[jour.toLowerCase()]));
      const affiche = `${hhmm(h1, m1)}–${hhmm(h2, m2)}`;
      if (!prevu) ko(`horaires affichés pour « ${jour} » (${affiche}) mais aucun horaire déclaré ce jour-là`);
      else if (affiche !== `${prevu.opens}–${prevu.closes}`) ko(`horaires affichés pour « ${jour} » (${affiche}) différents des horaires déclarés (${prevu.opens}–${prevu.closes})`);
    }
    if (/lundi au vendredi/i.test(visible) && !plages.length) attention('horaires affichés dans un format que le contrôle ne sait pas lire');
  }

  // 12. Identité : la même sur toutes les pages
  if (entreprises.size > 1) {
    const variantes = [...entreprises.values()].map((p) => `${p.length} page(s), ex. ${p[0]}`).join(' ; ');
    erreurs.push(`l'entreprise n'est pas décrite de la même façon partout (${entreprises.size} variantes : ${variantes})`);
  }

  // 13. Logo de l'entité : fichier présent, au moins 112 × 112, dimensions déclarées exactes
  if (!reference) erreurs.push("page d'accueil : nœud de l'entreprise introuvable");
  else {
    const logo = reference.logo || {};
    const url = typeof logo === 'string' ? logo : logo.url;
    const chemin = url ? join(racine, ...decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean)) : null;
    if (!chemin || !existsSync(chemin)) erreurs.push(`logo de l'entreprise introuvable : ${url}`);
    else {
      const d = dimensionsPng(chemin);
      if (d) {
        if (d.largeur < 112 || d.hauteur < 112) erreurs.push(`logo trop petit pour Google (${d.largeur} × ${d.hauteur}, minimum 112 × 112)`);
        if (logo.width && (logo.width !== d.largeur || logo.height !== d.hauteur)) erreurs.push(`logo : dimensions déclarées ${logo.width} × ${logo.height}, fichier ${d.largeur} × ${d.hauteur}`);
      }
    }
  }

  // 14. Plan de site XML : toutes les pages indexables, et elles seules ; copies aux adresses usuelles
  const lire = (nom) => (existsSync(join(racine, nom)) ? readFileSync(join(racine, nom), 'utf8') : null);
  const liste = lire('sitemap-0.xml');
  if (!lire('sitemap-index.xml') || !liste) erreurs.push('plan de site XML absent (sitemap-index.xml ou sitemap-0.xml)');
  else {
    const dansLePlan = [...liste.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const attendues = [...indexables].sort();
    for (const u of attendues) if (!dansLePlan.includes(u)) erreurs.push(`plan de site XML : page indexable absente (${u})`);
    for (const u of dansLePlan) if (!indexables.has(u)) erreurs.push(`plan de site XML : adresse non indexable ou inexistante (${u})`);
    if (new Set(dansLePlan).size !== dansLePlan.length) erreurs.push('plan de site XML : adresse en double');
    // Date de dernière modification : présente, plausible, et la même que dans les données structurées de la page
    const jourJ = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);
    for (const [, loc, reste] of liste.matchAll(/<url><loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g)) {
      const date = (reste.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1];
      if (!date) { erreurs.push(`plan de site XML : pas de date de modification pour ${loc}`); continue; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > jourJ) erreurs.push(`plan de site XML : date « ${date} » invalide ou dans le futur pour ${loc}`);
      if (datesDeclarees.get(loc) !== date) erreurs.push(`plan de site XML : date ${date} différente de celle des données structurées (${datesDeclarees.get(loc) || 'absente'}) pour ${loc}`);
    }
    for (const copie of ['sitemap.xml', 'sitemaps.xml']) if (!lire(copie)) erreurs.push(`plan de site XML : /${copie} absent (réponse 404 pour les outils qui l'interrogent)`);
    const robots = lire('robots.txt') || '';
    if (!/^Sitemap:\s*\S+\/sitemap-index\.xml\s*$/m.test(robots)) erreurs.push('robots.txt ne déclare pas sitemap-index.xml');
  }

  return { erreurs, avertissements, pages: controlees };
}

// ── Intégration Astro ───────────────────────────────────────────────
export default function verifierSchemas() {
  return {
    name: 'verifier-schemas',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        let racine = fileURLToPath(dir);
        if (existsSync(join(racine, 'client'))) racine = join(racine, 'client');
        const { erreurs, avertissements, pages } = verifier(racine);
        for (const a of avertissements) logger.warn(a);
        if (erreurs.length) {
          for (const e of erreurs) logger.error(e);
          throw new Error(`Données structurées : ${erreurs.length} incohérence(s) sur ${pages} pages. Construction arrêtée.`);
        }
        logger.info(`données structurées cohérentes sur ${pages} pages`);
      },
    },
  };
}

// ── Lancement direct ────────────────────────────────────────────────
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { erreurs, avertissements, pages } = verifier(process.argv[2] || 'dist/client');
  for (const a of avertissements) console.warn('attention :', a);
  for (const e of erreurs) console.error('erreur :', e);
  console.log(`${pages} pages contrôlées, ${erreurs.length} erreur(s), ${avertissements.length} avertissement(s)`);
  process.exit(erreurs.length ? 1 : 0);
}
