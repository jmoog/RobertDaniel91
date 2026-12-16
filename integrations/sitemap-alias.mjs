// ════════════════════════════════════════════════════════════════════
// ADRESSES USUELLES DU PLAN DE SITE XML (déc. 2026)
//
// @astrojs/sitemap écrit sitemap-index.xml (l'index, déclaré dans robots.txt
// et dans la Search Console) et sitemap-0.xml (la liste des pages).
// Beaucoup d'outils interrogent d'office /sitemap.xml, et l'ancien site
// WordPress (SEOPress) publiait /sitemaps.xml : ces deux adresses répondaient
// 404. On en fait de vraies copies, servies en 200 :
//   /sitemap.xml   la liste des pages (lisible par tous les outils)
//   /sitemaps.xml  l'index
// À placer après sitemap() dans astro.config.mjs.
// ════════════════════════════════════════════════════════════════════
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export default function aliasSitemap() {
  return {
    name: 'alias-sitemap',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        let racine = fileURLToPath(dir);
        if (existsSync(join(racine, 'client'))) racine = join(racine, 'client');
        const index = join(racine, 'sitemap-index.xml');
        const liste = join(racine, 'sitemap-0.xml');
        if (!existsSync(index) || !existsSync(liste)) throw new Error('Plan de site XML introuvable : sitemap-index.xml ou sitemap-0.xml manque.');
        // Tant que le site tient dans un seul fichier, /sitemap.xml est la liste elle-même ; au-delà, l'index
        copyFileSync(existsSync(join(racine, 'sitemap-1.xml')) ? index : liste, join(racine, 'sitemap.xml'));
        copyFileSync(index, join(racine, 'sitemaps.xml'));
        logger.info('sitemap.xml et sitemaps.xml écrits');
      },
    },
  };
}
