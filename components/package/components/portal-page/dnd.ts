/**
 * Drag & drop helpers of the PortalPage component.
 *
 * Drag & drop relies on the native HTML5 API. Rows, slots and portlets can be
 * moved, and toolbar buttons can be dropped to create new rows, slots or
 * portlets. The position a dragged element would be dropped at is an
 * *insertion index* — a position between the items of the target container —
 * computed from the pointer position.
 */

/** Kind of the element being dragged. */
export type DragKind = 'row' | 'slot' | 'portlet' | 'new-row' | 'new-slot' | 'new-portlet';

/** Element being dragged. */
export interface DragSource {
    kind: DragKind;
    /** Row key, slot name, portlet ID or new portlet type name. */
    id?: string;
}

/** Container a dragged element may be dropped into. */
export type DropTarget =
    | { kind: 'rows'; index: number }
    | { kind: 'slots'; row: number; index: number }
    | { kind: 'portlets'; slot: string; index: number };

/** Kinds of dragged elements accepted by each container. */
const ACCEPTED: Record<DropTarget['kind'], readonly DragKind[]> = {
    rows: ['row', 'new-row'],
    slots: ['slot', 'new-slot'],
    portlets: ['portlet', 'new-portlet'],
};

/** Attribute identifying the items of a drop container. */
export const ITEM_ATTRIBUTE = 'data-portal-item';

export function accepts(container: DropTarget['kind'], source: DragSource | null): boolean {
    return source != null && ACCEPTED[container].includes(source.kind);
}

export function sameTarget(a: DropTarget | null, b: DropTarget | null): boolean {
    if (a === b) {
        return true;
    }
    if (!a || !b || a.kind !== b.kind || a.index !== b.index) {
        return false;
    }
    if (a.kind === 'slots' && b.kind === 'slots') {
        return a.row === b.row;
    }
    if (a.kind === 'portlets' && b.kind === 'portlets') {
        return a.slot === b.slot;
    }
    return true;
}

/** Items of a drop container, in their display order. */
function containerItems(container: Element): Element[] {
    return Array.from(container.children).filter((child) => child.hasAttribute(ITEM_ATTRIBUTE));
}

/**
 * Insertion index of a vertical list (rows, portlets): the index of the first
 * item whose vertical middle lies below the pointer.
 */
export function verticalInsertionIndex(container: Element, clientY: number): number {
    const items = containerItems(container);
    const index = items.findIndex((item) => {
        const rect = item.getBoundingClientRect();
        return clientY < rect.top + rect.height / 2;
    });
    return index < 0 ? items.length : index;
}

/**
 * Insertion index of a wrapping horizontal list (slots of a row): the first
 * item located on a line below the pointer, or on the pointer line with its
 * horizontal middle on the right of the pointer.
 */
export function gridInsertionIndex(container: Element, clientX: number, clientY: number): number {
    const items = containerItems(container);
    const index = items.findIndex((item) => {
        const rect = item.getBoundingClientRect();
        if (clientY < rect.top) {
            return true;
        }
        return clientY <= rect.bottom && clientX < rect.left + rect.width / 2;
    });
    return index < 0 ? items.length : index;
}

/**
 * Starts a drag operation. `setData` is required by Firefox to start a drag,
 * and the whole element is used as drag image when provided.
 */
export function startDrag(
    event: { dataTransfer: DataTransfer | null; clientX: number; clientY: number },
    source: DragSource,
    image?: Element | null,
): void {
    const transfer = event.dataTransfer;
    if (!transfer) {
        return;
    }
    transfer.effectAllowed = source.kind.startsWith('new-') ? 'copy' : 'move';
    try {
        transfer.setData('text/plain', `${source.kind}:${source.id ?? ''}`);
    } catch {
        // Some browsers refuse custom data: the drag state is kept by the component anyway.
    }
    if (image && typeof transfer.setDragImage === 'function') {
        const rect = image.getBoundingClientRect();
        transfer.setDragImage(image, Math.max(0, event.clientX - rect.left), Math.max(0, event.clientY - rect.top));
    }
}
