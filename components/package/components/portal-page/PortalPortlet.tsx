/**
 * Portlet (component) of a PortalPage slot.
 *
 * Its header holds the portlet type label and its actions, which stay visible
 * when the portlet is collapsed. Its body holds the renderer (rendering mode)
 * and the devices the portlet is visible on, followed by the portlet
 * properties rendered as HTML by the server.
 */

import React, { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {Icon, Tooltip} from '@myams/core/all';

import { usePortalPage } from './context';
import type { PortletState } from './layout';
import { ActionTooltip, ActionButton, classNames } from './parts';
import { replaceFontAwesomeIcons } from './icons';
import { DEVICES, DEVICE_ICONS } from '../common/devices';

export { DEVICE_ICONS };

export interface PortalPortletProps {
    portlet: PortletState;
    index: number;
    total: number;
}

export const PortalPortlet: React.FC<PortalPortletProps> = ({ portlet, index, total }) => {
    const { t } = useTranslation();
    const context = usePortalPage();
    const element = useRef<HTMLDivElement>(null);
    const previewElement = useRef<HTMLDivElement>(null);
    const key = String(portlet.id);
    const collapsed = context.collapsedPortlets.has(key);
    const dragging = context.dragSource?.kind === 'portlet' && context.dragSource.id === key;
    const canDelete = portlet.canDelete ?? context.canDeletePortlets;
    const label = portlet.label || portlet.name || t('portal.portlet.unknown');

    // The preview markup is set here instead of using `dangerouslySetInnerHTML`, which some
    // React versions apply again on each rendering, restoring the replaced Font Awesome icons.
    useLayoutEffect(() => {
        const container = previewElement.current;
        if (container) {
            container.innerHTML = portlet.preview ?? '';
            return replaceFontAwesomeIcons(container);
        }
        return undefined;
    }, [portlet.preview, portlet.hidden, collapsed]);

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (!context.canChange) {
            return;
        }
        if (event.key === 'ArrowUp' && index > 0) {
            event.preventDefault();
            context.movePortletBy(portlet.id, -1);
        } else if (event.key === 'ArrowDown' && index < total - 1) {
            event.preventDefault();
            context.movePortletBy(portlet.id, 1);
        }
    };

    return (
        <div
            ref={element}
            className={classNames(
                'portal-portlet',
                portlet.visible === false && 'portal-portlet--invisible',
                collapsed && 'portal-portlet--collapsed',
                dragging && 'portal-portlet--dragging',
            )}
            data-portal-item=""
            data-portlet-id={key}
        >
            <div
                className="portal-portlet__header d-flex align-items-center"
                draggable={context.canChange}
                onDragStart={(event) => {
                    event.stopPropagation();
                    context.startDrag(event, { kind: 'portlet', id: key }, element.current);
                }}
                onDragEnd={context.endDrag}
            >
                {context.canChange && (
                    <ActionTooltip title={t('portal.portlet.move')}>
                        <button
                            type="button"
                            className="btn btn-sm btn-link portal-page__handle"
                            aria-label={t('portal.portlet.moveLabel', { label })}
                            onKeyDown={handleKeyDown}
                        >
                            <Icon name="fa6/FaGripVertical" className="myams-icon--fw" />
                        </button>
                    </ActionTooltip>
                )}
                <ActionButton
                    icon={collapsed ? 'fa6/FaSquarePlus' : 'fa6/FaSquareMinus'}
                    label={t(collapsed ? 'portal.portlet.expand' : 'portal.portlet.collapse')}
                    pressed={collapsed}
                    onClick={() => context.togglePortlet(portlet.id)}
                />
                <span className="portal-portlet__label flex-grow-1 text-truncate">
                    {label}
                </span>
                {portlet.visible === false && (
                    <span className="portal-page__flag text-danger" title={t('portal.portlet.invisible')}>
                        <Icon name="fa6/FaEyeSlash" className="myams-icon--fw" />
                        <span className="visually-hidden">{t('portal.portlet.invisible')}</span>
                    </span>
                )}
                {portlet.overridden && (
                    <span className="portal-page__flag text-danger" title={t('portal.portlet.overridden')}>
                        <Icon name="fa6/FaLinkSlash" className="myams-icon--fw" />
                        <span className="visually-hidden">{t('portal.portlet.overridden')}</span>
                    </span>
                )}
                <span className="portal-page__actions">
                    {portlet.inheritParent === false && (
                        <ActionTooltip title={t('portal.portlet.notInherited')}>
                            <span className="btn btn-sm btn-link portal-page__flag portal-portlet__not-inherited p-0 text-danger">
                                <Icon name="fa6/FaRegBell" className="myams-icon--fw" />
                                <span className="visually-hidden">{t('portal.portlet.notInherited')}</span>
                            </span>
                        </ActionTooltip>
                    )}
                    <ActionButton
                        icon="fa6/FaPenToSquare"
                        label={t('portal.portlet.edit')}
                        onClick={() => context.editPortlet(portlet.id)}
                    />
                    {canDelete && (
                        <ActionButton
                            icon="fa6/FaTrashCan"
                            label={t('portal.portlet.delete')}
                            className="portal-page__action--danger"
                            disabled={context.pending.has(`portlet:${key}`)}
                            onClick={() => context.deletePortlet(portlet.id)}
                        />
                    )}
                </span>
            </div>
            {!collapsed && (
                <div className="portal-portlet__body">
                    {portlet.hidden ? (
                        <div className="portal-portlet__hidden text-body-secondary text-center py-2">
                            <Icon name="fa6/FaEyeSlash" className="me-1" />
                            {t('portal.portlet.hiddenRenderer')}
                        </div>
                    ) : (
                        <>
                            {(portlet.renderer !== undefined || portlet.devices) && (
                                <div className="portal-portlet__renderer d-flex align-items-center small text-info border-bottom mb-1">
                                    <span className="flex-grow-1 text-truncate">
                                        <small className="me-1">{t('portal.portlet.renderer')}</small>
                                        {portlet.renderer ?? t('portal.portlet.missingRenderer')}
                                    </span>
                                    {portlet.devices && (
                                        <span className="portal-portlet__devices text-nowrap">
                                            {DEVICES.map((device) => {
                                                const visible = portlet.devices?.[device] !== false;
                                                const title = t(visible ? 'portal.portlet.visibleOn' : 'portal.portlet.hiddenOn', {
                                                    device: t(`portal.devices.${device}`),
                                                });
                                                return (
                                                    <Tooltip title={title} key={device}>
                                                        <span
                                                            className={classNames(
                                                                'portal-portlet__device',
                                                                !visible && 'portal-portlet__device--hidden text-warning',
                                                            )}
                                                            data-device={device}
                                                            data-visible={visible ? 'true' : 'false'}
                                                            title={title}
                                                        >
                                                            <Icon name={DEVICE_ICONS[device]} className="myams-icon--fw" />
                                                            <span className="visually-hidden">{title}</span>
                                                        </span>
                                                    </Tooltip>
                                                );
                                            })}
                                        </span>
                                    )}
                                </div>
                            )}
                            {portlet.preview && (
                                <div
                                    ref={previewElement}
                                    // The preview is rendered by the PyAMS server templates.
                                    className="portal-portlet__preview"
                                />
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
};

export default PortalPortlet;
