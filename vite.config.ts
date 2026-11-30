import { defineConfig, type Plugin } from 'vite';
import { federation } from '@module-federation/vite';
import path from 'node:path';
import pkg from './package.json' with { type: 'json' };
import { formatStats, precompressDirectory } from './components/scripts/precompress.mjs';

// ─── Chemin vers les shims MyAMS (copie locale ou sous-module git) ────────────
// Pour un projet externe : copier le dossier _shared depuis myams_js/packages/extensions/_shared/
// ou pointer vers celui-ci si le monorepo est disponible en local.
const sharedDir = path.resolve(__dirname, 'components/shims');

// Répertoire de sortie dans le package Python (ressources Fanstatic)
const staticDir = path.resolve(__dirname, 'src/pyams_portal/zmi/resources');

/**
 * Pré-compression (Brotli + gzip) du build de production, une fois tous les fichiers
 * écrits : un serveur frontal (nginx `brotli_static` / `gzip_static`…) peut ainsi les
 * servir directement, sans compression à la volée.
 */
function precompressPlugin(dir: string): Plugin {
  return {
    name: 'pyams-precompress',
    apply: 'build',
    closeBundle: {
      sequential: true,
      order: 'post',
      handler() {
        console.log(formatStats(path.relative(process.cwd(), dir), precompressDirectory(dir)));
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  const suffix = isProd ? '.min' : '';
  const outDir = path.join(staticDir, isProd ? 'prod' : 'dev');

  return {
    define: {
      'process.env.NODE_ENV': JSON.stringify(mode),
      'process.env.FEDERATION_DEBUG': 'undefined',
    },
    resolve: {
      alias: [
        // ── Singletons React ───────────────────────────────────────────────────
        { find: /^react\/jsx-runtime$/, replacement: path.join(sharedDir, 'react-jsx-runtime-shim.mjs') },
        { find: /^react\/jsx-dev-runtime$/, replacement: path.join(sharedDir, 'react-jsx-runtime-shim.mjs') },
        { find: /^react-dom$/, replacement: path.join(sharedDir, 'react-dom-shim.mjs') },
        { find: /^react$/, replacement: path.join(sharedDir, 'react-shim.mjs') },
        { find: /^react-i18next$/, replacement: path.join(sharedDir, 'react-i18next-shim.mjs') },
        { find: /^i18next$/, replacement: path.join(sharedDir, 'i18next-shim.mjs') },
        // ── Core MyAMS (composants + systèmes) ────────────────────────────────
        // Important : l'alias doit être sur un sous-chemin, PAS sur '@myams/core' exact
        // car rollup.external intercepte le chemin exact avant la résolution d'alias.
        { find: /^@myams\/core\/all$/, replacement: path.join(sharedDir, 'myams-core-shim.mjs') },
      ],
    },
    plugins: [
      federation({
        name: 'pyams_portal',
        filename: 'remoteEntry.js',
        // Composants exposés au host MyAMS (clé Module Federation → module source).
        // Chaque module exposé doit enregistrer lui-même les traductions de l'extension
        // (appel de `registerTranslations()`), car le host n'évalue que ce module.
        // Exemple : './MyComponent': './components/package/components/my-component/MyComponent',
        exposes: {
            './PortalPage': './components/package/components/portal-page/PortalPage'
        },
        shared: {},
        // Les déclarations TypeScript (@mf-types) ne servent qu'aux développeurs
        // consommant le remote : elles ne sont générées dans aucun mode.
        dts: false,
      }),
      ...(isProd ? [precompressPlugin(outDir)] : []),
    ],
    css: {
      preprocessorOptions: {
        scss: {
          silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'],
        },
      },
    },
    build: {
      target: 'es2020',
      // `vite build` minifie toujours par défaut, quel que soit le mode :
      // il faut donc désactiver explicitement la minification en mode développement.
      minify: isProd,
      outDir,
      emptyOutDir: true,
      // Pas de sourcemaps en production : la librairie Fanstatic expose
      // publiquement tout le dossier 'resources', ce qui rendrait le code
      // source TypeScript téléchargeable.
      sourcemap: !isProd,
      lib: {
        entry: './components/package/index.ts',
        formats: ['es'],
        fileName: `pyams-portal-${pkg.version}${suffix}`,
      },
      rollupOptions: {
        external: [],
      },
    },
  };
});
