import { defineConfig } from 'vite';
import { federation } from '@module-federation/vite';
import path from 'node:path';
import pkg from './package.json' with { type: 'json' };

// ─── Chemin vers les shims MyAMS (copie locale ou sous-module git) ────────────
// Pour un projet externe : copier le dossier _shared depuis myams_js/packages/extensions/_shared/
// ou pointer vers celui-ci si le monorepo est disponible en local.
const sharedDir = path.resolve(__dirname, 'shims');

// Répertoire de sortie dans le package Python (ressources Fanstatic)
const staticDir = path.resolve(__dirname, 'src/pyams_portal/zmi/resources');

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  const suffix = isProd ? '.min' : '';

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
        // Exemple : './MyComponent': './package/components/my-component/MyComponent',
        exposes: {
            './PortalPage': './package/components/portal-page/PortalPage',
            './BootstrapDevicesField': './package/components/bootstrap-devices/BootstrapDevicesField',
        },
        shared: {},
        // Les déclarations TypeScript (@mf-types) ne servent qu'aux
        // développeurs consommant le remote : inutiles — et indésirables —
        // dans les ressources publiées en production.
        dts: !isProd,
      }),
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
      outDir: path.join(staticDir, isProd ? 'prod' : 'dev'),
      emptyOutDir: true,
      // Pas de sourcemaps en production : la librairie Fanstatic expose
      // publiquement tout le dossier 'resources', ce qui rendrait le code
      // source TypeScript téléchargeable.
      sourcemap: !isProd,
      lib: {
        entry: './package/index.ts',
        formats: ['es'],
        fileName: `pyams-portal-${pkg.version}${suffix}`,
      },
      rollupOptions: {
        external: [],
      },
    },
  };
});
