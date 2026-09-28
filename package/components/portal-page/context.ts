/**
 * Shared context of the PortalPage sub-components (rows, slots, portlets).
 */

import React, { createContext, useContext } from 'react';

import type { BootstrapDevice } from '../../types/portal';
import type { DragSource, DropTarget } from './dnd';

/** Container handling the drag events. */
export type DropContainer =
    | { kind: 'rows' }
    | { kind: 'slots'; row: number }
    | { kind: 'portlets'; slot: string };

export interface PortalPageContextValue {
    canChange: boolean;
    canDeletePortlets: boolean;
    device: BootstrapDevice;
    dragSource: DragSource | null;
    dropTarget: DropTarget | null;
    collapsedSlots: ReadonlySet<string>;
    collapsedPortlets: ReadonlySet<string>;
    pending: ReadonlySet<string>;

    startDrag: (event: React.DragEvent<HTMLElement>, source: DragSource, image?: Element | null) => void;
    endDrag: () => void;
    dragOver: (event: React.DragEvent<HTMLElement>, container: DropContainer) => void;
    drop: (event: React.DragEvent<HTMLElement>, container: DropContainer) => void;
    isNoOpDrop: (target: DropTarget) => boolean;

    deleteRow: (index: number) => void;
    moveRowBy: (index: number, offset: number) => void;

    toggleSlot: (name: string) => void;
    switchSlotVisibility: (name: string) => void;
    editSlot: (name: string) => void;
    deleteSlot: (name: string) => void;
    moveSlotBy: (name: string, offset: number, changeRow?: boolean) => void;
    setSlotWidth: (name: string, width: number) => void;
    setSlotOffset: (name: string, offset: number) => void;

    togglePortlet: (id: number | string) => void;
    editPortlet: (id: number | string) => void;
    deletePortlet: (id: number | string) => void;
    movePortletBy: (id: number | string, offset: number) => void;
}

export const PortalPageContext = createContext<PortalPageContextValue | null>(null);

export function usePortalPage(): PortalPageContextValue {
    const context = useContext(PortalPageContext);
    if (!context) {
        throw new Error('PortalPage sub-components must be rendered inside a PortalPage');
    }
    return context;
}
