// ════════════════════════════════════════════════════════════════════
// DATE DE DERNIÈRE MODIFICATION DE CHAQUE PAGE (déc. 2026)
//
// Google ne se sert de <lastmod> que s'il est exact. Une date recopiée à la
// main ou la date de construction ne le sont pas. Ici la date est constatée :
// à chaque construction, on prend l'empreinte du contenu de chaque page
// (title, meta description, texte et liens du contenu, photos, données
// structurées propres à la page). Si l'empreinte a changé depuis la dernière
// publication, la page reçoit la date du jour ; sinon elle garde la sienne.
//
// Le registre est src/data/dates-pages.json : il se publie avec le reste.
// La même date sert au plan de site XML (<lastmod>) et aux données
// structurées (dateModified du nœud de page) : elles ne peuvent pas diverger.
//
// À placer avant sitemap() dans astro.config.mjs.
// Comparer une copie du site en ligne au registre :
//   node integrations/dates-pages.mjs --comparer <dossier>
// ════════════════════════════════════════════════════════════════════
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REGISTRE = fileURLToPath(new URL('../src/data/dates-pages.json', import.meta.url));
const dates = new Map(); // adresse canonique → AAAA-MM-JJ

/** Date de dernière modification d'une page, connue une fois la construction terminée. */
export const dateDe = (url) => dates.get(url);

const aujourdhui = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};

function fichiersHtml(dossier) {
  const sortie = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiersHtml(chemin));
    else if (nom === 'index.html') sortie.push(chemin);
  }
  return sortie;
}

const BLOC = /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/;
const sansDate = (v) => {
  if (Array.isArray(v)) return v.map(sansDate);
  if (typeof v !== 'object' || v === null) return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'dateModified').map(([k, x]) => [k, sansDate(x)]));
};

/** Empreinte du contenu d'une page : ce qui, en changeant, justifie une nouvelle date. */
export function empreinte(html) {
  const un = (motif) => (html.match(motif) || ['', ''])[1];
  const principal = un(/<main[^>]*>([\s\S]*)<\/main>/).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ');
  const texte = principal.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| | /g, ' ').replace(/\s+/g, ' ').trim();
  const liens = [...principal.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]);
  const medias = [...principal.matchAll(/<(?:img|video|source)\b[^>]*\b(?:src|poster)="([^"]+)"/g)].map((m) => m[1]);
  // Données structurées propres à la page : l'entreprise et le site, communs à tout le site, ne comptent pas
  let schemas = '';
  try {
    const graphe = JSON.parse(un(BLOC))['@graph'] || [];
    schemas = JSON.stringify(sansDate(graphe.filter((n) => !/#(localbusiness|website)$/.test(n['@id'] || ''))));
  } catch { /* page sans données structurées */ }
  const contenu = [un(/<title>([\s\S]*?)<\/title>/), un(/<meta name="description" content="([^"]*)"/), texte, liens.join('|'), medias.join('|'), schemas];
  return createHash('sha256').update(contenu.join('\n\u0000\n')).digest('hex').slice(0, 16);
}

const canonique = (html) => (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
const indexable = (html) => !/<meta name="robots" content="[^"]*noindex/.test(html) && !/<meta http-equiv="refresh"/i.test(html);
const lireRegistre = () => (existsSync(REGISTRE) ? JSON.parse(readFileSync(REGISTRE, 'utf8')) : {});

export default function datesPages() {
  return {
    name: 'dates-pages',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        let racine = fileURLToPath(dir);
        if (existsSync(join(racine, 'client'))) racine = join(racine, 'client');
        const registre = lireRegistre();
        const suivant = {};
        const jour = aujourdhui();
        const modifiees = [];

        for (const fichier of fichiersHtml(racine).sort()) {
          let html = readFileSync(fichier, 'utf8');
          const url = canonique(html);
          const page = '/' + relative(racine, fichier).split(sep).join('/').replace(/index\.html$/, '');
          if (!url || !indexable(html) || new URL(url).pathname !== page) continue;

          const e = empreinte(html);
          const connue = registre[url];
          const date = connue && connue.empreinte === e ? connue.modifie : jour;
          if (!connue || connue.empreinte !== e) modifiees.push(page);
          suivant[url] = { empreinte: e, modifie: date };
          dates.set(url, date);

          // La même date dans les données structurées de la page
          const bloc = html.match(BLOC);
          if (bloc) {
            const donnees = JSON.parse(bloc[1]);
            const noeud = (donnees['@graph'] || []).find((n) => n['@id'] === `${url}#webpage`);
            if (noeud && noeud.dateModified !== date) {
              noeud.dateModified = date;
              const nouveau = bloc[0].replace(bloc[1], () => JSON.stringify(donnees));
              html = html.replace(bloc[0], () => nouveau);
              writeFileSync(fichier, html);
            }
          }
        }

        const retirees = Object.keys(registre).filter((u) => !(u in suivant));
        if (modifiees.length || retirees.length) {
          const trie = Object.fromEntries(Object.keys(suivant).sort().map((u) => [u, suivant[u]]));
          try { writeFileSync(REGISTRE, JSON.stringify(trie, null, 2) + '\n'); } catch { /* dossier en lecture seule : les dates de cette construction restent valables */ }
          logger.warn(`${modifiees.length} page(s) modifiée(s) depuis le registre, ${retirees.length} retirée(s) : src/data/dates-pages.json mis à jour, à publier avec le reste`);
          for (const p of modifiees.slice(0, 12)) logger.info(`  modifiée : ${p}`);
          if (modifiees.length > 12) logger.info(`  … et ${modifiees.length - 12} autres`);
        } else {
          logger.info(`${dates.size} pages, aucune modification depuis le registre`);
        }
      },
    },
  };
}

// ── Comparer une copie du site (pages téléchargées) au registre ─────
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2] === '--comparer') {
  const dossier = process.argv[3];
  const registre = lireRegistre();
  let ecarts = 0;
  for (const [url, entree] of Object.entries(registre)) {
    const fichier = join(dossier, ...new URL(url).pathname.split('/').filter(Boolean), 'index.html');
    if (!existsSync(fichier)) { console.log('absente :', url); ecarts++; continue; }
    const e = empreinte(readFileSync(fichier, 'utf8'));
    if (e !== entree.empreinte) { console.log('différente :', url, e, '≠', entree.empreinte); ecarts++; }
  }
  console.log(`${Object.keys(registre).length} pages comparées, ${ecarts} écart(s)`);
  process.exit(ecarts ? 1 : 0);
}
