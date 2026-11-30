/**
 * Toolbar of a PortalPage.
 *
 * Its buttons add a new row, slot or portlet: they can be clicked, or dragged
 * and dropped at the position of the new element in the page. The portlet
 * types displayed in the toolbar are provided by the server; the last button
 * opens the form used to add any other portlet type.
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@myams/core/all';

import type { BootstrapDevice, PortalToolbarPortlet } from '../../types/portal';
import type { DragSource } from './dnd';
import { ActionTooltip } from './parts';
import { DEVICES } from './preview';

export interface PortalToolbarProps {
    canChange: boolean;
    portlets: PortalToolbarPortlet[];
    device: BootstrapDevice;
    showDeviceSelector: boolean;
    selectorId: string;
    onDeviceChange: (device: BootstrapDevice) => void;
    onAddRow: () => void;
    onAddSlot: () => void;
    onAddPortlet: (name?: string) => void;
    onDragStart: (event: React.DragEvent<HTMLElement>, source: DragSource) => void;
    onDragEnd: () => void;
}

interface ToolButtonProps {
    source: DragSource;
    title: string;
    hint: string;
    className?: string;
    onClick: () => void;
    onDragStart: PortalToolbarProps['onDragStart'];
    onDragEnd: () => void;
    children: React.ReactNode;
}

const ToolButton: React.FC<ToolButtonProps> = ({ source, title, hint, className, onClick, onDragStart, onDragEnd, children }) => (
    <ActionTooltip title={title} hint={hint} placement="bottom">
        <button
            type="button"
            className={['btn portal-toolbar__button', className].filter(Boolean).join(' ')}
            aria-label={title}
            draggable
            data-drag-kind={source.kind}
            data-portlet-name={source.kind === 'new-portlet' ? source.id : undefined}
            onClick={onClick}
            onDragStart={(event) => onDragStart(event, source)}
            onDragEnd={onDragEnd}
        >
            {children}
        </button>
    </ActionTooltip>
);

export const PortalToolbar: React.FC<PortalToolbarProps> = ({
    canChange,
    portlets,
    device,
    showDeviceSelector,
    selectorId,
    onDeviceChange,
    onAddRow,
    onAddSlot,
    onAddPortlet,
    onDragStart,
    onDragEnd,
}) => {
    const { t } = useTranslation();
    if (!canChange && !showDeviceSelector) {
        return null;
    }
    return (
        <div className="portal-toolbar btn-toolbar align-items-center gap-3 mb-3" role="toolbar" aria-label={t('portal.toolbar.label')}>
            {canChange && (
                <>
                    <div className="btn-group" role="group">
                        <ToolButton
                            source={{ kind: 'new-row' }}
                            title={t('portal.toolbar.addRow')}
                            hint={t('portal.toolbar.addRowHint')}
                            className="btn-secondary"
                            onClick={onAddRow}
                            onDragStart={onDragStart}
                            onDragEnd={onDragEnd}
                        >
                            <Icon name="fa6/FaIndent" size="1.5em" className="myams-icon--fw" />
                        </ToolButton>
                        <ToolButton
                            source={{ kind: 'new-slot' }}
                            title={t('portal.toolbar.addSlot')}
                            hint={t('portal.toolbar.addSlotHint')}
                            className="btn-secondary"
                            onClick={onAddSlot}
                            onDragStart={onDragStart}
                            onDragEnd={onDragEnd}
                        >
                            <Icon name="fa6/FaTableColumns" size="1.5em" className="myams-icon--fw" />
                        </ToolButton>
                    </div>
                    {portlets.length > 0 && (
                        <div className="btn-group flex-wrap" role="group" aria-label={t('portal.toolbar.portlets')}>
                            {portlets.map((portlet) => (
                                <ToolButton
                                    key={portlet.name}
                                    source={{ kind: 'new-portlet', id: portlet.name }}
                                    title={t('portal.toolbar.addPortlet', { label: portlet.label })}
                                    hint={t('portal.toolbar.addPortletHint')}
                                    className="btn-light"
                                    onClick={() => onAddPortlet(portlet.name)}
                                    onDragStart={onDragStart}
                                    onDragEnd={onDragEnd}
                                >
                                    {portlet.image ? (
                                        <img src={portlet.image} alt="" className="portal-toolbar__image" draggable={false} />
                                    ) : (
                                        <Icon name={portlet.icon || 'fa6/FaPuzzlePiece'} size="1.5em" className="myams-icon--fw" />
                                    )}
                                </ToolButton>
                            ))}
                        </div>
                    )}
                    <div className="btn-group" role="group">
                        <ActionTooltip title={t('portal.toolbar.addOtherPortlet')} placement="bottom">
                            <button
                                type="button"
                                className="btn btn-light portal-toolbar__button"
                                aria-label={t('portal.toolbar.addOtherPortlet')}
                                onClick={() => onAddPortlet()}
                            >
                                <Icon name="fa6/FaPlus" size="1.5em" className="myams-icon--fw" />
                            </button>
                        </ActionTooltip>
                    </div>
                </>
            )}
            {showDeviceSelector && (
                <div className="portal-toolbar__device d-flex align-items-center gap-2 ms-auto">
                    <label htmlFor={selectorId} className="form-label mb-0 text-nowrap small">
                        {t('portal.toolbar.device')}
                    </label>
                    <select
                        id={selectorId}
                        className="form-select form-select-sm"
                        value={device}
                        onChange={(event) => onDeviceChange(event.target.value as BootstrapDevice)}
                    >
                        {DEVICES.map((value) => (
                            <option key={value} value={value}>
                                {t(`portal.devices.${value}Long`)}
                            </option>
                        ))}
                    </select>
                </div>
            )}
        </div>
    );
};

export default PortalToolbar;
