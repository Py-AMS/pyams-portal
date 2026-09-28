/**
 * Rendering and interaction tests of the PortalPage component (jsdom).
 *
 * The PyAMS JSON views are replaced by an `ApiClient.post` stub answering by URL,
 * which emits the `@myams.events` of its responses on the Event Bus like the
 * core `ApiClient`; the forms responses are simulated by emitting their events.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('i18next', () => ({ default: { addResourceBundle: vi.fn(), t: (key: string) => key } }));

import { ApiClient, EventBus, NavigationHandler, customActionHandlers } from '@myams/core/all';

import { PortalPage, DEFAULT_RELOAD_EVENT } from '../package/components/portal-page/PortalPage';
import { CONFIRM_ACTION_TYPE } from '../package/components/portal-page/api';
import type { PortalPageProps, PortalRow } from '../package/types/portal';

const LOCATION = 'http://localhost/template';

const PREVIEW = `<div class="text-info text-truncate border-bottom mb-1">
    <small>Renderer:</small> Default
    <span class="float-right"><i class="fa fa-mobile-alt"></i><i class="fa fa-tablet-alt text-warning"></i><i class="fa fa-desktop"></i><i class="fa fa-tv"></i><i class="fa fa-solar-panel"></i></span>
</div><p class="props">Portlet properties</p>`;

function rows(): PortalRow[] {
    return [
        {
            slots: [
                { name: 'Left', widths: { md: 4, xs: 12 }, portlets: [{ id: 1, name: 'text', label: 'Rich text', preview: PREVIEW }] },
                { name: 'Right', widths: { md: 8 }, portlets: [{ id: 2, label: 'Image' }, { id: 3, label: 'Video' }] },
            ],
        },
        { slots: [{ name: 'Footer', portlets: [] }] },
    ];
}

type Responder = (body: Record<string, unknown>) => unknown;
let responses: Record<string, Responder>;
const post = vi.mocked(ApiClient.post);

function requests(endpoint: string): Record<string, unknown>[] {
    return post.mock.calls
        .filter(([url]) => url === `${LOCATION}/${endpoint}`)
        .map(([, body]) => body as Record<string, unknown>);
}

function renderPage(props: Partial<PortalPageProps> = {}) {
    return render(
        <PortalPage
            location={LOCATION}
            canChange
            rows={rows()}
            toolbarPortlets={[{ name: 'text', label: 'Text' }, { name: 'image', label: 'Image', image: '/img.png' }]}
            {...props}
        />,
    );
}

const rowElements = () => Array.from(document.querySelectorAll<HTMLElement>('.portal-row'));
const slotNames = (row: HTMLElement) =>
    Array.from(row.querySelectorAll('.portal-slot__name')).map((item) => item.getAttribute('title'));
const slotElement = (name: string) =>
    document.querySelector<HTMLElement>(`.portal-slot:has(.portal-slot__name[title="${name}"])`)!;
const portletLabels = (slot: HTMLElement) =>
    Array.from(slot.querySelectorAll('.portal-portlet__label')).map((item) => item.textContent?.trim());

/** Gives each item of a container a stacked 100px high box. */
function mockRects(items: Element[], horizontal = false) {
    items.forEach((item, index) => {
        const rect = horizontal
            ? { top: 0, left: index * 100, width: 100, height: 50 }
            : { top: index * 100, left: 0, width: 100, height: 100 };
        (item as HTMLElement).getBoundingClientRect = () => ({
            ...rect, bottom: rect.top + rect.height, right: rect.left + rect.width, x: rect.left, y: rect.top,
            toJSON: () => rect,
        });
    });
}

function dataTransfer() {
    return { effectAllowed: '', dropEffect: '', setData: vi.fn(), getData: vi.fn(), setDragImage: vi.fn() };
}

/**
 * Fires a pointer or drag event with its coordinates: jsdom implements neither
 * `DragEvent` nor `PointerEvent`, so they are defined on the event itself.
 */
function fireWithPosition(
    type: 'dragOver' | 'drop' | 'pointerDown' | 'pointerMove' | 'pointerUp',
    element: HTMLElement,
    init: Record<string, unknown>,
) {
    const { clientX = 0, clientY = 0, ...rest } = init as { clientX?: number; clientY?: number };
    const event = createEvent[type](element, rest);
    Object.defineProperty(event, 'clientX', { value: clientX });
    Object.defineProperty(event, 'clientY', { value: clientY });
    for (const [name, value] of Object.entries(rest)) {
        if (!(name in event) || (event as unknown as Record<string, unknown>)[name] === undefined) {
            Object.defineProperty(event, name, { value });
        }
    }
    fireEvent(element, event);
}

/** Drags `source` over `container` at the given pointer position, then drops it. */
function dragAndDrop(source: HTMLElement, container: HTMLElement, position: { clientX?: number; clientY?: number }) {
    const transfer = dataTransfer();
    fireEvent.dragStart(source, { dataTransfer: transfer });
    fireWithPosition('dragOver', container, { dataTransfer: transfer, ...position });
    fireWithPosition('drop', container, { dataTransfer: transfer, ...position });
    fireEvent.dragEnd(source, { dataTransfer: transfer });
}

function confirmNext(accept = true) {
    vi.mocked(NavigationHandler.execute).mockImplementation(async (action: unknown) => {
        const { customType, confirm } = action as { customType?: string; confirm?: { alert?: boolean } };
        if (customType === CONFIRM_ACTION_TYPE && accept && !confirm?.alert) {
            await customActionHandlers.get(CONFIRM_ACTION_TYPE)?.(action as { payload?: unknown });
        }
    });
}

/** Emits a server event, as done by the `ApiClient` for the `@myams.events` of a form response. */
function serverEvent(type: string, payload: unknown) {
    act(() => {
        EventBus.emit(type, payload);
    });
}

beforeEach(() => {
    responses = {};
    post.mockReset().mockImplementation(async (url: string, body?: unknown) => {
        const responder = responses[url.split('/').pop()!];
        const data = responder ? responder(body as Record<string, unknown>) : { status: 'success' };
        if (data instanceof Error) {
            // Rejection of the MyAMS ApiClient
            throw { status: 500, message: data.message };
        }
        for (const event of (data as { '@myams.events'?: { type: string; payload: unknown }[] })['@myams.events'] ?? []) {
            EventBus.emit(event.type, event.payload);
        }
        return { data, status: 200, headers: {} };
    });
    vi.mocked(NavigationHandler.execute).mockReset().mockResolvedValue(undefined);
});

describe('PortalPage rendering', () => {
    it('renders rows, slots and portlets', () => {
        renderPage();
        expect(document.getElementById('pyams-portal-styles')).not.toBeNull();
        const [first, second] = rowElements();
        expect(slotNames(first)).toEqual(['Left', 'Right']);
        expect(slotNames(second)).toEqual(['Footer']);
        expect(slotElement('Left').className).toContain('col-4');
        expect(slotElement('Right').className).toContain('col-8');
        expect(slotElement('Footer').className).toContain('col-12');
        expect(portletLabels(slotElement('Right'))).toEqual(['Image', 'Video']);

        const portlet = slotElement('Left').querySelector('.portal-portlet')!;
        expect(portlet.querySelector('.portal-portlet__renderer')?.textContent).toContain('Default');
        const devices = Array.from(portlet.querySelectorAll('.portal-portlet__device'))
            .map((item) => `${item.getAttribute('data-device')}:${item.getAttribute('data-visible')}`);
        expect(devices).toEqual(['xs:true', 'sm:false', 'md:true', 'lg:true', 'xl:true']);
        expect(portlet.querySelector('.portal-portlet__preview')?.innerHTML).toBe('<p class="props">Portlet properties</p>');
    });

    it('replaces the Font Awesome icons of the previews', async () => {
        renderPage({
            rows: [{
                slots: [{
                    name: 'Main',
                    portlets: [{ id: 1, label: 'Text', preview: '<p><i class="far fa-square"></i> Option</p>' }],
                }],
            }],
        });
        const preview = document.querySelector('.portal-portlet__preview')!;
        await waitFor(() => expect(preview.querySelector('svg')?.getAttribute('data-icon')).toBe('fa6/FaSquare'));
        expect(preview.querySelector('i')).toBeNull();
    });

    it('keeps the replaced icons of the other portlets on a portlet reload', async () => {
        renderPage({
            rows: [{
                slots: [{
                    name: 'Main',
                    portlets: [
                        { id: 1, label: 'Text', preview: '<p><i class="far fa-square"></i> Option</p>' },
                        { id: 2, label: 'Image', preview: '<p>Image</p>' },
                    ],
                }],
            }],
        });
        const preview = document.querySelector('[data-portlet-id="1"] .portal-portlet__preview')!;
        await waitFor(() => expect(preview.querySelector('svg')).not.toBeNull());
        serverEvent('portal:portlet:reload', { portlet: { id: 2, preview: '<p>Gallery</p>' } });
        expect(document.querySelector('[data-portlet-id="2"] .portal-portlet__preview')?.innerHTML).toBe('<p>Gallery</p>');
        expect(preview.querySelector('svg')?.getAttribute('data-icon')).toBe('fa6/FaSquare');
        expect(preview.querySelector('i')).toBeNull();
    });

    it('switches the displayed device', () => {
        renderPage();
        fireEvent.change(screen.getByLabelText('portal.toolbar.device'), { target: { value: 'xs' } });
        expect(slotElement('Left').className).toContain('col-12');
        expect(document.querySelector('.portal-page__layout')?.getAttribute('data-device')).toBe('xs');
    });

    it('collapses slots and portlets', () => {
        renderPage();
        const left = slotElement('Left');
        fireEvent.click(within(left).getByLabelText('portal.portlet.collapse'));
        expect(left.querySelector('.portal-portlet__body')).toBeNull();
        fireEvent.click(within(left).getByLabelText('portal.slot.collapse'));
        expect(left.className).toContain('portal-slot--collapsed');
        expect(left.querySelector('.portal-portlet')).toBeNull();
    });

    it('displays the actions titles in MyAMS tooltips', () => {
        renderPage({ rows: [{ slots: [{ name: 'Main' }] }] });
        const edit = screen.getByLabelText('portal.slot.edit');
        expect(edit.getAttribute('data-tooltip')).toBe('portal.slot.edit');
        expect(edit.hasAttribute('title')).toBe(false);
        expect(screen.getByLabelText('portal.slot.moveLabel').getAttribute('data-tooltip')).toBe('portal.slot.move');
        expect(screen.getByLabelText('portal.slot.resize').getAttribute('data-tooltip-placement')).toBe('right');
        expect(screen.getByLabelText('portal.slot.shift').getAttribute('data-tooltip')).toBe('portal.slot.offsetHint');
        const addRow = screen.getByLabelText('portal.toolbar.addRow');
        expect(addRow.getAttribute('data-tooltip')).toBe('portal.toolbar.addRow<br><small>portal.toolbar.addRowHint</small>');
        expect(addRow.hasAttribute('title')).toBe(false);
        expect(screen.getByLabelText('portal.toolbar.addOtherPortlet').getAttribute('data-tooltip'))
            .toBe('portal.toolbar.addOtherPortlet');
    });

    it('flags the portlets which redefine the properties of their template', () => {
        renderPage({
            id: 'page',
            rows: [{
                slots: [{
                    name: 'Main',
                    portlets: [
                        { id: 1, label: 'Inherited', inheritParent: true },
                        { id: 2, label: 'Redefined', inheritParent: false },
                        { id: 3, label: 'Template', inheritParent: null },
                        { id: 4, label: 'Unknown' },
                    ],
                }],
            }],
        });
        const flags = () => Array.from(document.querySelectorAll<HTMLElement>('.portal-portlet__not-inherited'));
        expect(flags()).toHaveLength(1);
        const flag = flags()[0];
        expect(flag.closest('.portal-portlet')?.getAttribute('data-portlet-id')).toBe('2');
        expect(flag.className).toContain('text-danger');
        expect(flag.getAttribute('data-tooltip')).toBe('portal.portlet.notInherited');
        expect(flag.nextElementSibling?.getAttribute('aria-label')).toBe('portal.portlet.edit');

        serverEvent('portal:portlet:reload', { id: 'page', portlet: { id: 1, inheritParent: false } });
        expect(flags()).toHaveLength(2);
        serverEvent('portal:portlet:reload', { id: 'page', portlet: { id: 2, inheritParent: true } });
        expect(flags().map((item) => item.closest('.portal-portlet')?.getAttribute('data-portlet-id'))).toEqual(['1']);
    });

    it('disables the tooltips while dragging', async () => {
        renderPage();
        const image = document.querySelector<HTMLElement>('[data-portlet-name="image"]')!;
        expect(image.getAttribute('data-tooltip')).toContain('portal.toolbar.addPortlet');
        fireEvent.dragStart(slotElement('Left').querySelector('.portal-slot__header')!, { dataTransfer: dataTransfer() });
        await waitFor(() => expect(screen.getByLabelText('portal.toolbar.addRow').getAttribute('data-tooltip-disabled')).toBe('true'));
        fireEvent.dragEnd(slotElement('Left').querySelector('.portal-slot__header')!);
        expect(screen.getByLabelText('portal.toolbar.addRow').hasAttribute('data-tooltip-disabled')).toBe(false);
    });

    it('renders a read-only layout', () => {
        renderPage({ canChange: false });
        expect(screen.queryByLabelText('portal.toolbar.addRow')).toBeNull();
        expect(screen.queryByLabelText('portal.slot.delete')).toBeNull();
        expect(document.querySelector('.portal-slot__header')?.getAttribute('draggable')).toBe('false');
        // Portlets settings can still be edited
        expect(screen.getAllByLabelText('portal.portlet.edit').length).toBe(3);
    });

    it('renders an empty layout', () => {
        renderPage({ rows: [] });
        expect(screen.getByText('portal.emptyHint')).toBeTruthy();
    });

    it('reloads the layout from an Event Bus event', () => {
        renderPage({ id: 'page' });
        act(() => {
            EventBus.emit(DEFAULT_RELOAD_EVENT, { id: 'other', rows: [] });
        });
        expect(rowElements()).toHaveLength(2);
        act(() => {
            EventBus.emit(DEFAULT_RELOAD_EVENT, { id: 'page', rows: [{ slots: [{ name: 'Only' }] }], toolbarPortlets: [] });
        });
        expect(rowElements()).toHaveLength(1);
        expect(screen.queryByLabelText('portal.toolbar.addPortlet')).toBeNull();
    });
});

describe('PortalPage rows', () => {
    it('adds a row from the toolbar', async () => {
        renderPage();
        fireEvent.click(screen.getByLabelText('portal.toolbar.addRow'));
        await waitFor(() => expect(rowElements()).toHaveLength(3));
        expect(requests('add-template-row.json')).toHaveLength(1);
        expect(requests('set-template-row-order.json')).toHaveLength(0);
    });

    it('adds a row at a dropped position', async () => {
        renderPage();
        const container = document.querySelector<HTMLElement>('.portal-page__rows')!;
        mockRects(rowElements());
        dragAndDrop(screen.getByLabelText('portal.toolbar.addRow'), container, { clientY: 10 });
        await waitFor(() => expect(requests('set-template-row-order.json')).toHaveLength(1));
        expect(requests('set-template-row-order.json')[0]).toEqual({ rows: '[2,0,1]' });
        expect(slotNames(rowElements()[0])).toEqual([]);
    });

    it('moves a row by drag & drop', async () => {
        renderPage();
        const container = document.querySelector<HTMLElement>('.portal-page__rows')!;
        mockRects(rowElements());
        dragAndDrop(rowElements()[1].querySelector('.portal-row__gutter')!, container, { clientY: 10 });
        await waitFor(() => expect(requests('set-template-row-order.json')).toHaveLength(1));
        expect(requests('set-template-row-order.json')[0]).toEqual({ rows: '[1,0]' });
        expect(slotNames(rowElements()[0])).toEqual(['Footer']);
    });

    it('moves a row with the keyboard, and restores it on failure', async () => {
        responses['set-template-row-order.json'] = () => new Error('Refused');
        const toast = vi.fn();
        const off = EventBus.on('toast:show', toast);
        renderPage();
        fireEvent.keyDown(screen.getAllByLabelText('portal.row.moveLabel')[0], { key: 'ArrowDown' });
        await waitFor(() => expect(toast).toHaveBeenCalledWith({ message: 'Refused', variant: 'danger' }));
        off();
        expect(slotNames(rowElements()[0])).toEqual(['Left', 'Right']);
    });

    it('refuses to delete a row containing portlets', async () => {
        confirmNext();
        renderPage();
        fireEvent.click(within(rowElements()[0]).getAllByLabelText('portal.row.delete')[0]);
        await waitFor(() => expect(NavigationHandler.execute).toHaveBeenCalled());
        expect(vi.mocked(NavigationHandler.execute).mock.calls[0][0]).toMatchObject({ confirm: { alert: true } });
        expect(requests('delete-template-row.json')).toHaveLength(0);
    });

    it('deletes an empty row after confirmation', async () => {
        confirmNext();
        renderPage({ rows: [...rows(), { slots: [] }] });
        fireEvent.click(within(rowElements()[2]).getByLabelText('portal.row.delete'));
        await waitFor(() => expect(rowElements()).toHaveLength(2));
        expect(requests('delete-template-row.json')).toEqual([{ row_id: 2 }]);
    });

    it('keeps a row when the deletion is cancelled', async () => {
        confirmNext(false);
        renderPage({ rows: [...rows(), { slots: [] }] });
        fireEvent.click(within(rowElements()[2]).getByLabelText('portal.row.delete'));
        await waitFor(() => expect(NavigationHandler.execute).toHaveBeenCalled());
        expect(rowElements()).toHaveLength(3);
        expect(requests('delete-template-row.json')).toHaveLength(0);
    });
});

describe('PortalPage slots', () => {
    it('opens the slot add form, and handles the slot add event', async () => {
        renderPage();
        fireEvent.click(screen.getByLabelText('portal.toolbar.addSlot'));
        expect(NavigationHandler.execute).toHaveBeenCalledWith({ type: 'modal', target: `${LOCATION}/add-template-slot.html` });
        serverEvent('portal:slot:add', { rowId: 1, slot: { name: 'New', widths: { md: 6 }, offsets: { md: 2 } } });
        expect(slotNames(rowElements()[1])).toEqual(['Footer', 'New']);
        expect(slotElement('New').className).toContain('col-6 offset-2');
        serverEvent('portal:slot:add', { id: 'other', rowId: 1, slot: { name: 'Other' } });
        expect(slotNames(rowElements()[1])).toEqual(['Footer', 'New']);
    });

    it('adds a slot at a dropped position', async () => {
        renderPage();
        const row = rowElements()[0];
        const container = row.querySelector<HTMLElement>('.portal-row__slots')!;
        mockRects(Array.from(container.querySelectorAll('.portal-slot')), true);
        dragAndDrop(screen.getByLabelText('portal.toolbar.addSlot'), container, { clientX: 10, clientY: 10 });
        expect(NavigationHandler.execute).toHaveBeenCalledWith({
            type: 'modal', target: `${LOCATION}/add-template-slot.html?form.widgets.row_id=0`,
        });
        serverEvent('portal:slot:add', { rowId: 0, slot: { name: 'New' } });
        await waitFor(() => expect(requests('set-template-slot-order.json')).toHaveLength(1));
        expect(JSON.parse(requests('set-template-slot-order.json')[0].order as string))
            .toEqual({ 0: ['New', 'Left', 'Right'], 1: ['Footer'] });
    });

    it('moves a slot to another row by drag & drop', async () => {
        renderPage();
        const target = rowElements()[1].querySelector<HTMLElement>('.portal-row__slots')!;
        mockRects(Array.from(target.querySelectorAll('.portal-slot')), true);
        dragAndDrop(slotElement('Right').querySelector('.portal-slot__header')!, target, { clientX: 10, clientY: 10 });
        await waitFor(() => expect(requests('set-template-slot-order.json')).toHaveLength(1));
        expect(JSON.parse(requests('set-template-slot-order.json')[0].order as string))
            .toEqual({ 0: ['Left'], 1: ['Right', 'Footer'] });
        expect(slotNames(rowElements()[1])).toEqual(['Right', 'Footer']);
    });

    it('moves slots with the keyboard', async () => {
        renderPage();
        fireEvent.keyDown(within(slotElement('Right')).getByLabelText('portal.slot.moveLabel'), { key: 'ArrowLeft' });
        await waitFor(() => expect(slotNames(rowElements()[0])).toEqual(['Right', 'Left']));
        fireEvent.keyDown(within(slotElement('Footer')).getByLabelText('portal.slot.moveLabel'), { key: 'ArrowUp' });
        await waitFor(() => expect(slotNames(rowElements()[0])).toEqual(['Right', 'Left', 'Footer']));
        expect(requests('set-template-slot-order.json')).toHaveLength(2);
    });

    it('resizes a slot with the keyboard', async () => {
        responses['set-slot-width.json'] = (body) => ({ [body.slot_name as string]: { md: 5 } });
        renderPage();
        fireEvent.keyDown(within(slotElement('Left')).getByLabelText('portal.slot.resize'), { key: 'ArrowRight' });
        await waitFor(() => expect(requests('set-slot-width.json')).toEqual([{ slot_name: 'Left', device: 'md', width: 5 }]));
        expect(slotElement('Left').className).toContain('col-5');
        fireEvent.keyDown(within(slotElement('Left')).getByLabelText('portal.slot.resize'), { key: 'End' });
        await waitFor(() => expect(requests('set-slot-width.json')).toHaveLength(2));
    });

    it('resizes a slot with the pointer', async () => {
        renderPage();
        const left = slotElement('Left');
        Object.defineProperty(left.parentElement!, 'clientWidth', { value: 1200, configurable: true });
        const handle = within(left).getByLabelText('portal.slot.resize');
        fireWithPosition('pointerDown', handle, { button: 0, clientX: 400, pointerId: 1 });
        fireWithPosition('pointerMove', handle, { clientX: 600, pointerId: 1 });
        expect(left.className).toContain('col-6');
        fireWithPosition('pointerUp', handle, { clientX: 600, pointerId: 1 });
        await waitFor(() => expect(requests('set-slot-width.json')).toEqual([{ slot_name: 'Left', device: 'md', width: 6 }]));
    });

    it('shifts a slot with the keyboard', async () => {
        responses['set-slot-offset.json'] = (body) => ({ [body.slot_name as string]: { md: 1 } });
        renderPage();
        const shifter = within(slotElement('Left')).getByLabelText('portal.slot.shift');
        expect(shifter.getAttribute('aria-valuenow')).toBe('0');
        expect(shifter.getAttribute('aria-valuemax')).toBe('8');
        fireEvent.keyDown(shifter, { key: 'ArrowLeft' });
        fireEvent.keyDown(shifter, { key: 'ArrowRight' });
        await waitFor(() => expect(requests('set-slot-offset.json')).toEqual([{ slot_name: 'Left', device: 'md', offset: 1 }]));
        expect(slotElement('Left').className).toContain('offset-1');
        expect(slotElement('Left').className).toContain('portal-slot--offset');
        const offsetBadge = slotElement('Left').querySelector('.portal-slot__offset')!;
        expect(offsetBadge.textContent).toBe('+1');
        expect(offsetBadge.getAttribute('data-tooltip')).toBe('portal.slot.offset');
        expect(offsetBadge.hasAttribute('title')).toBe(false);
        const widthBadge = slotElement('Left').querySelector('.portal-slot__width')!;
        expect(widthBadge.getAttribute('data-tooltip')).toBe('portal.slot.width');
        expect(widthBadge.hasAttribute('title')).toBe(false);
    });

    it('shifts a slot with the pointer, without exceeding the grid', async () => {
        responses['set-slot-offset.json'] = (body) => ({ [body.slot_name as string]: { md: body.offset } });
        renderPage();
        const left = slotElement('Left');
        Object.defineProperty(left.parentElement!, 'clientWidth', { value: 1200, configurable: true });
        const handle = within(left).getByLabelText('portal.slot.shift');
        fireWithPosition('pointerDown', handle, { button: 0, clientX: 0, pointerId: 1 });
        fireWithPosition('pointerMove', handle, { clientX: 1200, pointerId: 1 });
        expect(left.className).toContain('offset-8');
        expect(left.className).toContain('portal-slot--shifting');
        fireWithPosition('pointerUp', handle, { clientX: 1200, pointerId: 1 });
        await waitFor(() => expect(requests('set-slot-offset.json')).toEqual([{ slot_name: 'Left', device: 'md', offset: 8 }]));
        await waitFor(() => expect(left.className).toContain('offset-8'));
        expect(left.className).not.toContain('portal-slot--shifting');
    });

    it('limits the width of a slot to the columns left by its offset', async () => {
        renderPage({ rows: [{ slots: [{ name: 'Main', widths: { md: 6 }, offsets: { md: 4 } }] }] });
        const main = slotElement('Main');
        expect(main.className).toContain('col-6 offset-4');
        const resizer = within(main).getByLabelText('portal.slot.resize');
        expect(resizer.getAttribute('aria-valuemax')).toBe('8');
        expect(within(main).getByLabelText('portal.slot.shift').getAttribute('aria-valuemax')).toBe('6');
        fireEvent.keyDown(resizer, { key: 'End' });
        await waitFor(() => expect(requests('set-slot-width.json')).toEqual([{ slot_name: 'Main', device: 'md', width: 8 }]));
    });

    it('switches a slot visibility', async () => {
        responses['switch-slot-visibility.json'] = () => ({ status: false });
        renderPage();
        fireEvent.click(within(slotElement('Left')).getByLabelText('portal.slot.hide'));
        await waitFor(() => expect(slotElement('Left').className).toContain('portal-slot--invisible'));
        expect(requests('switch-slot-visibility.json')).toEqual([{ slot_name: 'Left' }]);
    });

    it('edits a slot, and handles the slot reload event', () => {
        renderPage();
        fireEvent.click(within(slotElement('Left')).getByLabelText('portal.slot.edit'));
        expect(NavigationHandler.execute).toHaveBeenCalledWith({
            type: 'modal', target: `${LOCATION}/slot-properties.html?form.widgets.slot_name=Left`,
        });
        serverEvent('portal:slot:reload', { slot: { name: 'Left', widths: { md: 3, foo: 1 }, cssClass: '' } });
        expect(slotElement('Left').className).toContain('col-3');
        serverEvent('portal:slot:reload', { slot: { name: 'Left', offsets: { md: 2 }, visible: false } });
        expect(slotElement('Left').className).toContain('col-3 offset-2');
        expect(slotElement('Left').className).toContain('portal-slot--invisible');
        expect(portletLabels(slotElement('Left'))).toEqual(['Rich text']);
        serverEvent('portal:slot:reload', { slot: { name: 'Unknown', widths: { md: 1 } } });
        expect(slotNames(rowElements()[0])).toEqual(['Left', 'Right']);
    });

    it('replaces the portlets of a slot from the slot reload event', () => {
        renderPage();
        serverEvent('portal:slot:reload', { slot: { name: 'Left', portlets: [{ id: 2, label: 'Image' }, { id: 20, label: 'New' }] } });
        expect(portletLabels(slotElement('Left'))).toEqual(['Image', 'New']);
        expect(portletLabels(slotElement('Right'))).toEqual(['Video']);
    });

    it('deletes an empty slot, and refuses to delete another one', async () => {
        confirmNext();
        renderPage();
        fireEvent.click(within(slotElement('Left')).getByLabelText('portal.slot.delete'));
        await waitFor(() => expect(NavigationHandler.execute).toHaveBeenCalledTimes(1));
        expect(requests('delete-template-slot.json')).toHaveLength(0);
        fireEvent.click(within(slotElement('Footer')).getByLabelText('portal.slot.delete'));
        await waitFor(() => expect(slotNames(rowElements()[1])).toEqual([]));
        expect(requests('delete-template-slot.json')).toEqual([{ slot_name: 'Footer' }]);
    });
});

describe('PortalPage portlets', () => {
    it('moves a portlet to another slot by drag & drop', async () => {
        renderPage();
        const target = slotElement('Right').querySelector<HTMLElement>('.portal-slot__portlets')!;
        mockRects(Array.from(target.querySelectorAll('.portal-portlet')));
        dragAndDrop(slotElement('Left').querySelector('.portal-portlet__header')!, target, { clientY: 120 });
        await waitFor(() => expect(requests('set-template-portlet-order.json')).toHaveLength(1));
        expect(JSON.parse(requests('set-template-portlet-order.json')[0].order as string))
            .toEqual({ from: 1, to: { slot: 'Right', portlet_ids: [2, 1, 3] } });
        expect(portletLabels(slotElement('Right'))).toEqual(['Image', 'Rich text', 'Video']);
    });

    it('ignores a drop leaving the portlet in place', () => {
        renderPage();
        const target = slotElement('Right').querySelector<HTMLElement>('.portal-slot__portlets')!;
        mockRects(Array.from(target.querySelectorAll('.portal-portlet')));
        dragAndDrop(target.querySelector('.portal-portlet__header')!, target, { clientY: 10 });
        expect(requests('set-template-portlet-order.json')).toHaveLength(0);
    });

    it('ignores a portlet dropped on the rows container', () => {
        renderPage();
        dragAndDrop(
            slotElement('Left').querySelector('.portal-portlet__header')!,
            document.querySelector<HTMLElement>('.portal-page__rows')!,
            { clientY: 10 },
        );
        expect(post).not.toHaveBeenCalled();
    });

    it('moves a portlet with the keyboard', async () => {
        renderPage();
        fireEvent.keyDown(within(slotElement('Right')).getAllByLabelText('portal.portlet.moveLabel')[1], { key: 'ArrowUp' });
        await waitFor(() => expect(portletLabels(slotElement('Right'))).toEqual(['Video', 'Image']));
    });

    it('creates a portlet dropped from the toolbar', async () => {
        responses['drop-template-portlet.json'] = (body) => ({
            status: 'success',
            '@myams.events': [{
                type: 'portal:portlet:add',
                payload: { slotName: body.slot_name, portlet: { id: 10, name: body.portlet_name, label: 'Text', preview: PREVIEW } },
            }],
        });
        renderPage();
        const target = slotElement('Right').querySelector<HTMLElement>('.portal-slot__portlets')!;
        mockRects(Array.from(target.querySelectorAll('.portal-portlet')));
        dragAndDrop(document.querySelector<HTMLElement>('[data-portlet-name="text"]')!, target, { clientY: 10 });
        await waitFor(() => expect(portletLabels(slotElement('Right'))).toEqual(['Text', 'Image', 'Video']));
        expect(requests('drop-template-portlet.json')).toEqual([{ portlet_name: 'text', slot_name: 'Right' }]);
        expect(JSON.parse(requests('set-template-portlet-order.json')[0].order as string))
            .toEqual({ from: 10, to: { slot: 'Right', portlet_ids: [10, 2, 3] } });
        expect(NavigationHandler.execute).toHaveBeenCalledWith({
            type: 'modal', target: `${LOCATION}/portlet-properties.html?form.widgets.portlet_id=10`,
        });
    });

    it('sends the page name to the portlet properties form', () => {
        renderPage({ pageName: 'header' });
        serverEvent('portal:portlet:add', { slotName: 'Footer', portlet: { id: 11, name: 'image', label: 'Image' } });
        expect(NavigationHandler.execute).toHaveBeenLastCalledWith({
            type: 'modal', target: `${LOCATION}/portlet-properties.html?form.widgets.portlet_id=11&page_name=header`,
        });
    });

    it('opens the portlet add form, and handles the portlet add event', () => {
        renderPage();
        fireEvent.click(screen.getByLabelText('portal.toolbar.addOtherPortlet'));
        expect(NavigationHandler.execute).toHaveBeenLastCalledWith({ type: 'modal', target: `${LOCATION}/add-template-portlet.html` });
        fireEvent.click(document.querySelector<HTMLElement>('[data-portlet-name="image"]')!);
        expect(NavigationHandler.execute).toHaveBeenLastCalledWith({
            type: 'modal', target: `${LOCATION}/add-template-portlet.html?form.widgets.portlet_name=image`,
        });
        serverEvent('portal:portlet:add', { slotName: 'Footer', portlet: { id: 11, name: 'image', label: 'Image' } });
        expect(portletLabels(slotElement('Footer'))).toEqual(['Image']);
        expect(NavigationHandler.execute).toHaveBeenLastCalledWith({
            type: 'modal', target: `${LOCATION}/portlet-properties.html?form.widgets.portlet_id=11`,
        });
        serverEvent('portal:portlet:add', { slotName: 'Footer', portlet: { id: 12, label: 'First' }, index: 0, edit: false });
        expect(portletLabels(slotElement('Footer'))).toEqual(['First', 'Image']);
        expect(NavigationHandler.execute).toHaveBeenCalledTimes(3);
    });

    it('updates a portlet from the portlet reload event', () => {
        renderPage();
        serverEvent('portal:portlet:reload', { portlet: { id: 2, preview: PREVIEW.replace('Default', 'Carousel') } });
        const portlet = slotElement('Right').querySelector('.portal-portlet')!;
        expect(portlet.querySelector('.portal-portlet__renderer')?.textContent).toContain('Carousel');
        serverEvent('portal:portlet:reload', { portlet: { id: 2, label: 'Gallery', renderer: 'Mosaic' } });
        expect(portletLabels(slotElement('Right'))).toEqual(['Gallery', 'Video']);
        expect(portlet.querySelector('.portal-portlet__renderer')?.textContent).toContain('Mosaic');
        serverEvent('portal:portlet:reload', { id: 'other', portlet: { id: 2, label: 'Ignored' } });
        expect(portletLabels(slotElement('Right'))).toEqual(['Gallery', 'Video']);
    });

    it('listens to renamed server events', () => {
        renderPage({ portletReloadEvent: 'custom:portlet', slotReloadEvent: '' });
        serverEvent('portal:portlet:reload', { portlet: { id: 2, label: 'Ignored' } });
        serverEvent('custom:portlet', { portlet: { id: 3, label: 'Clip' } });
        serverEvent('portal:slot:reload', { slot: { name: 'Left', widths: { md: 2 } } });
        expect(portletLabels(slotElement('Right'))).toEqual(['Image', 'Clip']);
        expect(slotElement('Left').className).toContain('col-4');
    });

    it('deletes a portlet after confirmation', async () => {
        confirmNext();
        renderPage();
        fireEvent.click(within(slotElement('Left')).getByLabelText('portal.portlet.delete'));
        await waitFor(() => expect(portletLabels(slotElement('Left'))).toEqual([]));
        expect(requests('delete-template-portlet.json')).toEqual([{ portlet_id: 1 }]);
    });
});
