/**
 * Types of the `pyams_portal.page` component (PortalPage).
 *
 * They mirror the PyAMS portal template data structure, which is left untouched:
 *
 *  - a template is made of **rows**, identified on the server by their index
 *    (0 based) — the client gives each of them an additional stable key;
 *  - a row contains **slots**, identified by their unique name, whose width is
 *    a number of Bootstrap grid columns (1 to 12) for each device;
 *  - a slot contains **portlets** (components), identified by their unique
 *    `portlet_id`, several portlets of the same type (`name`) being allowed.
 *
 * The server provides the initial configuration through
 * `{ "component": "pyams_portal.page", "props": { … } }`.
 */

/** The five Bootstrap devices handled by PyAMS (from XS to XL). */
export type BootstrapDevice = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** Width of a slot, in grid columns (1 to 12), for each device. */
export type SlotWidths = Partial<Record<BootstrapDevice, number>>;

/** Offset of a slot, in grid columns (0 to 11), for each device. */
export type SlotOffsets = Partial<Record<BootstrapDevice, number>>;

/** Visibility of a portlet on each device. */
export type DevicesVisibility = Partial<Record<BootstrapDevice, boolean>>;

/** Thumbnail selection and width (in grid columns, 0 to 12) of a device. */
export interface ThumbnailSelection {
    selection?: string | null;
    cols?: number | null;
}

/** Thumbnail selection of each device (`form.bootstrap-thumbnails` field value). */
export type DevicesThumbnails = Partial<Record<BootstrapDevice, ThumbnailSelection>>;

/** Option of the `form.bootstrap-thumbnails` field selection. */
export interface ThumbnailSelectionOption {
    value: string;
    label: string;
}

/** Parts edited by the `form.bootstrap-thumbnails` field. */
export type ThumbnailsFieldMode = 'selection' | 'cols' | 'both';


/** Portlet (component) placed in a slot. */
export interface PortalPortlet {
    /** Unique portlet ID (`portlet_id`). */
    id: number | string;
    /** Portlet type identifier (`portlet_name`). */
    name?: string;
    /** Portlet type label, displayed as the portlet title. */
    label?: string;
    /** `false` when the portlet settings are marked as not visible. */
    visible?: boolean;
    /** Label of the selected renderer (rendering mode). */
    renderer?: string;
    /** `true` when the selected renderer is the "hidden" renderer. */
    hidden?: boolean;
    /** Devices on which the portlet is displayed. */
    devices?: DevicesVisibility;
    /** `true` when the portlet settings are not those of the original template. */
    overridden?: boolean;
    /**
     * Portlet configuration inheritance (`inherit_parent`): when `false`, the portlet
     * redefines the properties of its presentation template instead of inheriting
     * them, and a red exclamation mark is displayed in front of its properties action;
     * `null` or missing when the portlet can't inherit its configuration (template portlet).
     */
    inheritParent?: boolean | null;
    /** Portlet deletion permission; defaults to the page `canDeletePortlets` property. */
    canDelete?: boolean;
    /**
     * HTML markup describing the portlet properties, rendered by the server.
     *
     * A complete legacy preview (as rendered by the `portlet-preview.pt` template,
     * including its header and its renderer line) is also accepted: the title,
     * renderer, devices and flags are then extracted from it.
     */
    preview?: string;
}


/** Slot (block) placed in a row. */
export interface PortalSlot {
    /** Unique slot name. */
    name: string;
    /** `false` when the slot is hidden. */
    visible?: boolean;
    /** Slot width, in grid columns, for each device (12 by default). */
    widths?: SlotWidths;
    /**
     * Slot offset (empty columns on its left), for each device (0 by default);
     * the sum of the width and of the offset of a slot can't exceed 12.
     */
    offsets?: SlotOffsets;
    /** Custom CSS class of the slot (informative only). */
    cssClass?: string;
    /** Portlets of the slot. */
    portlets?: PortalPortlet[];
}


/** Row of the template; its server ID is its index in the rows list. */
export interface PortalRow {
    slots?: PortalSlot[];
}


/** Portlet type available in the toolbar. */
export interface PortalToolbarPortlet {
    /** Unique portlet type identifier (`portlet_name`). */
    name: string;
    /** Portlet type label. */
    label: string;
    /** Toolbar image URL. */
    image?: string;
    /** Toolbar icon (react-icons `prefix/Name` format). */
    icon?: string;
}


/**
 * Names of the server endpoints, relative to the page `location`.
 * Their default values are those of the PyAMS portal views.
 */
export interface PortalPageEndpoints {
    addRow: string;
    setRowOrder: string;
    deleteRow: string;
    addSlot: string;
    slotProperties: string;
    setSlotOrder: string;
    switchSlotVisibility: string;
    setSlotWidth: string;
    setSlotOffset: string;
    deleteSlot: string;
    addPortlet: string;
    dropPortlet: string;
    portletProperties: string;
    setPortletOrder: string;
    deletePortlet: string;
}


/** Props of the `pyams_portal.page` component. */
export interface PortalPageProps {
    /** Identifier of the component, used to target reload events. */
    id?: string;
    /** Optional title, displayed above the toolbar. */
    title?: string;
    /**
     * URL of the portal template (or portal page) hosting the API endpoints;
     * a relative URL is resolved against the current document URL, the
     * endpoints URLs always being absolute.
     */
    location: string;
    /**
     * Portal page name (`''`, `'header'` or `'footer'`), sent as `page_name`
     * parameter to the portlet properties form.
     */
    pageName?: string;
    /** `true` when the user is allowed to change the layout. */
    canChange?: boolean;
    /** Default portlets deletion permission (`true` by default). */
    canDeletePortlets?: boolean;
    /** Initially selected device (`md` by default). */
    device?: BootstrapDevice;
    /** Displays the device selector (`true` by default). */
    showDeviceSelector?: boolean;
    /** Template rows. */
    rows?: PortalRow[];
    /** Portlet types displayed in the toolbar. */
    toolbarPortlets?: PortalToolbarPortlet[];
    /** Endpoints names overrides. */
    endpoints?: Partial<PortalPageEndpoints>;
    /** Event Bus event reloading the page (`portal:page:reload` by default). */
    reloadEvent?: string;
    /** Event Bus event adding a slot (`portal:slot:add` by default). */
    slotAddEvent?: string;
    /** Event Bus event reloading a slot (`portal:slot:reload` by default). */
    slotReloadEvent?: string;
    /** Event Bus event adding a portlet (`portal:portlet:add` by default). */
    portletAddEvent?: string;
    /** Event Bus event reloading a portlet (`portal:portlet:reload` by default). */
    portletReloadEvent?: string;
    /** Additional CSS class. */
    className?: string;
}


/** Payload of the page reload event. */
export interface PortalPageReloadPayload {
    /** Targeted page `id`; every page is reloaded when missing. */
    id?: string;
    /** New template rows. */
    rows?: PortalRow[];
    /** New toolbar portlets. */
    toolbarPortlets?: PortalToolbarPortlet[];
}


/**
 * Payload of the slot add event (`portal:slot:add` by default), emitted by the
 * server (through `@myams.events`) once a slot is created.
 *
 * The slot is appended to its row, then moved to the position the "new slot"
 * toolbar button was dropped at, if any, or to `index`.
 */
export interface PortalSlotAddPayload {
    /** Targeted page `id`; every page is concerned when missing. */
    id?: string;
    /** Index of the row of the new slot. */
    rowId: number;
    /** New slot; only its `name` is required. */
    slot: PortalSlot;
    /** Insertion index of the slot in its row (at its end by default). */
    index?: number;
}


/**
 * Payload of the slot reload event (`portal:slot:reload` by default), emitted
 * by the server once the properties of a slot are updated.
 *
 * Only the provided properties of the slot are updated; `widths` and `offsets`
 * are merged per device. When `portlets` is provided, it replaces the portlets
 * of the slot. An event targeting an unknown slot is ignored.
 */
export interface PortalSlotReloadPayload {
    /** Targeted page `id`; every page is concerned when missing. */
    id?: string;
    /** Updated slot properties, identified by its `name`. */
    slot: PortalSlot;
}


/**
 * Payload of the portlet add event (`portal:portlet:add` by default), emitted by
 * the server once a portlet is created.
 *
 * The portlet is inserted into its slot — at the position the toolbar portlet
 * was dropped at, if any, or at `index` — and its properties form is opened.
 */
export interface PortalPortletAddPayload {
    /** Targeted page `id`; every page is concerned when missing. */
    id?: string;
    /** Name of the slot of the new portlet. */
    slotName: string;
    /** New portlet. */
    portlet: PortalPortlet;
    /** Insertion index of the portlet in its slot (at its end by default). */
    index?: number;
    /** Opens the portlet properties form (`true` by default). */
    edit?: boolean;
}


/**
 * Payload of the portlet reload event (`portal:portlet:reload` by default),
 * emitted by the server once the properties of a portlet are updated.
 *
 * Only the provided properties of the portlet are updated; a new `preview` is
 * parsed like on loading, its explicit properties still having precedence. An
 * event targeting an unknown portlet is ignored.
 */
export interface PortalPortletReloadPayload {
    /** Targeted page `id`; every page is concerned when missing. */
    id?: string;
    /** Updated portlet properties, identified by its `id`. */
    portlet: PortalPortlet;
}
