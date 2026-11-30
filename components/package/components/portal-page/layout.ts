/**
 * Pure layout operations of the PortalPage component.
 *
 * The layout is kept as an immutable list of rows; every operation returns a
 * new list (or `null` when it would change nothing), so the component can apply
 * changes optimistically and restore the previous layout when the server
 * rejects them. The helpers building the requests payloads follow the format
 * expected by the existing PyAMS portal API.
 */

import type { BootstrapDevice, PortalPortlet, PortalRow, PortalSlot, SlotOffsets, SlotWidths } from '../../types/portal';
import { DEVICES, normalizePortlet } from './preview';

/** Number of columns of the Bootstrap grid. */
export const GRID_COLUMNS = 12;

/** Portlet of the layout. */
export type PortletState = PortalPortlet;

/** Slot of the layout. */
export interface SlotState {
    name: string;
    visible: boolean;
    widths: Record<BootstrapDevice, number>;
    offsets: Record<BootstrapDevice, number>;
    cssClass?: string;
    portlets: PortletState[];
}

/** Row of the layout; its `key` is a client-side stable identifier. */
export interface RowState {
    key: string;
    slots: SlotState[];
}

export type Layout = RowState[];

/** Location of a slot in the layout. */
export interface SlotLocation {
    rowIndex: number;
    slotIndex: number;
}

/** Location of a portlet in the layout. */
export interface PortletLocation extends SlotLocation {
    portletIndex: number;
}


let rowCounter = 0;

/** Generates a new unique row key. */
export function newRowKey(): string {
    rowCounter += 1;
    return `row-${rowCounter}`;
}

/** Bounds a width to the grid columns count. */
export function clampWidth(width: number): number {
    if (!Number.isFinite(width)) {
        return GRID_COLUMNS;
    }
    return Math.min(GRID_COLUMNS, Math.max(1, Math.round(width)));
}

/** Completes slot widths, missing devices being given the whole row width. */
export function normalizeWidths(widths?: SlotWidths): Record<BootstrapDevice, number> {
    const result = {} as Record<BootstrapDevice, number>;
    for (const device of DEVICES) {
        const value = widths?.[device];
        result[device] = typeof value === 'number' ? clampWidth(value) : GRID_COLUMNS;
    }
    return result;
}

/** Bounds an offset to the grid columns count (a slot keeps at least one column). */
export function clampOffset(offset: number): number {
    if (!Number.isFinite(offset)) {
        return 0;
    }
    return Math.min(GRID_COLUMNS - 1, Math.max(0, Math.round(offset)));
}

/** Completes slot offsets, missing devices being given no offset. */
export function normalizeOffsets(offsets?: SlotOffsets): Record<BootstrapDevice, number> {
    const result = {} as Record<BootstrapDevice, number>;
    for (const device of DEVICES) {
        const value = offsets?.[device];
        result[device] = typeof value === 'number' ? clampOffset(value) : 0;
    }
    return result;
}

/**
 * Maximum width of a slot for a device: width and offset can't exceed the grid
 * columns count together.
 */
export function maxSlotWidth(slot: Pick<SlotState, 'offsets'>, device: BootstrapDevice): number {
    return Math.max(1, GRID_COLUMNS - slot.offsets[device]);
}

/** Maximum offset of a slot for a device, given its width. */
export function maxSlotOffset(slot: Pick<SlotState, 'widths'>, device: BootstrapDevice): number {
    return Math.max(0, GRID_COLUMNS - slot.widths[device]);
}

/** Bounds a new width of a slot for a device, its offset being taken into account. */
export function constrainSlotWidth(slot: Pick<SlotState, 'offsets'>, device: BootstrapDevice, width: number): number {
    return Math.min(clampWidth(width), maxSlotWidth(slot, device));
}

/** Bounds a new offset of a slot for a device, its width being taken into account. */
export function constrainSlotOffset(slot: Pick<SlotState, 'widths'>, device: BootstrapDevice, offset: number): number {
    return Math.min(clampOffset(offset), maxSlotOffset(slot, device));
}

/** Builds a new slot state. */
export function createSlot(
    name: string,
    properties: Partial<Omit<SlotState, 'name' | 'widths' | 'offsets'>> & { widths?: SlotWidths; offsets?: SlotOffsets } = {},
): SlotState {
    return {
        name,
        visible: properties.visible ?? true,
        widths: normalizeWidths(properties.widths),
        offsets: normalizeOffsets(properties.offsets),
        cssClass: properties.cssClass,
        portlets: properties.portlets ?? [],
    };
}

/** Converts the rows provided by the server into the layout state. */
export function normalizeLayout(rows: PortalRow[] | undefined): Layout {
    return (rows ?? []).map((row) => ({
        key: newRowKey(),
        slots: (row.slots ?? []).map((slot) => createSlot(slot.name, {
            visible: slot.visible !== false,
            widths: slot.widths,
            offsets: slot.offsets,
            cssClass: slot.cssClass,
            portlets: (slot.portlets ?? []).map(normalizePortlet),
        })),
    }));
}


// ─── Generic helpers ─────────────────────────────────────────────────────────

/**
 * Converts an insertion index — a position *between* the items of a list, as
 * pointed by a drag & drop marker — into the final index of the moved item,
 * once removed from its original position.
 */
export function insertionToIndex(from: number, insertion: number): number {
    return insertion > from ? insertion - 1 : insertion;
}

/** Moves an item of a list. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
    const result = list.slice();
    const [item] = result.splice(from, 1);
    result.splice(to, 0, item);
    return result;
}

/** Compares portlets IDs, whatever their type. */
export function samePortletId(a: number | string, b: number | string): boolean {
    return String(a) === String(b);
}


// ─── Lookups ─────────────────────────────────────────────────────────────────

export function findSlot(layout: Layout, name: string): SlotLocation | null {
    for (let rowIndex = 0; rowIndex < layout.length; rowIndex += 1) {
        const slotIndex = layout[rowIndex].slots.findIndex((slot) => slot.name === name);
        if (slotIndex >= 0) {
            return { rowIndex, slotIndex };
        }
    }
    return null;
}

export function getSlot(layout: Layout, name: string): SlotState | null {
    const location = findSlot(layout, name);
    return location ? layout[location.rowIndex].slots[location.slotIndex] : null;
}

export function findPortlet(layout: Layout, id: number | string): PortletLocation | null {
    for (let rowIndex = 0; rowIndex < layout.length; rowIndex += 1) {
        const { slots } = layout[rowIndex];
        for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
            const portletIndex = slots[slotIndex].portlets.findIndex((portlet) => samePortletId(portlet.id, id));
            if (portletIndex >= 0) {
                return { rowIndex, slotIndex, portletIndex };
            }
        }
    }
    return null;
}

export function rowHasPortlets(row: RowState): boolean {
    return row.slots.some((slot) => slot.portlets.length > 0);
}


// ─── Updates ─────────────────────────────────────────────────────────────────

/** Replaces a slot through an updater function. */
export function updateSlot(layout: Layout, name: string, updater: (slot: SlotState) => SlotState): Layout {
    const location = findSlot(layout, name);
    if (!location) {
        return layout;
    }
    const { rowIndex, slotIndex } = location;
    return layout.map((row, index) => (index !== rowIndex ? row : {
        ...row,
        slots: row.slots.map((slot, position) => (position === slotIndex ? updater(slot) : slot)),
    }));
}

/** Replaces a portlet through an updater function. */
export function updatePortlet(
    layout: Layout,
    id: number | string,
    updater: (portlet: PortletState) => PortletState,
): Layout {
    const location = findPortlet(layout, id);
    if (!location) {
        return layout;
    }
    const slotName = layout[location.rowIndex].slots[location.slotIndex].name;
    return updateSlot(layout, slotName, (slot) => ({
        ...slot,
        portlets: slot.portlets.map((portlet, index) => (index === location.portletIndex ? updater(portlet) : portlet)),
    }));
}

/**
 * Updates a slot from the properties provided by a reload event: only the
 * provided properties are changed, widths and offsets being merged per device
 * and bounded so that they never exceed the grid columns count together. The
 * provided portlets replace the slot ones, and are removed from any other slot.
 */
export function reloadSlot(layout: Layout, patch: PortalSlot): Layout {
    if (!findSlot(layout, patch.name)) {
        return layout;
    }
    let result = layout;
    const portlets = patch.portlets?.map(normalizePortlet);
    if (portlets) {
        for (const portlet of portlets) {
            const location = findPortlet(result, portlet.id);
            if (location && result[location.rowIndex].slots[location.slotIndex].name !== patch.name) {
                result = removePortlet(result, portlet.id);
            }
        }
    }
    return updateSlot(result, patch.name, (slot) => {
        const widths = normalizeWidths({ ...slot.widths, ...patch.widths });
        const offsets = normalizeOffsets({ ...slot.offsets, ...patch.offsets });
        for (const device of DEVICES) {
            offsets[device] = Math.min(offsets[device], GRID_COLUMNS - widths[device]);
        }
        return {
            ...slot,
            visible: patch.visible !== undefined ? patch.visible !== false : slot.visible,
            widths,
            offsets,
            cssClass: patch.cssClass !== undefined ? patch.cssClass || undefined : slot.cssClass,
            portlets: portlets ?? slot.portlets,
        };
    });
}

/** Inserts a new empty row, at the end of the layout by default. */
export function insertRow(layout: Layout, index = layout.length, key = newRowKey()): Layout {
    const result = layout.slice();
    result.splice(Math.max(0, Math.min(index, layout.length)), 0, { key, slots: [] });
    return result;
}

export function removeRow(layout: Layout, index: number): Layout {
    return layout.filter((_row, position) => position !== index);
}

/** Moves a row to an insertion index; returns `null` when the row would not move. */
export function moveRow(layout: Layout, from: number, insertion: number): Layout | null {
    const to = insertionToIndex(from, insertion);
    if (from < 0 || from >= layout.length || to === from || to < 0 || to >= layout.length) {
        return null;
    }
    return moveItem(layout, from, to);
}

/** Appends a slot to a row (the server always adds a new slot at the end of its row). */
export function appendSlot(layout: Layout, rowIndex: number, slot: SlotState): Layout {
    if (!layout[rowIndex] || findSlot(layout, slot.name)) {
        return layout;
    }
    return layout.map((row, index) => (index === rowIndex ? { ...row, slots: [...row.slots, slot] } : row));
}

export function removeSlot(layout: Layout, name: string): Layout {
    return layout.map((row) => (row.slots.some((slot) => slot.name === name)
        ? { ...row, slots: row.slots.filter((slot) => slot.name !== name) }
        : row));
}

/**
 * Moves a slot to an insertion index of a row (possibly another one); returns
 * `null` when the slot would not move.
 */
export function moveSlot(layout: Layout, name: string, toRow: number, insertion: number): Layout | null {
    const location = findSlot(layout, name);
    if (!location || !layout[toRow]) {
        return null;
    }
    const { rowIndex, slotIndex } = location;
    const slot = layout[rowIndex].slots[slotIndex];
    if (rowIndex === toRow) {
        const to = insertionToIndex(slotIndex, insertion);
        if (to === slotIndex) {
            return null;
        }
        return layout.map((row, index) => (index === rowIndex ? { ...row, slots: moveItem(row.slots, slotIndex, to) } : row));
    }
    return layout.map((row, index) => {
        if (index === rowIndex) {
            return { ...row, slots: row.slots.filter((_slot, position) => position !== slotIndex) };
        }
        if (index === toRow) {
            const slots = row.slots.slice();
            slots.splice(Math.max(0, Math.min(insertion, slots.length)), 0, slot);
            return { ...row, slots };
        }
        return row;
    });
}

/** Inserts a portlet into a slot, at its end by default. */
export function insertPortlet(layout: Layout, slotName: string, portlet: PortletState, index?: number): Layout {
    if (findPortlet(layout, portlet.id)) {
        return layout;
    }
    return updateSlot(layout, slotName, (slot) => {
        const portlets = slot.portlets.slice();
        portlets.splice(index === undefined ? portlets.length : Math.max(0, Math.min(index, portlets.length)), 0, portlet);
        return { ...slot, portlets };
    });
}

export function removePortlet(layout: Layout, id: number | string): Layout {
    const location = findPortlet(layout, id);
    if (!location) {
        return layout;
    }
    const slotName = layout[location.rowIndex].slots[location.slotIndex].name;
    return updateSlot(layout, slotName, (slot) => ({
        ...slot,
        portlets: slot.portlets.filter((portlet) => !samePortletId(portlet.id, id)),
    }));
}

/**
 * Moves a portlet to an insertion index of a slot (possibly another one);
 * returns `null` when the portlet would not move.
 */
export function movePortlet(layout: Layout, id: number | string, toSlot: string, insertion: number): Layout | null {
    const location = findPortlet(layout, id);
    const target = findSlot(layout, toSlot);
    if (!location || !target) {
        return null;
    }
    const source = layout[location.rowIndex].slots[location.slotIndex];
    const portlet = source.portlets[location.portletIndex];
    if (source.name === toSlot) {
        const to = insertionToIndex(location.portletIndex, insertion);
        if (to === location.portletIndex) {
            return null;
        }
        return updateSlot(layout, toSlot, (slot) => ({
            ...slot,
            portlets: moveItem(slot.portlets, location.portletIndex, to),
        }));
    }
    return insertPortlet(removePortlet(layout, id), toSlot, portlet, insertion);
}


// ─── Requests payloads ───────────────────────────────────────────────────────

/**
 * Rows order expected by the `set-template-row-order.json` view: the list of
 * the rows *previous* indices, in their new order.
 */
export function rowOrderPayload(previous: Layout, next: Layout): number[] {
    return next.map((row) => previous.findIndex((item) => item.key === row.key));
}

/**
 * Slots order expected by the `set-template-slot-order.json` view: slots
 * names of each row, by row index.
 */
export function slotOrderPayload(layout: Layout): Record<string, string[]> {
    return Object.fromEntries(layout.map((row, index) => [String(index), row.slots.map((slot) => slot.name)]));
}

/**
 * Portlets order expected by the `set-template-portlet-order.json` view: the
 * moved portlet, and the new portlets list of its target slot.
 */
export function portletOrderPayload(
    layout: Layout,
    id: number | string,
): { from: number | string; to: { slot: string; portlet_ids: (number | string)[] } } | null {
    const location = findPortlet(layout, id);
    if (!location) {
        return null;
    }
    const slot = layout[location.rowIndex].slots[location.slotIndex];
    return {
        from: id,
        to: {
            slot: slot.name,
            portlet_ids: slot.portlets.map((portlet) => portlet.id),
        },
    };
}
