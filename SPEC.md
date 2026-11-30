# PyAMS portal components — Technical specification

## Identity

- **Name**: PyAMS_portal UI components
- **Package**: `@pyams/portal` (npm) / `pyams_portal` (Python)
- **Language**: TypeScript (strict, no `any`)
- **Base**: React 19 + Bootstrap 5
- **Build**: Vite + Module Federation (container name `pyams_portal`)
- **Host framework**: [MyAMS.js](../myams_js/SPEC.md) v3
- **Backend**: PyAMS v3 (Python)

This document describes the **architecture, the functional rules and the non-obvious behaviours**
of the JavaScript components shipped with the `pyams_portal` Python package. The exhaustive,
per-component API reference (registry keys, props, JSON configuration examples) lives under
[`docs/components/`](docs/components/).

It is the counterpart, for this package, of the MyAMS.js `SPEC.md`: everything stated there
(fundamental principles, navigation actions, Event Bus, themes, conventions) applies here and is
**not** repeated.

## Architecture

### An external MyAMS extension

`pyams_portal` is a **third-party MyAMS extension**: it lives outside of the MyAMS monorepo but is
built and loaded exactly like the extensions shipped with it, and like `pyams_content`.

```
pyams_portal/
├── components/                        # All MyAMS.js components sources (JS extension)
│   ├── package/                       # TypeScript sources of the extension
│   │   ├── components/
│   │   │   ├── common/
│   │   │   │   └── devices.ts         # Bootstrap devices and their icons (shared)
│   │   │   └── portal-page/           # `pyams_portal.page` — template layout editor
│   │   │       ├── PortalPage.tsx     # Registered component: state, server calls, drag & drop
│   │   │       ├── PortalToolbar.tsx  # Toolbar (new row / slot / portlets, device selector)
│   │   │       ├── PortalRow.tsx      # A row
│   │   │       ├── PortalSlot.tsx     # A slot (block), with its resize and offset handles
│   │   │       ├── PortalPortlet.tsx  # A portlet (component)
│   │   │       ├── parts.tsx          # Shared building blocks (action button, drop marker)
│   │   │       ├── context.ts         # React context shared by the sub-components
│   │   │       ├── layout.ts          # Pure layout model (immutable operations, request payloads)
│   │   │       ├── preview.ts         # Parser of the legacy portlets previews
│   │   │       ├── dnd.ts             # Drag & drop helpers (sources, targets, insertion index)
│   │   │       └── api.ts             # Server interactions (ApiClient, modals, confirmations)
│   │   ├── locales/                   # Translation bundles (8 languages)
│   │   ├── styles/PyAMS_portal.scss   # SCSS, injected at runtime (?inline)
│   │   ├── types/                     # Public types (portal.ts) + ambient declarations
│   │   ├── i18n.ts                    # registerTranslations()
│   │   └── index.ts                   # Library entry point — registers the components
│   ├── scripts/                       # Build scripts (pre-compression)
│   ├── shims/                         # Copy of myams_js/packages/extensions/_shared
│   └── tests/                         # Vitest + React Testing Library
├── docs/components/                   # Per-component API reference
└── src/pyams_portal/zmi/resources/{dev,prod}/   # Build output (Fanstatic)
```

The build output goes into the **Python package resources**, so the bundles are served by
Fanstatic. The `remoteUrl` of the extension must point to `remoteEntry.js` (the Module Federation
container), never to the library bundle `pyams-portal-<version>.js`.

#### Build and distribution

- The production build is minified, has no source maps and is pre-compressed (Brotli + gzip,
  `components/scripts/precompress.mjs`, a copy of the MyAMS.js script); Module Federation type
  declarations are not generated (`dts: false`).
- The `pyams_portal` wheel only ships `prod/`; the `dev/` build is distributed in the `pyams_portal_dev`
  package (`packaging/dev/`, built with `python -m build packaging/dev`) and installed through the
  `pyams_portal[dev]` extra.
- The Fanstatic resource is declared with `myams_js.build_resource(..., library=library)`: when
  `dev/` is not installed, the production build is used in every mode.

The legacy jQuery implementation (`src/pyams_portal/zmi/resources/js/layout.js`, MyAMS v1/v2) is
kept for the classic ZMI; the React component is its MyAMS v3 counterpart and relies on **the very
same server API and data structure**, which are left untouched.

### Shared modules — the core is never re-bundled

`vite.config.ts` aliases `@myams/core/all` (and React, ReactDOM, i18next, react-i18next) onto the
shims of `components/shims/`, which re-export the members of the global `window.__myams_shared__` published by
the host: nothing of the core, and no second copy of React, ends up in the bundle.

- **Always import from `@myams/core/all`**, never from `@myams/core`.
- **Only what the shim re-exports is available.** The members used by this package are `ApiClient`,
  `ComponentRegistry`, `CustomActionRegistry`, `EventBus`, `Icon`, `NavigationHandler`, `Tooltip`.
- `components/package/types/myams-core.d.ts` is a hand-written subset of the core API: **keep it in sync** with
  `myams_js/packages/core/src/shared.ts`.
- Every props interface must be **exported** and **explicitly imported**: the Module Federation DTS
  plugin (currently disabled, `dts: false`) only compiles the exposed entry points (`#TYPE-001`
  otherwise).

## Components

| Registry key | Role | Exposed as | Status |
| --- | --- | --- | --- |
| `pyams_portal.page` | Portal template layout editor (rows, slots, portlets) | `./PortalPage` | ✅ |

The sub-components (`PortalToolbar`, `PortalRow`, `PortalSlot`, `PortalPortlet`) are internal and
**not** registered: they cannot be instantiated from a JSON configuration.

### `pyams_portal.page`

Full reference: [`docs/components/portal-page.md`](docs/components/portal-page.md).

#### Data model

A portal template is a three-level structure, mirroring the PyAMS `IPortalTemplateConfiguration`:

| Level | Server identifier | Layout rule |
| --- | --- | --- |
| **Row** | Its index in the rows list (0 based) | Always spans the whole page width. |
| **Slot** (block) | Its unique name | Width of 1 to 12 Bootstrap grid columns and offset of 0 to 11 columns **per device** (`col-*`, `offset-*`); width + offset ≤ 12. |
| **Portlet** (component) | Its unique `portlet_id` | Always spans the whole width of its slot. |

Several portlets of the same type (`name`) may live in the same slot: a portlet is always identified
by its `id`, never by its type.

Since the server identifies rows by position, the client gives every row an additional **stable
key** (never sent to the server) so React can follow a row through moves; the row indices sent to
the server are always computed from the current order.

The five devices are the Bootstrap ones handled by PyAMS: `xs`, `sm`, `md`, `lg`, `xl`. The device
selector only changes the **displayed** widths and offsets (and the maximum width of the layout
area); every width or offset change applies to the selected device only.

#### Functional rules

- **Rows** can be added (toolbar), moved by drag & drop and deleted. A row containing at least one
  portlet can't be deleted (an alert is displayed, as in the legacy UI).
- **Slots** can be added in a row, moved inside their row or to another row, resized by dragging
  their right edge, shifted (offset: empty columns on their left) by dragging their left edge
  horizontally, shown/hidden (server-side visibility), collapsed (client-side only, to hide
  their portlets during the layout), edited (properties modal) and deleted. A slot containing
  portlets can't be deleted.
- **Portlets** can be added to a slot, moved inside their slot or to another slot, collapsed
  (client-side only; their header and actions stay visible), edited (properties modal) and
  deleted.
- A portlet displays its **title** (type label) and its actions, then a line holding its
  **renderer** and the **devices** it is visible on, then its **properties** as HTML rendered by the
  server.
- The **toolbar** holds the "new row" and "new slot" buttons, the portlet types chosen by the
  server (`toolbarPortlets`), a button opening the add form for any other portlet type, and the
  device selector.
- Every toolbar button can be **clicked** (the element is added at the end, or the add form is
  opened) or **dragged** to the exact position of the new element.
- When `canChange` is `false` the layout is read-only: no toolbar button, no drag & drop, no row or
  slot action. Portlets properties remain editable, since a portlet of a shared template may
  override its settings locally.

#### Server-driven, with the existing API

The component holds no business rule beyond the layout structure: permissions (`canChange`,
`canDeletePortlets`, `canDelete`) and the list of toolbar portlets are decided by the server. Every
change is sent to the existing PyAMS views, whose names are relative to the `location` prop:

| Operation | Endpoint | Kind |
| --- | --- | --- |
| Add a row | `add-template-row.json` | JSON |
| Reorder rows | `set-template-row-order.json` | JSON |
| Delete a row | `delete-template-row.json` | JSON |
| Add a slot | `add-template-slot.html` | Form (modal) |
| Slot properties | `slot-properties.html` | Form (modal) |
| Reorder slots | `set-template-slot-order.json` | JSON |
| Show / hide a slot | `switch-slot-visibility.json` | JSON |
| Resize a slot | `set-slot-width.json` | JSON |
| Shift a slot (offset) | `set-slot-offset.json` | JSON |
| Delete a slot | `delete-template-slot.json` | JSON |
| Add a portlet | `add-template-portlet.html` | Form (modal) |
| Add a dropped portlet | `drop-template-portlet.json` | JSON |
| Portlet properties | `portlet-properties.html` | Form (modal) |
| Reorder portlets | `set-template-portlet-order.json` | JSON |
| Delete a portlet | `delete-template-portlet.json` | JSON |

- **JSON views** are called with `ApiClient.post(url, body)`: the client adds the authentication and
  CSRF headers, rejects failed requests and processes the `@myams.*` fields of the answer. A
  response whose `status` is `error` is rejected too. The PyAMS `request.get_param()` method reads
  the parameters from the JSON body; nested structures (orders) are sent as **JSON strings**, as the
  views expect them.
- **Endpoint URLs are always absolute**: `ApiClient` prefixes any URL which doesn't start with
  `http(s)://` with its `/api` base URL, and the MyAMS modals rewrite root-relative URLs. The
  `location` is resolved against the document URL, then every endpoint against the `location`.
- **Forms** are opened in MyAMS modals (`NavigationHandler`, `type: 'modal'`).
- The changes made by the server (created or updated slots and portlets) are notified through the
  **`@myams.events`** of the forms and JSON views responses, which `ApiClient` emits on the Event
  Bus, where the component listens for them (see below).

#### Optimistic updates and rollback

Moves and resizes are applied **immediately** to the layout, then sent to the server. When the
request fails, the previous layout is restored — unless something else changed the layout in the
meantime — and the error is displayed in a danger toast. Creations and deletions are only applied
once the server has confirmed them; the action button of the element is disabled while its request
is pending.

The component keeps a mirror of the layout in a ref, so every asynchronous operation reads the
**current** layout, never the one captured when it started.

#### Server events

The component subscribes to four Event Bus events, emitted by the server through the
`@myams.events` field of its responses (`[{ "type": …, "payload": … }]`); their names can be
changed with the matching props, an empty string disabling a subscription. Every payload is written
with the (camelized) data model of the page configuration, and may hold an `id` targeting a single
page editor; an event targeting an unknown slot or portlet is ignored.

| Event (prop) | Payload | Effect |
| --- | --- | --- |
| `portal:slot:add` (`slotAddEvent`) | `id?`, `rowId`, `slot` (`PortalSlot`), `index?` | Appends the new slot to its row, then moves it to `index` or to the position the "new slot" button was dropped at, if any. |
| `portal:slot:reload` (`slotReloadEvent`) | `id?`, `slot` (`PortalSlot`) | Updates the provided slot properties only (`widths` and `offsets` merged per device, bounded to 12 columns together); `portlets`, when provided, replaces the slot portlets. |
| `portal:portlet:add` (`portletAddEvent`) | `id?`, `slotName`, `portlet` (`PortalPortlet`), `index?`, `edit?` | Inserts the portlet into its slot — at `index` or at its drop position, if any — then opens its properties form (unless `edit` is `false`). |
| `portal:portlet:reload` (`portletReloadEvent`) | `id?`, `portlet` (`PortalPortlet`) | Updates the provided portlet properties only; a new `preview` is parsed as on loading, the explicit properties having precedence. |

`drop-template-portlet.json` must answer with a `portal:portlet:add` event as well: since
`ApiClient` emits the events **before** resolving the request, the drop position is kept in a ref
(`pendingPortlet`) while the request is running, and read by the event handler. The position of a
"new slot" button dropped into a row is kept the same way (`pendingSlot`) until the slot add event
is received.

#### Legacy portlets previews

The server renders portlet previews with the `portlet-preview.pt` template, which embeds a header
(label, hidden and "unlinked" icons, action icons) and a renderer line (`PREVIEW_PREFIX`: renderer
label and devices icons, `text-warning` meaning hidden) before the portlet properties; the
`hidden` renderer is rendered as a `fa-ban` stack.

Since the component renders the header and the renderer line itself, `preview.ts` parses such a
preview and extracts `label`, `visible`, `overridden`, `canDelete`, `renderer`, `devices` and
`hidden`, keeping only the properties markup as `preview`. Any other markup is kept unchanged. The
properties explicitly provided in the configuration always override the extracted ones, so the
server may either send the legacy preview as is or the already split properties.

#### Drag & drop

Drag & drop relies on the native HTML5 API, without any third-party dependency:

- a **drag source** is a row gutter, a slot header, a portlet header or a toolbar button
  (`row`, `slot`, `portlet`, `new-row`, `new-slot`, `new-portlet` kinds);
- a **drop container** is the rows list, the slots list of a row or the portlets list of a slot;
  each accepts its own kind of sources only (`accepts()`);
- the **insertion index** is computed from the pointer position against the items of the container
  (`verticalInsertionIndex()` for rows and portlets, `gridInsertionIndex()` for the wrapping slots of
  a row), and materialized by a drop marker; a drop which would leave the element in place is
  ignored and shows no marker;
- the drag state is rendered on the next tick, since changing the DOM synchronously in `dragstart`
  cancels the drag in some browsers; `setData()` is always called, as required by Firefox.

Slots are resized with pointer events on their right edge, and shifted with pointer events on
their left edge: the change in columns is the horizontal pointer move divided by the twelfth of the
row width, and the new width or offset is sent once the pointer is released (`set-slot-width.json`
with a `width` parameter, or `set-slot-offset.json` with an `offset` parameter). Both edges are
also keyboard-operable separators (arrows ±1, `Home`, `End`).

The width and the offset of a slot can never exceed 12 columns together, for the selected device:
the maximum width is `12 − offset` and the maximum offset is `12 − width` (and at most 11, the
largest Bootstrap `offset-*` class). Values are bounded both live, during the pointer move, and
before being sent. The offset is displayed as a hatched area on the left of the slot, and as a
`+N` badge in its header.

#### Confirmations and alerts

The core `ConfirmService` is not shared with the extensions. Deletions are therefore confirmed
through a `custom` navigation action (`pyams_portal.confirmed`, registered in the
`CustomActionRegistry`) guarded by a `confirm` object: the core displays its confirmation dialog and
only runs the handler — which resolves the confirmation — when the user accepts. Blocking messages
use the same mechanism with `confirm.alert: true`. `window.confirm()` and a toast are used as
fallbacks when the registry is not available.

#### Page reload event

The `portal:page:reload` Event Bus event (name configurable with `reloadEvent`) replaces the
whole layout and/or the toolbar portlets; its `id` targets a single page. A new `rows` prop
replaces the layout as well.

#### Tooltips

The titles of every action control (header actions, drag handles, slot resize and offset handles, toolbar
buttons) are displayed with the core `Tooltip` component, through the `ActionTooltip` wrapper of
`parts.tsx`, instead of native `title` attributes. The core tooltip renders its title as **HTML**:
the texts — which may contain server-provided names — are escaped with `escapeHtml()`. Tooltips
are disabled (hence hidden) during drag operations and slot resizing or shifting, since the dragged element
never receives the `mouseleave` event which would hide them.

#### Stylesheet injection

Under Module Federation the CSS imported by a remote is not injected into the host page: the SCSS is
imported as a string (`?inline`) and injected once as a `<style id="pyams-portal-styles">`
element. MyAMS sets a light `--bs-btn-hover-color` on every `.btn`, which would make icon buttons
fade out when hovered: the header actions, drag handles and toolbar buttons redefine the Bootstrap
button variables with a higher specificity (`.btn.portal-page__action`…). Rules are prefixed by `.portal-page`, `.portal-toolbar`, `.portal-row`, `.portal-slot` and
`.portal-portlet`, and colours are read from the Bootstrap CSS custom properties so the editor
follows the active theme.

#### Differences with the legacy editor

- A new portlet whose properties modal is cancelled is **not** deleted automatically (the modal
  cancellation can't be detected reliably).
- The custom CSS class of a slot is informative only and is not applied in the editor.
- A click on a toolbar portlet opens `add-template-portlet.html` with
  `form.widgets.portlet_name` set, to preselect the portlet type in the add form.

## Known technical pitfalls and solutions

### `ApiClient` rejects with a plain object, not with an `Error`

`ApiError` is `{status, message, details}`: `errorMessage()` (`api.ts`) reads `message` from either
shape (a network failure rejects with an `Error`).

### Endpoints URLs must be absolute

A root-relative URL (`/template/add-template-row.json`) sent to `ApiClient` becomes
`/api/template/add-template-row.json`. `endpointUrl()` always returns an absolute URL.

### Event handlers must read the current layout

The Event Bus subscriptions only depend on the events names and the page `id`: their handlers are
kept in a ref updated on every render, and they read the layout from `layoutRef`, never from a
stale closure.

### The package entry point is not evaluated by the host

The host calls `container.get('./PortalPage')`, which evaluates the exposed module only: each of them calls
`registerTranslations()` by itself, and `PortalPage.tsx` also injects its stylesheet.
`components/tests/extension-entry*.test.tsx` guard against this regression, one test file per exposed module.

## Server-side integration

The Python side must:

1. declare the Fanstatic resource with `build_resource('dev/remoteEntry.js', minified='prod/remoteEntry.js', library=library)` and an
   `IComponentRegistration` utility mapping each exposed module to its registry key
   (`./PortalPage` → `pyams_portal.page`), as done in
   `src/pyams_portal/zmi/__init__.py`;
2. provide the component configuration (`{ "component": "pyams_portal.page", "props": { … } }`),
   typically through an `IUIConfiguration` adapter of the template layout view; the props are
   camelized by the server;
3. declare the JSON views **without** the `xhr=True` predicate, since `ApiClient` doesn't send the
   `X-Requested-With` header.

## Conventions

Everything stated in the MyAMS.js `SPEC.md` applies. Specific to this package:

- **Files**: components in `PascalCase.tsx` under `components/package/components/{area}/`; pure helpers in
  `camelCase.ts`, colocated with their component; public types in `components/package/types/`, always
  exported; tests under `components/tests/`.
- **Registry keys**: `pyams_portal.{name}`, with `@pyams/portal` as `source`; form fields use the
  `form.{type}` key instead, which the core `FormField` resolves from the field `type`.
- **Form fields**: they expose a static `getSubmittedValues` serializer reproducing the wire format
  of the matching PyAMS widget (including its `{name}-empty-marker` input), and accept a
  `defaultValue` used when the field has no value.
- **i18n**: `registerTranslations()` is called from every exposed module, in the 8 languages of the
  MyAMS core (`en`, `fr`, `es`, `de`, `zh`, `hi`, `ar`, `pt`); only English is embedded, the other
  languages are lazy-loaded (`components/shims/extensionRuntime.mjs`); all keys live under `portal.*`, and
  `components/tests/i18n.test.tsx` enforces their parity across locales.
- **Tests**: Vitest + React Testing Library (jsdom); `@myams/core/all` and `react-i18next` are
  replaced by the mocks of `components/tests/mocks/`. jsdom implements neither `DragEvent` nor `PointerEvent`:
  the tests define `clientX`/`clientY` on the fired events and mock `getBoundingClientRect()`.

| Command | Role |
| --- | --- |
| `npm run build` | Development **and** production builds |
| `npm run build:dev` / `npm run build:prod` | A single build |
| `npm run typecheck` | `tsc --noEmit` over the whole `components/package/` directory |
| `npm test` | Unit tests |
| `npm run test:ci` | Unit tests with LCOV coverage |
