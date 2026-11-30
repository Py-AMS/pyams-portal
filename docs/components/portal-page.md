# `pyams_portal.page` — Portal template layout editor

> Edits the layout of a PyAMS portal template: a page made of **rows**, each row holding
> **slots** (blocks) sized in Bootstrap grid columns, each slot holding **portlets** (components).
> Every element can be added, moved and deleted by drag & drop or from its header actions, and
> every change is sent to the existing PyAMS portal API.

|              |                                                        |
|--------------|--------------------------------------------------------|
| Registry key | `pyams_portal.page`                                    |
| Source       | `components/package/components/portal-page/PortalPage.tsx`        |
| Types        | `components/package/types/portal.ts`                              |
| Category     | Extension                                              |
| Package      | `@pyams/portal`                                        |
| Exposed as   | `./PortalPage` (Module Federation)                     |

## Description

The editor is **server-driven**: the server provides the layout, the permissions, the portlet types
of the toolbar and the location of its API; the component holds the presentation and the
interactions only. The architecture and the design decisions are described in
[`SPEC.md`](../../SPEC.md#pyams_portalpage).

### Toolbar

```
[ ⇥ new row ][ ▥ new slot ]   [ 🖼 ][ ¶ ][ … toolbar portlets ]   [ + ]        Selected display [ md ▾ ]
```

| Button | Click | Drag & drop |
| --- | --- | --- |
| New row | Adds a row at the end of the page. | Drop it between two rows to insert the new row there. |
| New slot | Opens the slot add form (row to choose in the form). | Drop it in a row: the form is opened for this row, and the new slot is moved to the drop position once created. |
| Toolbar portlet | Opens the portlet add form, with this portlet type preselected. | Drop it in a slot: the portlet is created at once, at the drop position, and its properties form is opened. |
| `+` | Opens the portlet add form, for any portlet type. | — |

The device selector (`xs` to `xl`) chooses the device whose slot widths and offsets are displayed and edited;
the layout area is narrowed accordingly (420, 576, 768, 992 or 1200 pixels). The toolbar buttons are
only displayed when `canChange` is `true`; the selector can be hidden with
`showDeviceSelector: false`.

### Rows

A row always spans the whole page width. Its left gutter holds a **drag handle**, its **number**
(1 based) and a **delete** button. A row can be moved by dragging its gutter, and can only be
deleted when none of its slots contains a portlet.

### Slots

A slot is displayed with the `col-{width}` class of the selected device, and with an
`offset-{offset}` class when it has an offset. Its header holds:

- a **drag handle** — the slot can be dropped at another position of its row, or in another row;
- its **name**, followed by its current offset (`+N`, when not null) and width;
- its actions, aligned on the right: **show / hide** (server-side visibility; a hidden slot is
  displayed dimmed with an eye-slash flag), **collapse / expand** (editor only: hides its
  portlets), **properties** (modal form) and **delete** (only when the slot is empty).

Its **right edge** is a resize handle: drag it to change the number of columns of the slot for the
selected device (the change is saved when the pointer is released).

Its **left edge** is an offset handle: drag it horizontally to add (or remove) empty columns on the
left of the slot, inside its row, for the selected device; the offset is displayed as a hatched
area. The width and the offset of a slot can't exceed 12 columns together: the maximum width is
`12 − offset`, and the maximum offset is `12 − width` (11 at most).

### Portlets

A portlet always spans the whole width of its slot. It is made of:

1. a header — drag handle, **title** (portlet type label), *hidden* and *overridden settings* flags,
   and the **collapse / expand**, **properties** and **delete** actions; a red exclamation mark is
   displayed in front of the **properties** action when the portlet redefines the properties of its
   presentation template instead of inheriting them (`inheritParent` is `false`); the header remains
   visible when the portlet is collapsed;
2. a line holding its **renderer** label, followed by the five **device icons** (a device on which
   the portlet is hidden is displayed in warning colour);
3. its **properties**, as HTML rendered by the server.

A portlet using the *hidden* renderer only displays a "Hidden component" notice. A portlet can be
dropped at another position of its slot or in another slot.

### Permissions

| Prop | Effect |
| --- | --- |
| `canChange: false` | Read-only layout: no toolbar button, no drag & drop, no row or slot action. Portlets properties can still be opened, a portlet of a shared template being allowed to override its settings. |
| `canDeletePortlets: false` | Hides the portlets delete action, unless a portlet sets its own `canDelete`. |
| `canDelete` (portlet) | Per-portlet override of `canDeletePortlets`. |

### Saving changes

Moves and resizes are displayed at once and then saved; the previous layout is restored, and a
danger toast displayed, when the server rejects the change. Deletions ask for a confirmation and
are applied once the server has confirmed them.

### Reload event

The layout can be replaced at any time by emitting the reload event (`portal:page:reload` by
default) on the Event Bus, e.g. through the `@myams.events` field of a server response:

```json
{
  "@myams.events": [
    {
      "type": "portal:page:reload",
      "payload": {
        "id": "template-layout",
        "rows": [ { "slots": [ { "name": "Main", "widths": { "md": 12 } } ] } ]
      }
    }
  ]
}
```

A payload without `id` reloads every page editor; `rows` and `toolbarPortlets` are both optional.

## Styling

The styles live in `components/package/styles/PyAMS_portal.scss`, imported as a string and injected once as a
`<style id="pyams-portal-styles">` element. Colours, borders and radii are read from the Bootstrap
CSS custom properties.

Header actions and drag handles redefine the Bootstrap button variables (`--bs-btn-color`,
`--bs-btn-hover-color`…): MyAMS gives every `.btn` a light hover colour, which would make these
icon buttons fade out when hovered, while they must stand out instead (danger actions turn red).
The toolbar buttons get the same treatment.

Available CSS hooks:

- page: `.portal-page` (`--dragging`), `.portal-page__title`, `.portal-page__layout` (`--xs` …
  `--xl`, `data-device`), `.portal-page__rows` (`--active`), `.portal-page__empty`,
  `.portal-page__marker` (`--horizontal` / `--vertical`), `.portal-page__handle`,
  `.portal-page__actions`, `.portal-page__action` (`--danger`), `.portal-page__flag`;
- toolbar: `.portal-toolbar`, `.portal-toolbar__button` (`data-drag-kind`, `data-portlet-name`),
  `.portal-toolbar__image`, `.portal-toolbar__device`;
- rows: `.portal-row` (`--dragging`), `.portal-row__gutter`, `.portal-row__id`,
  `.portal-row__slots` (`--active`), `.portal-row__empty`;
- slots: `.portal-slot` (`--invisible`, `--collapsed`, `--dragging`, `--resizing`, `--offset`,
  `--shifting`),
  `.portal-slot__inner`, `.portal-slot__header`, `.portal-slot__name`, `.portal-slot__offset`,
  `.portal-slot__width`,
  `.portal-slot__portlets` (`--active`, `--hover`), `.portal-slot__empty`, `.portal-slot__resizer`,
  `.portal-slot__shifter`; the offset area is the `.portal-slot--offset::before` pseudo-element, sized
  from the `--portal-slot-width` and `--portal-slot-offset` custom properties;
- portlets: `.portal-portlet` (`--invisible`, `--collapsed`, `--dragging`),
  `.portal-portlet__header`, `.portal-portlet__label`, `.portal-portlet__body`,
  `.portal-portlet__renderer`, `.portal-portlet__devices`, `.portal-portlet__device` (`--hidden`,
  `data-device`, `data-visible`), `.portal-portlet__not-inherited`, `.portal-portlet__hidden`,
  `.portal-portlet__preview`.

## Props

| Prop | Type | Required | Default | Description |
|------|------|:--------:|---------|-------------|
| `location` | `string` | ✅ | — | URL of the portal template (or of the context portal page) hosting the API endpoints; resolved against the document URL. |
| `id` | `string` |  | — | Identifier of the editor, rendered as `data-portal-page` and used to target reload events. |
| `title` | `string` |  | — | Title displayed above the toolbar. |
| `pageName` | `string` |  | — | Portal page name (`''`, `'header'` or `'footer'`); sent as `page_name` parameter to the portlet properties form (`portletProperties` endpoint). |
| `canChange` | `boolean` |  | `false` | Allow the layout changes. |
| `canDeletePortlets` | `boolean` |  | `true` | Default portlets deletion permission. |
| `device` | `BootstrapDevice` |  | `'md'` | Initially selected device. |
| `showDeviceSelector` | `boolean` |  | `true` | Display the device selector. |
| `rows` | `PortalRow[]` |  | `[]` | Template rows. A new value replaces the current layout. |
| `toolbarPortlets` | `PortalToolbarPortlet[]` |  | `[]` | Portlet types displayed in the toolbar. |
| `endpoints` | `Partial<PortalPageEndpoints>` |  | PyAMS views | Endpoints overrides, relative to `location` (or absolute). |
| `reloadEvent` | `string` |  | `'portal:page:reload'` | Event Bus event reloading the editor; an empty string disables it. |
| `slotAddEvent` | `string` |  | `'portal:slot:add'` | Event Bus event adding a slot (see [Server events](#server-events)). |
| `slotReloadEvent` | `string` |  | `'portal:slot:reload'` | Event Bus event updating a slot. |
| `portletAddEvent` | `string` |  | `'portal:portlet:add'` | Event Bus event adding a portlet. |
| `portletReloadEvent` | `string` |  | `'portal:portlet:reload'` | Event Bus event updating a portlet. |
| `className` | `string` |  | — | Extra CSS class. |

### `BootstrapDevice`

`'xs' | 'sm' | 'md' | 'lg' | 'xl'`.

### `PortalRow`

| Property | Type | Description |
| --- | --- | --- |
| `slots` | `PortalSlot[]` | Slots of the row, in display order. The row server ID is its index in `rows`. |

### `PortalSlot`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | — | Unique slot name (**required**). |
| `visible` | `boolean` | `true` | Server-side visibility of the slot. |
| `widths` | `Partial<Record<BootstrapDevice, number>>` | `12` for every device | Width in grid columns (1 to 12) for each device. |
| `offsets` | `Partial<Record<BootstrapDevice, number>>` | `0` for every device | Offset in grid columns (0 to 11) for each device; width + offset ≤ 12. |
| `cssClass` | `string` | — | Custom CSS class (informative, not applied in the editor). |
| `portlets` | `PortalPortlet[]` | `[]` | Portlets of the slot, in display order. |

### `PortalPortlet`

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `number \| string` | — | Unique portlet ID, `portlet_id` (**required**). |
| `name` | `string` | — | Portlet type identifier, `portlet_name`. |
| `label` | `string` | `name` | Portlet type label, displayed as title. |
| `visible` | `boolean` | `true` | `false` when the portlet settings are not visible (flag). |
| `renderer` | `string` | — | Label of the selected renderer. |
| `hidden` | `boolean` | `false` | `true` when the *hidden* renderer is selected. |
| `devices` | `Partial<Record<BootstrapDevice, boolean>>` | — | Devices on which the portlet is displayed (`false` = hidden). |
| `overridden` | `boolean` | `false` | Settings differ from those of the inherited template (flag). |
| `inheritParent` | `boolean \| null` | — | Portlet configuration inheritance (`inherit_parent`); when `false`, the portlet redefines the properties of its presentation template and a red exclamation mark is displayed in front of its properties action. `null` or missing when the portlet can't inherit (template portlet). |
| `canDelete` | `boolean` | `canDeletePortlets` | Portlet deletion permission. |
| `preview` | `string` | — | Portlet properties, as server-rendered HTML. |

The renderer line is displayed when `renderer` or `devices` is set. `preview` also accepts a full
**legacy preview**, as rendered by the `portlet-preview.pt` template (with its header and its
renderer line): `label`, `visible`, `overridden`, `canDelete`, `renderer`, `devices` and `hidden`
are then extracted from it, the explicitly provided properties taking precedence.

The Font Awesome tags of the preview (such as `<i class="far fa-square"></i>`) are replaced by
the equivalent Font Awesome 6 icons of the react-icons package (`fa-square` → `fa6/FaSquare`): the
style prefix (`fas`, `far`, `fab`…) and the modifier classes (`fa-2x`, `fa-spin`…) are ignored,
`fa-fw` becomes `myams-icon--fw`, and the other CSS classes and attributes are kept. An icon which
doesn't exist in react-icons is left unchanged.

### `PortalToolbarPortlet`

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | Portlet type identifier, `portlet_name` (**required**). |
| `label` | `string` | Portlet type label, used in the button tooltip (**required**). |
| `image` | `string` | Button image URL. |
| `icon` | `string` | Button icon, react-icons `"prefix/Name"` format (used without `image`; `fa6/FaPuzzlePiece` by default). |

### `PortalPageEndpoints`

| Key | Default |
| --- | --- |
| `addRow` | `add-template-row.json` |
| `setRowOrder` | `set-template-row-order.json` |
| `deleteRow` | `delete-template-row.json` |
| `addSlot` | `add-template-slot.html` |
| `slotProperties` | `slot-properties.html` |
| `setSlotOrder` | `set-template-slot-order.json` |
| `switchSlotVisibility` | `switch-slot-visibility.json` |
| `setSlotWidth` | `set-slot-width.json` |
| `setSlotOffset` | `set-slot-offset.json` |
| `deleteSlot` | `delete-template-slot.json` |
| `addPortlet` | `add-template-portlet.html` |
| `dropPortlet` | `drop-template-portlet.json` |
| `portletProperties` | `portlet-properties.html` |
| `setPortletOrder` | `set-template-portlet-order.json` |
| `deletePortlet` | `delete-template-portlet.json` |

### `PortalPageReloadPayload`

| Property | Type | Description |
| --- | --- | --- |
| `id` | `string` | Targeted editor `id`; every editor is reloaded when missing. |
| `rows` | `PortalRow[]` | New layout. |
| `toolbarPortlets` | `PortalToolbarPortlet[]` | New toolbar portlets. |

## JSON configuration

### Complete page

A three-row template — header, two-column body with a sidebar, footer — edited by a manager:

```json
{
  "component": "pyams_portal.page",
  "props": {
    "id": "template-layout",
    "title": "Home page template",
    "location": "https://www.example.com/admin/++templates++/home",
    "pageName": "",
    "canChange": true,
    "canDeletePortlets": true,
    "device": "lg",
    "showDeviceSelector": true,
    "toolbarPortlets": [
      { "name": "pyams_portal.portlet.html", "label": "Rich text", "icon": "fa6/FaParagraph" },
      { "name": "pyams_portal.portlet.image", "label": "Image", "image": "/--static--/pyams_portal/img/image.png" },
      { "name": "pyams_portal.portlet.carousel", "label": "Carousel", "icon": "fa6/FaImages" },
      { "name": "pyams_portal.portlet.cards", "label": "Cards", "icon": "fa6/FaTableCells" }
    ],
    "rows": [
      {
        "slots": [
          {
            "name": "Header",
            "visible": true,
            "widths": { "xs": 12, "sm": 12, "md": 12, "lg": 12, "xl": 12 },
            "portlets": [
              {
                "id": 1,
                "name": "pyams_portal.portlet.image",
                "label": "Image",
                "renderer": "Default image renderer",
                "devices": { "xs": true, "sm": true, "md": true, "lg": true, "xl": true },
                "preview": "<img src=\"/logo.png/++thumb++200x50.png\" alt=\"\" />"
              }
            ]
          }
        ]
      },
      {
        "slots": [
          {
            "name": "Main",
            "widths": { "xs": 12, "sm": 12, "md": 8, "lg": 9, "xl": 9 },
            "portlets": [
              {
                "id": 2,
                "name": "pyams_portal.portlet.carousel",
                "label": "Carousel",
                "renderer": "Bootstrap carousel",
                "devices": { "xs": false, "sm": true, "md": true, "lg": true, "xl": true },
                "overridden": true,
                "inheritParent": false,
                "preview": "<p><strong>Title:</strong> Latest news</p><p>4 images</p>"
              },
              {
                "id": 3,
                "name": "pyams_portal.portlet.html",
                "label": "Rich text",
                "renderer": "Default rich text renderer",
                "devices": { "xs": true, "sm": true, "md": true, "lg": true, "xl": true },
                "preview": "<p>Welcome to our website!</p>"
              },
              {
                "id": 4,
                "name": "pyams_portal.portlet.html",
                "label": "Rich text",
                "visible": false,
                "renderer": "Default rich text renderer",
                "devices": { "xs": true, "sm": true, "md": true, "lg": true, "xl": true },
                "preview": "<p>Seasonal announcement (currently hidden)</p>"
              }
            ]
          },
          {
            "name": "Sidebar",
            "widths": { "xs": 12, "sm": 12, "md": 4, "lg": 3, "xl": 3 },
            "cssClass": "bg-light",
            "portlets": [
              {
                "id": 5,
                "name": "pyams_portal.portlet.cards",
                "label": "Cards",
                "hidden": true,
                "canDelete": false
              }
            ]
          }
        ]
      },
      {
        "slots": [
          {
            "name": "Footer left",
            "widths": { "xs": 12, "md": 5 },
            "offsets": { "md": 1 },
            "portlets": []
          },
          {
            "name": "Footer right",
            "visible": false,
            "widths": { "xs": 12, "md": 6 },
            "portlets": []
          }
        ]
      }
    ]
  }
}
```

### Read-only page

The layout of a template shared with a context: rows and slots are frozen, but portlets settings
can still be overridden through their properties form.

```json
{
  "component": "pyams_portal.page",
  "props": {
    "location": "https://www.example.com/admin/section/++page++",
    "canChange": false,
    "canDeletePortlets": false,
    "showDeviceSelector": false,
    "rows": [
      { "slots": [ { "name": "Main", "portlets": [ { "id": 2, "label": "Carousel", "preview": "…" } ] } ] }
    ]
  }
}
```

### Legacy previews

A portlet may be given the preview rendered by the legacy `portlet-preview.pt` template as is; its
properties are then extracted from the markup:

```json
{
  "id": 3,
  "name": "pyams_portal.portlet.html",
  "preview": "<div class=\"header px-1 d-flex align-items-center\"><span class=\"label flex-grow-1\">Rich text</span><i class=\"action fa fa-fw fa-edit\"></i><i class=\"action fa fa-fw fa-trash\"></i></div><div class=\"preview p-1\"><div class=\"text-info text-truncate border-bottom mb-1\"><small>Renderer:</small> Default <span class=\"float-right\"><i class=\"fa fa-fw fa-mobile-alt\"></i><i class=\"fa fa-fw fa-tablet-alt text-warning\"></i><i class=\"fa fa-fw fa-desktop\"></i><i class=\"fa fa-fw fa-tv\"></i><i class=\"fa fa-fw fa-solar-panel\"></i></span></div><p>Welcome!</p></div>"
}
```

## Server API

All the requests target `{location}/{endpoint}`. JSON views receive a JSON body through
`ApiClient.post()` (no `X-Requested-With` header: the views must not use the `xhr=True`
predicate); order structures are sent as JSON **strings**.

| Endpoint | Request body | Expected response |
| --- | --- | --- |
| `add-template-row.json` | `{}` | `{ "row_id": 3 }` |
| `set-template-row-order.json` | `{ "rows": "[2,0,1]" }` — former indices, in the new order | `{ "status": "success" }` |
| `delete-template-row.json` | `{ "row_id": 2 }` | `{ "status": "success" }` |
| `set-template-slot-order.json` | `{ "order": "{\"0\":[\"Header\"],\"1\":[\"Sidebar\",\"Main\"]}" }` — every row | `{ "status": "success" }` |
| `switch-slot-visibility.json` | `{ "slot_name": "Main" }` | `{ "status": false }` — new visibility |
| `set-slot-width.json` | `{ "slot_name": "Main", "device": "md", "width": 6 }` | `{ "Main": { "md": 6, "css": "…", "visible": true } }` |
| `set-slot-offset.json` | `{ "slot_name": "Main", "device": "md", "offset": 2 }` | `{ "Main": { "md": 2, "css": "…", "visible": true } }` |
| `delete-template-slot.json` | `{ "slot_name": "Footer right" }` | `{ "status": "success" }` |
| `drop-template-portlet.json` | `{ "portlet_name": "pyams_portal.portlet.html", "slot_name": "Main" }` | `portal:portlet:add` event (below) |
| `set-template-portlet-order.json` | `{ "order": "{\"from\":3,\"to\":{\"slot\":\"Sidebar\",\"portlet_ids\":[3,5]}}" }` | `{ "status": "success" }` |
| `delete-template-portlet.json` | `{ "portlet_id": 4 }` | `{ "status": "success" }` |

A response with `"status": "error"` is handled as a failure. The `@myams.*` fields of every
response (messages, events…) are processed by `ApiClient`.

Forms are opened in modals, with these query parameters: `add-template-slot.html?form.widgets.row_id=0`
(when the row is known), `slot-properties.html?form.widgets.slot_name=…`,
`add-template-portlet.html?form.widgets.portlet_name=…` (when the type is known),
`portlet-properties.html?form.widgets.portlet_id=…&page_name=…` (`page_name` being sent when
`pageName` is set).

### Server events

The changes made by the forms (and by `drop-template-portlet.json`) are notified by the server
through the `@myams.events` field of their responses, emitted on the Event Bus by the MyAMS
`ApiClient`. Payloads use the data model of the page configuration (camelized keys); an optional
`id` targets a single page editor, and events targeting an unknown slot or portlet are ignored.

| Event (prop) | Payload | Effect |
| --- | --- | --- |
| `portal:slot:add` (`slotAddEvent`) | `id?`, `rowId`, `slot` (`PortalSlot`), `index?` | Appends the new slot to its row, then moves it to `index` or to the position the "new slot" button was dropped at, if any. |
| `portal:slot:reload` (`slotReloadEvent`) | `id?`, `slot` (`PortalSlot`) | Updates the provided slot properties only (`widths` and `offsets` merged per device, bounded to 12 columns together); `portlets`, when provided, replaces the slot portlets. |
| `portal:portlet:add` (`portletAddEvent`) | `id?`, `slotName`, `portlet` (`PortalPortlet`), `index?`, `edit?` | Inserts the portlet into its slot — at `index` or at its drop position, if any — then opens its properties form (unless `edit` is `false`). |
| `portal:portlet:reload` (`portletReloadEvent`) | `id?`, `portlet` (`PortalPortlet`) | Updates the provided portlet properties only; a new `preview` is parsed as on loading, the explicit properties having precedence. |

Slot properties form response — only the provided properties are updated; here the portlets list
of the slot is replaced too:

```json
{
  "status": "success",
  "@myams.events": [
    {
      "type": "portal:slot:reload",
      "payload": {
        "slot": {
          "name": "Main",
          "visible": true,
          "widths": { "xs": 12, "sm": 12, "md": 8, "lg": 9, "xl": 9 },
          "offsets": { "xs": 0, "sm": 0, "md": 0, "lg": 0, "xl": 0 },
          "cssClass": "main-content",
          "portlets": [
            { "id": 6, "name": "pyams_portal.portlet.html", "label": "Rich text", "preview": "<div class=\"preview\">…</div>" }
          ]
        }
      }
    }
  ]
}
```

Portlet add (form or drop) and portlet properties form responses:

```json
{
  "status": "success",
  "@myams.events": [
    {
      "type": "portal:portlet:add",
      "payload": {
        "slotName": "Main",
        "portlet": {
          "id": 6,
          "name": "pyams_portal.portlet.html",
          "label": "Rich text",
          "preview": "<div class=\"header\">…</div><div class=\"preview\">…</div>"
        }
      }
    }
  ]
}
```

```json
{
  "status": "success",
  "@myams.events": [
    {
      "type": "portal:portlet:reload",
      "payload": {
        "portlet": { "id": 6, "preview": "<div class=\"header\">…</div><div class=\"preview\">…</div>" }
      }
    }
  ]
}
```

Slot add form response:

```json
{
  "status": "success",
  "@myams.events": [
    { "type": "portal:slot:add", "payload": { "rowId": 1, "slot": { "name": "Sidebar" } } }
  ]
}
```

## Accessibility

- The toolbar is a `role="toolbar"`; every icon button has an `aria-label`, and its title is
  displayed in a MyAMS `Tooltip` (on hover and on keyboard focus) instead of a native `title`
  attribute; toolbar buttons show their hint on a second line. Tooltips are hidden during drag
  operations and slot resizing or shifting.
- Every drag handle is a focusable button: **↑ / ↓** move a row or a portlet; **← / →** move a slot
  inside its row and **↑ / ↓** move it to the previous / next row.
- The slot resize handle is a focusable `role="separator"` (`aria-valuemin` 1, `aria-valuemax`
  `12 − offset`, `aria-valuenow`): **← / ↓** and **→ / ↑** remove or add a column, **Home** /
  **End** set 1 column or the maximum width.
- The slot offset handle is a focusable `role="separator"` as well (`aria-valuemin` 0,
  `aria-valuemax` `12 − width`, `aria-valuenow`): **← / ↓** and **→ / ↑** remove or add an empty
  column, **Home** / **End** set no offset or the maximum offset.
- Device icons carry a `visually-hidden` label ("Visible on tablets" / "Hidden on tablets").
- Drop markers are `aria-hidden`.

## i18n

Labels are translated under the `portal.*` keys, registered by `registerTranslations()` when
`PortalPage.tsx` is evaluated (8 locales: `en`, `fr`, `es`, `de`, `zh`, `hi`, `ar`, `pt`).

| Keys | Usage |
| --- | --- |
| `portal.empty`, `portal.emptyHint` | Empty layout message (`emptyHint` when `canChange`). |
| `portal.loading` | Generic loading label of the extension (not used by the editor itself). |
| `portal.toolbar.*` | Toolbar label, buttons and hints (`addPortlet`: `{{label}}`), device selector label. |
| `portal.devices.{xs…xl}` / `portal.devices.{xs…xl}Long` | Short devices names (icons labels) / long names (selector). |
| `portal.row.*` | Row label and move handle (`{{index}}`), deletion and its confirmation, empty row hint. |
| `portal.slot.*` | Slot move handle and resize and offset handles (`{{name}}`), width, offset, visibility, collapse, edit and delete actions, confirmations, empty slot hint. |
| `portal.portlet.*` | Portlet move handle (`{{label}}`), flags, actions, renderer line, devices visibility (`{{device}}`). |
| `portal.confirm.*` | Confirmation dialog title and buttons. |
| `portal.errors.*` | Alerts title and generic request error. |
