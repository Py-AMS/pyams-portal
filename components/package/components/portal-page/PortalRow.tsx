/**
 * Row of a PortalPage: it always spans the whole page width, and holds slots.
 */

import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@myams/core/all';

import { usePortalPage } from './context';
import type { RowState } from './layout';
import { ActionTooltip, ActionButton, DropMarker, classNames } from './parts';
import { PortalSlot } from './PortalSlot';

export interface PortalRowProps {
    row: RowState;
    index: number;
    total: number;
}

export const PortalRow: React.FC<PortalRowProps> = ({ row, index, total }) => {
    const { t } = useTranslation();
    const context = usePortalPage();
    const element = useRef<HTMLDivElement>(null);
    const { canChange, dropTarget } = context;
    const dragging = context.dragSource?.kind === 'row' && context.dragSource.id === row.key;
    const marker = dropTarget?.kind === 'slots' && dropTarget.row === index && !context.isNoOpDrop(dropTarget)
        ? dropTarget.index
        : null;

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'ArrowUp' && index > 0) {
            event.preventDefault();
            context.moveRowBy(index, -1);
        } else if (event.key === 'ArrowDown' && index < total - 1) {
            event.preventDefault();
            context.moveRowBy(index, 1);
        }
    };

    const slots: React.ReactNode[] = row.slots.map((slot, position) => (
        <PortalSlot
            key={slot.name}
            slot={slot}
            rowIndex={index}
            index={position}
            total={row.slots.length}
            rowsCount={total}
        />
    ));
    if (marker !== null) {
        slots.splice(marker, 0, <DropMarker key="marker" orientation="vertical" />);
    }

    return (
        <div
            ref={element}
            className={classNames('portal-row', dragging && 'portal-row--dragging')}
            data-portal-item=""
            data-row-id={index}
            data-row-key={row.key}
        >
            <div
                className="portal-row__gutter"
                draggable={canChange}
                onDragStart={(event) => {
                    event.stopPropagation();
                    context.startDrag(event, { kind: 'row', id: row.key }, element.current);
                }}
                onDragEnd={context.endDrag}
            >
                {canChange ? (
                    <ActionTooltip title={t('portal.row.move')}>
                        <button
                            type="button"
                            className="btn btn-sm btn-link portal-page__handle"
                            aria-label={t('portal.row.moveLabel', { index: index + 1 })}
                            onKeyDown={handleKeyDown}
                        >
                            <Icon name="fa6/FaGripVertical" className="myams-icon--fw" />
                        </button>
                    </ActionTooltip>
                ) : null}
                <span className="portal-row__id badge text-bg-danger" title={t('portal.row.label', { index: index + 1 })}>
                    {index + 1}
                </span>
                {canChange && (
                    <ActionButton
                        icon="fa6/FaTrashCan"
                        label={t('portal.row.delete')}
                        className="portal-page__action--danger"
                        disabled={context.pending.has(`row:${row.key}`)}
                        onClick={() => context.deleteRow(index)}
                    />
                )}
            </div>
            <div
                className={classNames(
                    'portal-row__slots row g-2',
                    context.dragSource && ['slot', 'new-slot'].includes(context.dragSource.kind) && 'portal-row__slots--active',
                )}
                onDragOver={(event) => context.dragOver(event, { kind: 'slots', row: index })}
                onDrop={(event) => context.drop(event, { kind: 'slots', row: index })}
            >
                {slots}
                {row.slots.length === 0 && marker === null && canChange && (
                    <div className="portal-row__empty col-12 text-body-secondary small">
                        {t('portal.row.empty')}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PortalRow;
