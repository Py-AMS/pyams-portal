/**
 * PortalPage — PyAMS portal template layout editor (MyAMS v3 extension).
 *
 * Registered in the MyAMS `ComponentRegistry` under the `pyams_portal.page`
 * key; the server provides its whole configuration (see `types/portal.ts`).
 *
 * A page is made of:
 *
 *  - **rows**, which always span the whole page width; they can be reordered
 *    by drag & drop, and deleted when they contain no portlet;
 *  - **slots** (blocks), placed in rows; their width is a number of grid
 *    columns (`col-*` classes) for the selected device, which can be changed
 *    by dragging their right edge; they can be moved inside a row or to another
 *    row, shown or hidden, collapsed, edited or deleted;
 *  - **portlets** (components), placed in slots and spanning their whole width;
 *    they can be moved inside a slot or to another slot, collapsed, edited or
 *    deleted.
 *
 * The toolbar buttons add new rows, slots and portlets, either by a click or
 * by dragging them to the position of the new element.
 *
 * Every change is sent to the existing PyAMS portal API (see `./api`); the
 * layout is updated optimistically, and restored when the server rejects the
 * change. Rows, slots and portlets can also be moved with the keyboard arrows
 * on their drag handle, and slots resized with the arrows on their right edge.
 */

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EventBus } from '@myams/core/all';

import type {
    BootstrapDevice,
    PortalPageEndpoints,
    PortalPageProps,
    PortalPageReloadPayload,
    PortalPortletAddPayload,
    PortalPortletReloadPayload,
    PortalSlotAddPayload,
    PortalSlotReloadPayload,
    PortalToolbarPortlet,
} from '../../types/portal';
import { registerTranslations } from '../../i18n';
import {
    DEFAULT_ENDPOINTS,
    confirmAction,
    endpointUrl,
    errorMessage,
    openModal,
    postJson,
    showAlert,
    showToast,
} from './api';
import { PortalPageContext, type DropContainer, type PortalPageContextValue } from './context';
import { type DragSource, type DropTarget, accepts, gridInsertionIndex, sameTarget, startDrag, verticalInsertionIndex } from './dnd';
import {
    type Layout,
    appendSlot,
    constrainSlotOffset,
    constrainSlotWidth,
    createSlot,
    findPortlet,
    findSlot,
    getSlot,
    insertPortlet,
    insertRow,
    movePortlet,
    moveRow,
    moveSlot,
    normalizeLayout,
    portletOrderPayload,
    reloadSlot,
    removePortlet,
    removeRow,
    removeSlot,
    rowHasPortlets,
    rowOrderPayload,
    slotOrderPayload,
    updatePortlet,
    updateSlot,
} from './layout';
import { DropMarker, classNames } from './parts';
import { DEVICES, mergePortlet, normalizePortlet } from './preview';
import { PortalRow } from './PortalRow';
import { PortalToolbar } from './PortalToolbar';
import styles from '../../styles/PyAMS_portal.scss?inline';


// Register the translations as soon as *this* module loads: the host resolves
// the component through the Module Federation container, which evaluates this
// file and its imports — never `package/index.ts`.
void registerTranslations();


/** Default name of the Event Bus event reloading the page. */
export const DEFAULT_RELOAD_EVENT = 'portal:page:reload';
/** Default name of the Event Bus event adding a slot. */
export const DEFAULT_SLOT_ADD_EVENT = 'portal:slot:add';
/** Default name of the Event Bus event reloading a slot. */
export const DEFAULT_SLOT_RELOAD_EVENT = 'portal:slot:reload';
/** Default name of the Event Bus event adding a portlet. */
export const DEFAULT_PORTLET_ADD_EVENT = 'portal:portlet:add';
/** Default name of the Event Bus event reloading a portlet. */
export const DEFAULT_PORTLET_RELOAD_EVENT = 'portal:portlet:reload';

// Under Module Federation the CSS imported by a remote is not injected into the
// host page: the stylesheet is therefore imported as a string and injected once.
const STYLE_ID = 'pyams-portal-styles';

export function injectStylesheet(): void {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) {
        return;
    }
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = styles;
    document.head.appendChild(style);
}

function toggleInSet<T>(set: ReadonlySet<T>, value: T): Set<T> {
    const result = new Set(set);
    if (result.has(value)) {
        result.delete(value);
    } else {
        result.add(value);
    }
    return result;
}

function isDevice(value: unknown): value is BootstrapDevice {
    return typeof value === 'string' && (DEVICES as readonly string[]).includes(value);
}


export const PortalPage: React.FC<PortalPageProps> = (props) => {
    const { t } = useTranslation();
    const {
        id,
        title,
        location,
        pageName,
        canChange = false,
        canDeletePortlets = true,
        showDeviceSelector = true,
        rows,
        toolbarPortlets,
        endpoints: endpointsOverrides,
        reloadEvent = DEFAULT_RELOAD_EVENT,
        slotAddEvent = DEFAULT_SLOT_ADD_EVENT,
        slotReloadEvent = DEFAULT_SLOT_RELOAD_EVENT,
        portletAddEvent = DEFAULT_PORTLET_ADD_EVENT,
        portletReloadEvent = DEFAULT_PORTLET_RELOAD_EVENT,
        className,
    } = props;

    const endpoints = useMemo<PortalPageEndpoints>(
        () => ({ ...DEFAULT_ENDPOINTS, ...endpointsOverrides }),
        [endpointsOverrides],
    );
    const selectorId = useId();

    // ── State ────────────────────────────────────────────────────────────────

    const [layout, setLayout] = useState<Layout>(() => normalizeLayout(rows));
    // Mirror of the layout, so the asynchronous operations always read the
    // current layout instead of the one captured when they were started.
    const layoutRef = useRef<Layout>(layout);
    const [portletTypes, setPortletTypes] = useState<PortalToolbarPortlet[]>(toolbarPortlets ?? []);
    const [device, setDevice] = useState<BootstrapDevice>(isDevice(props.device) ? props.device : 'md');
    const [dragSource, setDragSource] = useState<DragSource | null>(null);
    const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
    const dragRef = useRef<DragSource | null>(null);
    const dropRef = useRef<DropTarget | null>(null);
    const [collapsedSlots, setCollapsedSlots] = useState<ReadonlySet<string>>(() => new Set());
    const [collapsedPortlets, setCollapsedPortlets] = useState<ReadonlySet<string>>(() => new Set());
    const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
    // Position a new slot must be moved to once created through the add form.
    const pendingSlot = useRef<{ row: number; index: number } | null>(null);
    // Position a new portlet must be inserted at, while a toolbar portlet dropped
    // into a slot is being created.
    const pendingPortlet = useRef<{ slot: string; index: number } | null>(null);

    const commit = (next: Layout) => {
        layoutRef.current = next;
        setLayout(next);
    };

    useEffect(() => {
        injectStylesheet();
    }, []);

    // A new server configuration replaces the current layout.
    const initialRows = useRef(rows);
    useEffect(() => {
        if (rows !== initialRows.current) {
            initialRows.current = rows;
            commit(normalizeLayout(rows));
        }
    }, [rows]);

    useEffect(() => {
        setPortletTypes(toolbarPortlets ?? []);
    }, [toolbarPortlets]);

    // ── Helpers ──────────────────────────────────────────────────────────────

    const url = (endpoint: keyof PortalPageEndpoints, params?: Record<string, string | number>) =>
        endpointUrl(location, endpoints[endpoint], params);

    const reportError = (reason: unknown) => {
        showToast(errorMessage(reason) ?? t('portal.errors.request'), 'danger');
    };

    const setPendingKey = (key: string, active: boolean) => {
        setPending((previous) => {
            if (previous.has(key) === active) {
                return previous;
            }
            const next = new Set(previous);
            if (active) {
                next.add(key);
            } else {
                next.delete(key);
            }
            return next;
        });
    };

    const withPending = async (key: string, operation: () => Promise<void>) => {
        setPendingKey(key, true);
        try {
            await operation();
        } catch (reason) {
            reportError(reason);
        } finally {
            setPendingKey(key, false);
        }
    };

    /**
     * Applies a new layout optimistically, then sends it to the server. A
     * failure restores the previous layout, unless something else changed it
     * meanwhile.
     */
    const applyChange = async (previous: Layout, next: Layout, request: () => Promise<unknown>) => {
        commit(next);
        try {
            await request();
        } catch (reason) {
            if (layoutRef.current === next) {
                commit(previous);
            }
            reportError(reason);
        }
    };

    const confirmDelete = (message: string) => confirmAction({
        title: t('portal.confirm.title'),
        message,
        okLabel: t('portal.confirm.delete'),
        cancelLabel: t('portal.confirm.cancel'),
    });

    // ── Rows ─────────────────────────────────────────────────────────────────

    const applyRowOrder = (previous: Layout, next: Layout) => applyChange(previous, next, () =>
        postJson(url('setRowOrder'), { rows: JSON.stringify(rowOrderPayload(previous, next)) }));

    /** Adds a new row, at the end of the page or at the given insertion index. */
    const addRow = async (insertion?: number) => {
        try {
            await postJson(url('addRow'));
        } catch (reason) {
            reportError(reason);
            return;
        }
        const next = insertRow(layoutRef.current);
        commit(next);
        if (insertion !== undefined && insertion < next.length - 1) {
            const moved = moveRow(next, next.length - 1, insertion);
            if (moved) {
                await applyRowOrder(next, moved);
            }
        }
    };

    const moveRowBy = (index: number, offset: number) => {
        const current = layoutRef.current;
        const moved = moveRow(current, index, offset < 0 ? index + offset : index + offset + 1);
        if (moved) {
            void applyRowOrder(current, moved);
        }
    };

    const deleteRow = async (index: number) => {
        const row = layoutRef.current[index];
        if (!row) {
            return;
        }
        if (rowHasPortlets(row)) {
            await showAlert(t('portal.row.cantDelete'), t('portal.errors.title'));
            return;
        }
        if (!(await confirmDelete(t('portal.row.deleteConfirm', { index: index + 1 })))) {
            return;
        }
        await withPending(`row:${row.key}`, async () => {
            const position = layoutRef.current.findIndex((item) => item.key === row.key);
            if (position < 0) {
                return;
            }
            await postJson(url('deleteRow'), { row_id: position });
            commit(removeRow(layoutRef.current, position));
        });
    };

    // ── Slots ────────────────────────────────────────────────────────────────

    const applySlotOrder = (previous: Layout, next: Layout) => applyChange(previous, next, () =>
        postJson(url('setSlotOrder'), { order: JSON.stringify(slotOrderPayload(next)) }));

    /** Opens the slot add form, for the given row and insertion index if any. */
    const addSlot = (row?: number, insertion?: number) => {
        pendingSlot.current = row !== undefined ? { row, index: insertion ?? Number.MAX_SAFE_INTEGER } : null;
        void openModal(url('addSlot', row !== undefined ? { 'form.widgets.row_id': row } : undefined));
    };

    /** Handles the creation of a new slot (slot add event). */
    const onSlotAdded = async (payload: PortalSlotAddPayload) => {
        const rowIndex = Number(payload.rowId);
        const name = payload.slot?.name;
        if (!Number.isInteger(rowIndex) || typeof name !== 'string' || !name) {
            return;
        }
        const current = layoutRef.current;
        const next = appendSlot(current, rowIndex, createSlot(name, {
            visible: payload.slot.visible !== false,
            widths: payload.slot.widths,
            offsets: payload.slot.offsets,
            cssClass: payload.slot.cssClass || undefined,
            portlets: (payload.slot.portlets ?? []).map(normalizePortlet),
        }));
        const pending = pendingSlot.current;
        pendingSlot.current = null;
        if (next === current) {
            return;
        }
        commit(next);
        const index = typeof payload.index === 'number'
            ? payload.index
            : pending && pending.row === rowIndex ? pending.index : undefined;
        if (index !== undefined && index < next[rowIndex].slots.length - 1) {
            const moved = moveSlot(next, name, rowIndex, index);
            if (moved) {
                await applySlotOrder(next, moved);
            }
        }
    };

    const moveSlotBy = (name: string, offset: number, changeRow = false) => {
        const current = layoutRef.current;
        const location = findSlot(current, name);
        if (!location) {
            return;
        }
        const { rowIndex, slotIndex } = location;
        let moved: Layout | null;
        if (changeRow) {
            const target = rowIndex + offset;
            if (!current[target]) {
                return;
            }
            moved = moveSlot(current, name, target, offset < 0 ? current[target].slots.length : 0);
        } else {
            moved = moveSlot(current, name, rowIndex, offset < 0 ? slotIndex + offset : slotIndex + offset + 1);
        }
        if (moved) {
            void applySlotOrder(current, moved);
        }
    };

    /**
     * Changes the width or the offset of a slot for the selected device; the
     * value is bounded so that the width and the offset of the slot never
     * exceed the grid columns count together.
     */
    const setSlotDimension = async (name: string, dimension: 'width' | 'offset', value: number) => {
        const previous = layoutRef.current;
        const slot = getSlot(previous, name);
        if (!slot) {
            return;
        }
        const selected = device;
        const property = dimension === 'width' ? 'widths' : 'offsets';
        const bounded = dimension === 'width'
            ? constrainSlotWidth(slot, selected, value)
            : constrainSlotOffset(slot, selected, value);
        if (bounded === slot[property][selected]) {
            return;
        }
        const apply = (layout: Layout, amount: number) => updateSlot(layout, name, (item) => ({
            ...item,
            [property]: { ...item[property], [selected]: amount },
        }));
        const next = apply(previous, bounded);
        await applyChange(previous, next, async () => {
            const result = await postJson<Record<string, Record<string, unknown>>>(
                url(dimension === 'width' ? 'setSlotWidth' : 'setSlotOffset'),
                { slot_name: name, device: selected, [dimension]: bounded },
            );
            const confirmed = result?.[name]?.[selected];
            if (typeof confirmed === 'number' && confirmed !== bounded && layoutRef.current === next) {
                commit(apply(next, confirmed));
            }
        });
    };

    const switchSlotVisibility = (name: string) => withPending(`slot-visibility:${name}`, async () => {
        const result = await postJson<{ status?: unknown }>(url('switchSlotVisibility'), { slot_name: name });
        commit(updateSlot(layoutRef.current, name, (slot) => ({ ...slot, visible: Boolean(result.status) })));
    });

    const editSlot = (name: string) => {
        void openModal(url('slotProperties', { 'form.widgets.slot_name': name }));
    };

    /** Handles the update of a slot properties, and possibly of its portlets (slot reload event). */
    const onSlotReloaded = (payload: PortalSlotReloadPayload) => {
        if (typeof payload.slot?.name !== 'string') {
            return;
        }
        const current = layoutRef.current;
        const next = reloadSlot(current, payload.slot);
        if (next !== current) {
            commit(next);
        }
    };

    const deleteSlot = async (name: string) => {
        const slot = getSlot(layoutRef.current, name);
        if (!slot) {
            return;
        }
        if (slot.portlets.length > 0) {
            await showAlert(t('portal.slot.cantDelete'), t('portal.errors.title'));
            return;
        }
        if (!(await confirmDelete(t('portal.slot.deleteConfirm', { name })))) {
            return;
        }
        await withPending(`slot:${name}`, async () => {
            await postJson(url('deleteSlot'), { slot_name: name });
            commit(removeSlot(layoutRef.current, name));
        });
    };

    // ── Portlets ─────────────────────────────────────────────────────────────

    const applyPortletOrder = (previous: Layout, next: Layout, portletId: number | string) =>
        applyChange(previous, next, () =>
            postJson(url('setPortletOrder'), { order: JSON.stringify(portletOrderPayload(next, portletId)) }));

    const editPortlet = (portletId: number | string) => {
        void openModal(url('portletProperties', {
            'form.widgets.portlet_id': portletId,
            ...(pageName !== undefined ? { page_name: pageName } : {}),
        }));
    };

    /**
     * Handles the creation of a new portlet (portlet add event): the portlet is
     * inserted at the index it was dropped at, if any, and its properties form
     * is opened.
     */
    const onPortletAdded = async (payload: PortalPortletAddPayload) => {
        const slotName = payload.slotName;
        const portletId = payload.portlet?.id;
        if ((typeof portletId !== 'number' && typeof portletId !== 'string') || typeof slotName !== 'string') {
            return;
        }
        const pending = pendingPortlet.current;
        pendingPortlet.current = null;
        const current = layoutRef.current;
        if (!getSlot(current, slotName) || findPortlet(current, portletId)) {
            return;
        }
        const next = insertPortlet(current, slotName, normalizePortlet(payload.portlet));
        commit(next);
        const count = getSlot(next, slotName)?.portlets.length ?? 0;
        const index = typeof payload.index === 'number'
            ? payload.index
            : pending && pending.slot === slotName ? pending.index : undefined;
        if (index !== undefined && index < count - 1) {
            const moved = movePortlet(next, portletId, slotName, index);
            if (moved) {
                await applyPortletOrder(next, moved, portletId);
            }
        }
        if (payload.edit !== false) {
            editPortlet(portletId);
        }
    };

    /** Opens the portlet add form, the portlet type being preselected if given. */
    const addPortlet = (name?: string) => {
        void openModal(url('addPortlet', name ? { 'form.widgets.portlet_name': name } : undefined));
    };

    /**
     * Creates a portlet from a toolbar button dropped into a slot: the server
     * response emits the portlet add event, which inserts the new portlet at the
     * drop position.
     */
    const dropPortlet = async (name: string, slotName: string, insertion: number) => {
        pendingPortlet.current = { slot: slotName, index: insertion };
        try {
            await postJson(url('dropPortlet'), { portlet_name: name, slot_name: slotName });
        } catch (reason) {
            reportError(reason);
        } finally {
            pendingPortlet.current = null;
        }
    };

    /** Handles the update of a portlet properties, and possibly of its preview (portlet reload event). */
    const onPortletReloaded = (payload: PortalPortletReloadPayload) => {
        const portletId = payload.portlet?.id;
        if (typeof portletId !== 'number' && typeof portletId !== 'string') {
            return;
        }
        const current = layoutRef.current;
        const next = updatePortlet(current, portletId, (portlet) => mergePortlet(portlet, payload.portlet));
        if (next !== current) {
            commit(next);
        }
    };

    const movePortletBy = (portletId: number | string, offset: number) => {
        const current = layoutRef.current;
        const location = findPortlet(current, portletId);
        if (!location) {
            return;
        }
        const slotName = current[location.rowIndex].slots[location.slotIndex].name;
        const index = location.portletIndex;
        const moved = movePortlet(current, portletId, slotName, offset < 0 ? index + offset : index + offset + 1);
        if (moved) {
            void applyPortletOrder(current, moved, portletId);
        }
    };

    const deletePortlet = async (portletId: number | string) => {
        if (!(await confirmDelete(t('portal.portlet.deleteConfirm')))) {
            return;
        }
        await withPending(`portlet:${portletId}`, async () => {
            await postJson(url('deletePortlet'), { portlet_id: portletId });
            commit(removePortlet(layoutRef.current, portletId));
        });
    };

    // ── Server events ────────────────────────────────────────────────────────

    // Handlers of the server events, emitted through the `@myams.events` of the
    // API and forms responses; kept in a ref so the Event Bus subscriptions
    // always call the current ones.
    const eventHandlers = useRef<Record<string, (payload: never) => unknown>>({});
    eventHandlers.current = {
        [slotAddEvent]: onSlotAdded,
        [slotReloadEvent]: onSlotReloaded,
        [portletAddEvent]: onPortletAdded,
        [portletReloadEvent]: onPortletReloaded,
    };

    useEffect(() => {
        const events = [...new Set([slotAddEvent, slotReloadEvent, portletAddEvent, portletReloadEvent])]
            .filter((event) => event);
        const unsubscribers = events.map((event) => EventBus.on<{ id?: string } | undefined>(event, (payload) => {
            if (payload == null || typeof payload !== 'object' || (payload.id && payload.id !== id)) {
                return;
            }
            void eventHandlers.current[event]?.(payload as never);
        }));
        return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
    }, [id, slotAddEvent, slotReloadEvent, portletAddEvent, portletReloadEvent]);

    useEffect(() => {
        if (!reloadEvent) {
            return undefined;
        }
        return EventBus.on<PortalPageReloadPayload | undefined>(reloadEvent, (payload) => {
            if (payload?.id && payload.id !== id) {
                return;
            }
            if (payload?.rows) {
                commit(normalizeLayout(payload.rows));
            }
            if (payload?.toolbarPortlets) {
                setPortletTypes(payload.toolbarPortlets);
            }
        });
    }, [id, reloadEvent]);

    // ── Drag & drop ──────────────────────────────────────────────────────────

    const handleDragStart = (event: React.DragEvent<HTMLElement>, source: DragSource, image?: Element | null) => {
        if (!canChange) {
            event.preventDefault();
            return;
        }
        startDrag(event, source, image);
        dragRef.current = source;
        dropRef.current = null;
        // Changing the DOM synchronously in `dragstart` may cancel the drag in
        // some browsers: the drag state is therefore rendered on the next tick.
        window.setTimeout(() => {
            if (dragRef.current === source) {
                setDragSource(source);
            }
        }, 0);
    };

    const handleDragEnd = () => {
        dragRef.current = null;
        dropRef.current = null;
        setDragSource(null);
        setDropTarget(null);
    };

    const handleDragOver = (event: React.DragEvent<HTMLElement>, container: DropContainer) => {
        const source = dragRef.current;
        if (!source || !accepts(container.kind, source)) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = source.kind.startsWith('new-') ? 'copy' : 'move';
        }
        const index = container.kind === 'slots'
            ? gridInsertionIndex(event.currentTarget, event.clientX, event.clientY)
            : verticalInsertionIndex(event.currentTarget, event.clientY);
        const target = { ...container, index } as DropTarget;
        if (!sameTarget(dropRef.current, target)) {
            dropRef.current = target;
            setDropTarget(target);
        }
    };

    /** A drag over an area which accepts nothing hides the drop marker. */
    const handleRootDragOver = () => {
        if (dropRef.current) {
            dropRef.current = null;
            setDropTarget(null);
        }
    };

    const performDrop = (source: DragSource, target: DropTarget) => {
        const current = layoutRef.current;
        if (target.kind === 'rows') {
            if (source.kind === 'new-row') {
                void addRow(target.index);
            } else if (source.kind === 'row') {
                const from = current.findIndex((row) => row.key === source.id);
                const moved = from >= 0 ? moveRow(current, from, target.index) : null;
                if (moved) {
                    void applyRowOrder(current, moved);
                }
            }
        } else if (target.kind === 'slots') {
            if (source.kind === 'new-slot') {
                addSlot(target.row, target.index);
            } else if (source.kind === 'slot' && source.id) {
                const moved = moveSlot(current, source.id, target.row, target.index);
                if (moved) {
                    void applySlotOrder(current, moved);
                }
            }
        } else if (source.kind === 'new-portlet' && source.id) {
            void dropPortlet(source.id, target.slot, target.index);
        } else if (source.kind === 'portlet' && source.id) {
            const moved = movePortlet(current, source.id, target.slot, target.index);
            if (moved) {
                const location = findPortlet(current, source.id);
                const portletId = location
                    ? current[location.rowIndex].slots[location.slotIndex].portlets[location.portletIndex].id
                    : source.id;
                void applyPortletOrder(current, moved, portletId);
            }
        }
    };

    const handleDrop = (event: React.DragEvent<HTMLElement>, container: DropContainer) => {
        const source = dragRef.current;
        if (!source || !accepts(container.kind, source)) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const target = dropRef.current;
        handleDragEnd();
        if (target && target.kind === container.kind) {
            performDrop(source, target);
        }
    };

    /** Tells whether dropping at a target would leave the dragged element in place. */
    const isNoOpDrop = (target: DropTarget): boolean => {
        const source = dragSource;
        if (!source?.id) {
            return false;
        }
        const next = (index: number) => target.index === index || target.index === index + 1;
        if (target.kind === 'rows' && source.kind === 'row') {
            const from = layout.findIndex((row) => row.key === source.id);
            return from >= 0 && next(from);
        }
        if (target.kind === 'slots' && source.kind === 'slot') {
            const location = findSlot(layout, source.id);
            return !!location && location.rowIndex === target.row && next(location.slotIndex);
        }
        if (target.kind === 'portlets' && source.kind === 'portlet') {
            const location = findPortlet(layout, source.id);
            return !!location
                && layout[location.rowIndex].slots[location.slotIndex].name === target.slot
                && next(location.portletIndex);
        }
        return false;
    };

    // ── Rendering ────────────────────────────────────────────────────────────

    const contextValue: PortalPageContextValue = {
        canChange,
        canDeletePortlets,
        device,
        dragSource,
        dropTarget,
        collapsedSlots,
        collapsedPortlets,
        pending,
        startDrag: handleDragStart,
        endDrag: handleDragEnd,
        dragOver: handleDragOver,
        drop: handleDrop,
        isNoOpDrop,
        deleteRow: (index) => void deleteRow(index),
        moveRowBy,
        toggleSlot: (name) => setCollapsedSlots((previous) => toggleInSet(previous, name)),
        switchSlotVisibility: (name) => void switchSlotVisibility(name),
        editSlot,
        deleteSlot: (name) => void deleteSlot(name),
        moveSlotBy,
        setSlotWidth: (name, width) => void setSlotDimension(name, 'width', width),
        setSlotOffset: (name, offset) => void setSlotDimension(name, 'offset', offset),
        togglePortlet: (portletId) => setCollapsedPortlets((previous) => toggleInSet(previous, String(portletId))),
        editPortlet,
        deletePortlet: (portletId) => void deletePortlet(portletId),
        movePortletBy,
    };

    const rowsMarker = dropTarget?.kind === 'rows' && !isNoOpDrop(dropTarget) ? dropTarget.index : null;
    const rowsContent: React.ReactNode[] = layout.map((row, index) => (
        <PortalRow key={row.key} row={row} index={index} total={layout.length} />
    ));
    if (rowsMarker !== null) {
        rowsContent.splice(rowsMarker, 0, <DropMarker key="marker" orientation="horizontal" />);
    }

    return (
        <PortalPageContext.Provider value={contextValue}>
            <section
                className={classNames('portal-page', dragSource && 'portal-page--dragging', className)}
                data-portal-page={id ?? ''}
                onDragOver={handleRootDragOver}
            >
                {title && <h2 className="portal-page__title h5 mb-2">{title}</h2>}
                <PortalToolbar
                    canChange={canChange}
                    portlets={portletTypes}
                    device={device}
                    showDeviceSelector={showDeviceSelector}
                    selectorId={selectorId}
                    onDeviceChange={setDevice}
                    onAddRow={() => void addRow()}
                    onAddSlot={() => addSlot()}
                    onAddPortlet={addPortlet}
                    onDragStart={(event, source) => handleDragStart(event, source)}
                    onDragEnd={handleDragEnd}
                />
                <div className={`portal-page__layout portal-page__layout--${device}`} data-device={device}>
                    <div
                        className={classNames(
                            'portal-page__rows',
                            dragSource && ['row', 'new-row'].includes(dragSource.kind) && 'portal-page__rows--active',
                        )}
                        onDragOver={(event) => handleDragOver(event, { kind: 'rows' })}
                        onDrop={(event) => handleDrop(event, { kind: 'rows' })}
                    >
                        {rowsContent}
                        {layout.length === 0 && rowsMarker === null && (
                            <div className="portal-page__empty text-body-secondary text-center py-4">
                                {t(canChange ? 'portal.emptyHint' : 'portal.empty')}
                            </div>
                        )}
                    </div>
                </div>
            </section>
        </PortalPageContext.Provider>
    );
};

export default PortalPage;
