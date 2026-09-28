/**
 * Unit tests of the PortalPage layout model (pure functions) and of the drag &
 * drop helpers.
 */
import { describe, expect, it, vi } from 'vitest';

import {
    appendSlot,
    clampWidth,
    createSlot,
    findPortlet,
    findSlot,
    insertPortlet,
    insertRow,
    insertionToIndex,
    movePortlet,
    moveRow,
    moveSlot,
    normalizeLayout,
    reloadSlot,
    normalizeWidths,
    normalizeOffsets,
    constrainSlotOffset,
    constrainSlotWidth,
    maxSlotOffset,
    maxSlotWidth,
    portletOrderPayload,
    removePortlet,
    removeRow,
    removeSlot,
    rowHasPortlets,
    rowOrderPayload,
    slotOrderPayload,
    updatePortlet,
    updateSlot,
    type Layout,
} from '../package/components/portal-page/layout';
import {
    accepts,
    gridInsertionIndex,
    sameTarget,
    startDrag,
    verticalInsertionIndex,
} from '../package/components/portal-page/dnd';

function sample(): Layout {
    return normalizeLayout([
        {
            slots: [
                { name: 'A', widths: { xs: 12, md: 6 }, portlets: [{ id: 1, label: 'One' }, { id: 2, label: 'Two' }] },
                { name: 'B', visible: false, widths: { md: 6 } },
            ],
        },
        { slots: [{ name: 'C', portlets: [{ id: 3 }] }] },
        {},
    ]);
}

describe('layout model', () => {
    it('normalizes the server rows', () => {
        const layout = sample();
        expect(layout).toHaveLength(3);
        expect(new Set(layout.map((row) => row.key)).size).toBe(3);
        expect(layout[0].slots[0].widths).toEqual({ xs: 12, sm: 12, md: 6, lg: 12, xl: 12 });
        expect(layout[0].slots[1].visible).toBe(false);
        expect(layout[2].slots).toEqual([]);
        expect(normalizeLayout(undefined)).toEqual([]);
    });

    it('clamps widths', () => {
        expect(clampWidth(0)).toBe(1);
        expect(clampWidth(15)).toBe(12);
        expect(clampWidth(4.4)).toBe(4);
        expect(clampWidth(Number.NaN)).toBe(12);
        expect(normalizeWidths({ lg: 20 }).lg).toBe(12);
        expect(createSlot('X').widths.md).toBe(12);
    });

    it('converts insertion indexes', () => {
        expect(insertionToIndex(0, 2)).toBe(1);
        expect(insertionToIndex(2, 0)).toBe(0);
    });

    it('finds slots and portlets', () => {
        const layout = sample();
        expect(findSlot(layout, 'C')).toEqual({ rowIndex: 1, slotIndex: 0 });
        expect(findSlot(layout, 'Z')).toBeNull();
        expect(findPortlet(layout, '2')).toEqual({ rowIndex: 0, slotIndex: 0, portletIndex: 1 });
        expect(findPortlet(layout, 99)).toBeNull();
        expect(rowHasPortlets(layout[0])).toBe(true);
        expect(rowHasPortlets(layout[2])).toBe(false);
    });

    it('moves rows', () => {
        const layout = sample();
        const moved = moveRow(layout, 0, 3)!;
        expect(moved.map((row) => row.key)).toEqual([layout[1].key, layout[2].key, layout[0].key]);
        expect(rowOrderPayload(layout, moved)).toEqual([1, 2, 0]);
        expect(moveRow(layout, 0, 0)).toBeNull();
        expect(moveRow(layout, 0, 1)).toBeNull();
    });

    it('inserts and removes rows', () => {
        const layout = sample();
        const next = insertRow(layout, 1, 'new');
        expect(next[1]).toEqual({ key: 'new', slots: [] });
        expect(removeRow(next, 1)).toEqual(layout);
    });

    it('moves slots inside a row and to another row', () => {
        const layout = sample();
        const inside = moveSlot(layout, 'B', 0, 0)!;
        expect(inside[0].slots.map((slot) => slot.name)).toEqual(['B', 'A']);
        expect(moveSlot(layout, 'A', 0, 1)).toBeNull();
        const other = moveSlot(layout, 'A', 2, 0)!;
        expect(other[0].slots.map((slot) => slot.name)).toEqual(['B']);
        expect(other[2].slots.map((slot) => slot.name)).toEqual(['A']);
        expect(slotOrderPayload(other)).toEqual({ 0: ['B'], 1: ['C'], 2: ['A'] });
    });

    it('appends, updates and removes slots', () => {
        const layout = sample();
        const next = appendSlot(layout, 2, createSlot('D'));
        expect(next[2].slots[0].name).toBe('D');
        expect(appendSlot(layout, 8, createSlot('D'))).toBe(layout);
        const updated = updateSlot(next, 'D', (slot) => ({ ...slot, visible: false }));
        expect(updated[2].slots[0].visible).toBe(false);
        expect(removeSlot(updated, 'D')[2].slots).toEqual([]);
    });

    it('moves portlets inside a slot and to another slot', () => {
        const layout = sample();
        const inside = movePortlet(layout, 2, 'A', 0)!;
        expect(inside[0].slots[0].portlets.map((portlet) => portlet.id)).toEqual([2, 1]);
        expect(movePortlet(layout, 1, 'A', 1)).toBeNull();
        const other = movePortlet(layout, 1, 'C', 1)!;
        expect(other[0].slots[0].portlets.map((portlet) => portlet.id)).toEqual([2]);
        expect(other[1].slots[0].portlets.map((portlet) => portlet.id)).toEqual([3, 1]);
        expect(portletOrderPayload(other, 1)).toEqual({ from: 1, to: { slot: 'C', portlet_ids: [3, 1] } });
        expect(portletOrderPayload(other, 42)).toBeNull();
    });

    it('inserts, updates and removes portlets', () => {
        const layout = sample();
        const next = insertPortlet(layout, 'B', { id: 4, label: 'Four' });
        expect(next[0].slots[1].portlets.map((portlet) => portlet.id)).toEqual([4]);
        const updated = updatePortlet(next, 4, (portlet) => ({ ...portlet, label: 'Changed' }));
        expect(updated[0].slots[1].portlets[0].label).toBe('Changed');
        expect(removePortlet(updated, 4)[0].slots[1].portlets).toEqual([]);
    });
});

describe('slot offsets', () => {
    it('normalizes offsets, with a default of 0 and a maximum of 11', () => {
        const offsets = normalizeOffsets({ md: 3, lg: 20, sm: -2, xl: 1.6 });
        expect(offsets).toEqual({ xs: 0, sm: 0, md: 3, lg: 11, xl: 2 });
        expect(normalizeOffsets(undefined).md).toBe(0);
        expect(normalizeLayout([{ slots: [{ name: 'A', offsets: { md: 2 } }] }])[0].slots[0].offsets.md).toBe(2);
    });

    it('never lets width and offset exceed 12 columns together', () => {
        const slot = { widths: normalizeWidths({ md: 6 }), offsets: normalizeOffsets({ md: 4 }) };
        expect(maxSlotWidth(slot, 'md')).toBe(8);
        expect(maxSlotOffset(slot, 'md')).toBe(6);
        expect(constrainSlotWidth(slot, 'md', 12)).toBe(8);
        expect(constrainSlotWidth(slot, 'md', 0)).toBe(1);
        expect(constrainSlotOffset(slot, 'md', 10)).toBe(6);
        expect(constrainSlotOffset(slot, 'md', -1)).toBe(0);
        expect(constrainSlotOffset(slot, 'xs', 3)).toBe(0);
    });
});

describe('slot reload', () => {
    it('updates the provided properties of a slot only', () => {
        const layout = sample();
        const next = reloadSlot(layout, { name: 'A', widths: { md: 8 }, offsets: { md: 6 }, cssClass: 'custom' });
        const slot = next[0].slots[0];
        expect(slot.widths).toMatchObject({ xs: 12, md: 8 });
        expect(slot.offsets.md).toBe(4);
        expect(slot.cssClass).toBe('custom');
        expect(slot.visible).toBe(true);
        expect(slot.portlets).toBe(layout[0].slots[0].portlets);
        expect(reloadSlot(next, { name: 'A', cssClass: '' })[0].slots[0].cssClass).toBeUndefined();
        expect(reloadSlot(layout, { name: 'Unknown', visible: false })).toBe(layout);
    });

    it('replaces the portlets of a slot, removing them from the other slots', () => {
        const next = reloadSlot(sample(), { name: 'B', portlets: [{ id: 2, label: 'Moved' }] });
        expect(next[0].slots[0].portlets.map((portlet) => portlet.id)).toEqual([1]);
        expect(next[0].slots[1].portlets).toEqual([expect.objectContaining({ id: 2, label: 'Moved' })]);
    });
});

describe('drag & drop helpers', () => {
    it('checks accepted sources and targets equality', () => {
        expect(accepts('rows', { kind: 'row', id: 'r' })).toBe(true);
        expect(accepts('rows', { kind: 'new-row' })).toBe(true);
        expect(accepts('rows', { kind: 'slot', id: 'A' })).toBe(false);
        expect(accepts('slots', { kind: 'new-slot' })).toBe(true);
        expect(accepts('portlets', { kind: 'new-portlet', id: 'x' })).toBe(true);
        expect(accepts('portlets', null)).toBe(false);
        expect(sameTarget({ kind: 'rows', index: 1 }, { kind: 'rows', index: 1 })).toBe(true);
        expect(sameTarget({ kind: 'slots', row: 0, index: 1 }, { kind: 'slots', row: 1, index: 1 })).toBe(false);
        expect(sameTarget(null, null)).toBe(true);
    });

    function container(rects: { top: number; left: number; width: number; height: number }[]): HTMLElement {
        const element = document.createElement('div');
        for (const rect of rects) {
            const child = document.createElement('div');
            child.setAttribute('data-portal-item', '');
            child.getBoundingClientRect = () => ({
                ...rect, bottom: rect.top + rect.height, right: rect.left + rect.width, x: rect.left, y: rect.top,
                toJSON: () => rect,
            });
            element.appendChild(child);
        }
        element.appendChild(document.createElement('span'));
        return element;
    }

    it('computes vertical insertion indexes', () => {
        const element = container([
            { top: 0, left: 0, width: 100, height: 100 },
            { top: 100, left: 0, width: 100, height: 100 },
        ]);
        expect(verticalInsertionIndex(element, 10)).toBe(0);
        expect(verticalInsertionIndex(element, 120)).toBe(1);
        expect(verticalInsertionIndex(element, 190)).toBe(2);
    });

    it('computes grid insertion indexes', () => {
        const element = container([
            { top: 0, left: 0, width: 100, height: 50 },
            { top: 0, left: 100, width: 100, height: 50 },
            { top: 50, left: 0, width: 100, height: 50 },
        ]);
        expect(gridInsertionIndex(element, 10, 10)).toBe(0);
        expect(gridInsertionIndex(element, 120, 10)).toBe(1);
        expect(gridInsertionIndex(element, 190, 10)).toBe(2);
        expect(gridInsertionIndex(element, 90, 70)).toBe(3);
    });

    it('starts a drag operation', () => {
        const transfer = { effectAllowed: '', setData: vi.fn(), setDragImage: vi.fn() };
        const image = document.createElement('div');
        startDrag({ dataTransfer: transfer as unknown as DataTransfer, clientX: 5, clientY: 5 }, { kind: 'slot', id: 'A' }, image);
        expect(transfer.effectAllowed).toBe('move');
        expect(transfer.setData).toHaveBeenCalledWith('text/plain', 'slot:A');
        expect(transfer.setDragImage).toHaveBeenCalledWith(image, 5, 5);
        startDrag({ dataTransfer: transfer as unknown as DataTransfer, clientX: 0, clientY: 0 }, { kind: 'new-row' });
        expect(transfer.effectAllowed).toBe('copy');
        expect(() => startDrag({ dataTransfer: null, clientX: 0, clientY: 0 }, { kind: 'new-row' })).not.toThrow();
    });
});
