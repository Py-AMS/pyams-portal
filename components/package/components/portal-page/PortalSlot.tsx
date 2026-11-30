/**
 * Slot (block) of a PortalPage row.
 *
 * Its width is a number of grid columns, applied through a `col-*` class for
 * the selected device, and can be changed by dragging its right edge (or with
 * the keyboard arrows on this edge). Its offset — empty columns on its left,
 * applied through an `offset-*` class — is changed the same way from its left
 * edge. The width and the offset of a slot can't exceed 12 columns together. Its header holds the slot name followed by
 * its actions; its portlets are hidden while the slot is collapsed.
 */

import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {Icon, Tooltip} from '@myams/core/all';

import { usePortalPage } from './context';
import {
    GRID_COLUMNS,
    type SlotState,
    constrainSlotOffset,
    constrainSlotWidth,
    maxSlotOffset,
    maxSlotWidth,
} from './layout';
import { ActionTooltip, ActionButton, DropMarker, classNames } from './parts';
import { PortalPortlet } from './PortalPortlet';

type SlotDimension = 'width' | 'offset';

/** State of a pointer resize (width) or shift (offset) operation. */
interface ResizeState {
    dimension: SlotDimension;
    /** Pointer position when the operation started. */
    x: number;
    /** Value when the operation started. */
    start: number;
    /** Width of a grid column, in pixels. */
    column: number;
}

export interface PortalSlotProps {
    slot: SlotState;
    rowIndex: number;
    index: number;
    total: number;
    rowsCount: number;
}

export const PortalSlot: React.FC<PortalSlotProps> = ({ slot, rowIndex, index, total, rowsCount }) => {
    const { t } = useTranslation();
    const context = usePortalPage();
    const element = useRef<HTMLDivElement>(null);
    const resize = useRef<ResizeState | null>(null);
    const [resized, setResized] = useState<{ dimension: SlotDimension; value: number } | null>(null);

    const { canChange, device, dropTarget } = context;
    const collapsed = context.collapsedSlots.has(slot.name);
    const dragging = context.dragSource?.kind === 'slot' && context.dragSource.id === slot.name;
    const width = resized?.dimension === 'width' ? resized.value : slot.widths[device];
    const offset = resized?.dimension === 'offset' ? resized.value : slot.offsets[device];
    const switching = context.pending.has(`slot-visibility:${slot.name}`);

    const marker = dropTarget?.kind === 'portlets' && dropTarget.slot === slot.name && !context.isNoOpDrop(dropTarget)
        ? dropTarget.index
        : null;

    // ── Resizing (width) and shifting (offset) ───────────────────────────────

    const current = (dimension: SlotDimension) => (dimension === 'width' ? slot.widths[device] : slot.offsets[device]);

    /** Bounds a value, the width and the offset of a slot never exceeding 12 columns together. */
    const constrain = (dimension: SlotDimension, value: number) => (dimension === 'width'
        ? constrainSlotWidth(slot, device, value)
        : constrainSlotOffset(slot, device, value));

    const commitValue = (dimension: SlotDimension, value: number) => {
        const bounded = constrain(dimension, value);
        if (bounded === current(dimension)) {
            return;
        }
        if (dimension === 'width') {
            context.setSlotWidth(slot.name, bounded);
        } else {
            context.setSlotOffset(slot.name, bounded);
        }
    };

    const pointerValue = (state: ResizeState, clientX: number) =>
        constrain(state.dimension, state.start + Math.round((clientX - state.x) / state.column));

    const handlePointerDown = (dimension: SlotDimension) => (event: React.PointerEvent<HTMLDivElement>) => {
        if (!canChange || event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const row = element.current?.parentElement;
        const column = (row?.clientWidth || 0) / GRID_COLUMNS;
        const start = current(dimension);
        resize.current = { dimension, x: event.clientX, start, column: column || 1 };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setResized({ dimension, value: start });
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const state = resize.current;
        if (!state) {
            return;
        }
        const value = pointerValue(state, event.clientX);
        setResized((previous) => (previous?.value === value ? previous : { dimension: state.dimension, value }));
    };

    const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        const state = resize.current;
        if (!state) {
            return;
        }
        resize.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        setResized(null);
        commitValue(state.dimension, pointerValue(state, event.clientX));
    };

    const handleResizeKeyDown = (dimension: SlotDimension) => (event: React.KeyboardEvent) => {
        const value = current(dimension);
        let next: number | null = null;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            next = value - 1;
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            next = value + 1;
        } else if (event.key === 'Home') {
            next = dimension === 'width' ? 1 : 0;
        } else if (event.key === 'End') {
            next = GRID_COLUMNS;
        }
        if (next === null) {
            return;
        }
        event.preventDefault();
        commitValue(dimension, next);
    };

    /** Handle of the right edge (width) or of the left edge (offset) of the slot. */
    const renderHandle = (dimension: SlotDimension) => {
        const isWidth = dimension === 'width';
        return (
            <ActionTooltip
                title={t(isWidth ? 'portal.slot.resizeHint' : 'portal.slot.offsetHint')}
                placement={isWidth ? 'right' : 'left'}
                disabled={resized !== null}
            >
                <div
                    className={isWidth ? 'portal-slot__resizer' : 'portal-slot__shifter'}
                    role="separator"
                    tabIndex={0}
                    aria-orientation="vertical"
                    aria-label={t(isWidth ? 'portal.slot.resize' : 'portal.slot.shift', { name: slot.name })}
                    aria-valuemin={isWidth ? 1 : 0}
                    aria-valuemax={isWidth ? maxSlotWidth(slot, device) : maxSlotOffset(slot, device)}
                    aria-valuenow={isWidth ? width : offset}
                    data-dimension={dimension}
                    onPointerDown={handlePointerDown(dimension)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onKeyDown={handleResizeKeyDown(dimension)}
                />
            </ActionTooltip>
        );
    };

    // ── Moving ───────────────────────────────────────────────────────────────

    const handleMoveKeyDown = (event: React.KeyboardEvent) => {
        if (!canChange) {
            return;
        }
        if (event.key === 'ArrowLeft' && index > 0) {
            event.preventDefault();
            context.moveSlotBy(slot.name, -1);
        } else if (event.key === 'ArrowRight' && index < total - 1) {
            event.preventDefault();
            context.moveSlotBy(slot.name, 1);
        } else if (event.key === 'ArrowUp' && rowIndex > 0) {
            event.preventDefault();
            context.moveSlotBy(slot.name, -1, true);
        } else if (event.key === 'ArrowDown' && rowIndex < rowsCount - 1) {
            event.preventDefault();
            context.moveSlotBy(slot.name, 1, true);
        }
    };

    // ── Rendering ────────────────────────────────────────────────────────────

    const portlets: React.ReactNode[] = slot.portlets.map((portlet, position) => (
        <PortalPortlet key={String(portlet.id)} portlet={portlet} index={position} total={slot.portlets.length} />
    ));
    if (marker !== null) {
        portlets.splice(marker, 0, <DropMarker key="marker" orientation="horizontal" />);
    }

    return (
        <div
            ref={element}
            className={classNames(
                'portal-slot',
                `col-${width}`,
                offset > 0 && `offset-${offset} portal-slot--offset`,
                !slot.visible && 'portal-slot--invisible',
                collapsed && 'portal-slot--collapsed',
                dragging && 'portal-slot--dragging',
                resized?.dimension === 'width' && 'portal-slot--resizing',
                resized?.dimension === 'offset' && 'portal-slot--shifting',
            )}
            style={offset > 0
                ? { '--portal-slot-width': width, '--portal-slot-offset': offset } as React.CSSProperties
                : undefined}
            data-portal-item=""
            data-slot-name={slot.name}
        >
            <div className="portal-slot__inner">
                <div
                    className="portal-slot__header d-flex align-items-center"
                    draggable={canChange}
                    onDragStart={(event) => {
                        event.stopPropagation();
                        context.startDrag(event, { kind: 'slot', id: slot.name }, element.current);
                    }}
                    onDragEnd={context.endDrag}
                >
                    {canChange && (
                        <ActionTooltip title={t('portal.slot.move')}>
                            <button
                                type="button"
                                className="btn btn-sm btn-link portal-page__handle"
                                aria-label={t('portal.slot.moveLabel', { name: slot.name })}
                                onKeyDown={handleMoveKeyDown}
                            >
                                <Icon name="fa6/FaGripVertical" className="myams-icon--fw" />
                            </button>
                        </ActionTooltip>
                    )}
                    <ActionButton
                        icon={collapsed ? 'fa6/FaSquarePlus' : 'fa6/FaSquareMinus'}
                        label={t(collapsed ? 'portal.slot.expand' : 'portal.slot.collapse')}
                        pressed={collapsed}
                        onClick={() => context.toggleSlot(slot.name)}
                    />
                    <span className="portal-slot__name flex-grow-1 text-truncate" title={slot.name}>
                        {slot.name}
                        {canChange && offset > 0 && (
                            <Tooltip title={t('portal.slot.offset')}>
                                <span className="portal-slot__offset badge text-bg-light ms-2">
                                    +{offset}
                                </span>
                            </Tooltip>
                        )}
                        {canChange && (
                            <Tooltip title={t('portal.slot.width')}>
                                <span className="portal-slot__width badge text-bg-light ms-2">
                                    {width}/{GRID_COLUMNS}
                                </span>
                            </Tooltip>
                        )}
                    </span>
                    {!canChange && !slot.visible && (
                        <span className="portal-page__flag text-danger" title={t('portal.slot.invisible')}>
                            <Icon name="fa6/FaEyeSlash" className="myams-icon--fw" />
                            <span className="visually-hidden">{t('portal.slot.invisible')}</span>
                        </span>
                    )}
                    <span className="portal-page__actions">
                        {canChange && (
                            <ActionButton
                                icon={switching ? 'fa6/FaSpinner' : slot.visible ? 'fa6/FaEye' : 'fa6/FaEyeSlash'}
                                label={t(slot.visible ? 'portal.slot.hide' : 'portal.slot.show')}
                                className={classNames(!slot.visible && 'text-danger', switching && 'portal-page__spin')}
                                pressed={!slot.visible}
                                disabled={switching}
                                onClick={() => context.switchSlotVisibility(slot.name)}
                            />
                        )}
                        {canChange && (
                            <>
                                <ActionButton
                                    icon="fa6/FaPenToSquare"
                                    label={t('portal.slot.edit')}
                                    onClick={() => context.editSlot(slot.name)}
                                />
                                <ActionButton
                                    icon="fa6/FaTrashCan"
                                    label={t('portal.slot.delete')}
                                    className="portal-page__action--danger"
                                    disabled={context.pending.has(`slot:${slot.name}`)}
                                    onClick={() => context.deleteSlot(slot.name)}
                                />
                            </>
                        )}
                    </span>
                </div>
                {!collapsed && (
                    <div
                        className={classNames(
                            'portal-slot__portlets',
                            context.dragSource && ['portlet', 'new-portlet'].includes(context.dragSource.kind)
                                && 'portal-slot__portlets--active',
                            marker !== null && 'portal-slot__portlets--hover',
                        )}
                        onDragOver={(event) => context.dragOver(event, { kind: 'portlets', slot: slot.name })}
                        onDrop={(event) => context.drop(event, { kind: 'portlets', slot: slot.name })}
                    >
                        {portlets}
                        {slot.portlets.length === 0 && marker === null && canChange && (
                            <div className="portal-slot__empty text-body-secondary small">
                                {t('portal.slot.empty')}
                            </div>
                        )}
                    </div>
                )}
            </div>
            {canChange && renderHandle('offset')}
            {canChange && renderHandle('width')}
        </div>
    );
};

export default PortalSlot;
