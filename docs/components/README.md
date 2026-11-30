# PyAMS portal components — API reference

Per-component reference of the JavaScript components shipped with the `pyams_portal` package and
loaded into the [MyAMS.js](https://gitlab.com/pyams/myams_js) framework as a Module Federation
extension (`@pyams/portal`, container name `pyams_portal`).

The architecture, the functional rules and the non-obvious behaviours are described in
[`SPEC.md`](../../SPEC.md); this directory is the exhaustive API reference (registry keys, props,
JSON configuration examples).

| Registry key | Component | Documentation |
| --- | --- | --- |
| `pyams_portal.page` | Portal template layout editor (rows, slots and portlets) | [portal-page.md](portal-page.md) |

## Reading a component page

Every page follows the same layout:

- **Description** — what the component does and the behaviours worth knowing.
- **Styling** — the CSS hooks it exposes.
- **Props** — the exhaustive table of its properties and of the nested types.
- **JSON configuration** — ready-to-use server-driven configuration examples.
- **Server API** — the endpoints it calls, with their requests and responses.
- **Accessibility** — the ARIA contract and the keyboard interactions.
- **i18n** — the translation keys it uses.

## Development

| Command | Description |
| --- | --- |
| `npm install` | Install the JavaScript tooling. |
| `npm run build` | Build the extension into `src/pyams_portal/zmi/resources/{dev,prod}/` (`remoteEntry.js`). |
| `npm run typecheck` | TypeScript type checking. |
| `npm test` / `npm run test:ci` | Unit tests (vitest), with LCOV coverage for `test:ci`. |
| `npm run gulp -- <task>` | Legacy resources (`sass_dev`, `sass`, `js`) built with gulp. |

## Adding a component

1. Create it in `components/package/components/<name>/` and export it from `components/package/components/index.ts`;
   the exposed module must call `registerTranslations()` itself (the host only evaluates it).
2. Register it in `components/package/index.ts` with
   `ComponentRegistry.register('pyams_portal.<name>', …, EXTENSION_NAME, '…')` (form fields use a
   `form.<type>` key and expose a static `getSubmittedValues` serializer).
3. Expose it in `vite.config.ts` (`exposes: { './<Name>': './components/package/components/<name>/<Name>' }`).
4. Declare it on the Python side (Fanstatic `Resource` on `dev/remoteEntry.js` /
   `prod/remoteEntry.js`, and an `IComponentRegistration` utility mapping `./<Name>` to
   `pyams_portal.<name>`, as done in `src/pyams_portal/zmi/__init__.py`).
5. Add its tests (including an `extension-entry-*.test.tsx` checking the translations registration),
   its reference page in this directory and its entry in the table above and in `SPEC.md`.

Always import the MyAMS core from `@myams/core/all` (resolved at runtime by `components/shims/myams-core-shim.mjs`
from `window.__myams_shared__`); its types are declared in `components/package/types/myams-core.d.ts`.
