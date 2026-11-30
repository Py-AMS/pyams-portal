/**
 * Small building blocks shared by the PortalPage sub-components.
 */

import React, { useContext } from 'react';
import { Icon, Tooltip } from '@myams/core/all';

import { PortalPageContext } from './context';

/** Escapes a plain text, the MyAMS tooltips content being rendered as HTML. */
export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export interface ActionTooltipProps {
    /** Tooltip text (plain text). */
    title: string;
    /** Optional second line (plain text), displayed in a smaller font. */
    hint?: string;
    placement?: 'top' | 'bottom' | 'left' | 'right';
    /** Disables the tooltip; it is always disabled during a drag operation. */
    disabled?: boolean;
    children: React.ReactElement;
}

/**
 * MyAMS tooltip of an action control. It is hidden during drag operations,
 * since no `mouseleave` event reaches the dragged element.
 */
export const ActionTooltip: React.FC<ActionTooltipProps> = ({ title, hint, placement = 'top', disabled, children }) => {
    const context = useContext(PortalPageContext);
    const content = hint ? `${escapeHtml(title)}<br><small>${escapeHtml(hint)}</small>` : escapeHtml(title);
    return (
        <Tooltip title={content} placement={placement} disabled={disabled || !!context?.dragSource}>
            {children}
        </Tooltip>
    );
};

export interface ActionButtonProps {
    icon: string;
    label: string;
    onClick?: () => void;
    className?: string;
    disabled?: boolean;
    pressed?: boolean;
}

/** Icon-only action button of a header. */
export const ActionButton: React.FC<ActionButtonProps> = ({ icon, label, onClick, className, disabled, pressed }) => (
    <ActionTooltip title={label}>
        <button
            type="button"
            className={['btn btn-sm btn-link portal-page__action', className].filter(Boolean).join(' ')}
            aria-label={label}
            aria-pressed={pressed}
            disabled={disabled}
            onClick={(event) => {
                event.stopPropagation();
                onClick?.();
            }}
        >
            <Icon name={icon} className="myams-icon--fw" />
        </button>
    </ActionTooltip>
);

/** Drop position marker. */
export const DropMarker: React.FC<{ orientation: 'horizontal' | 'vertical' }> = ({ orientation }) => (
    <div className={`portal-page__marker portal-page__marker--${orientation}`} aria-hidden="true" />
);

/** Joins CSS classes, ignoring the empty ones. */
export function classNames(...names: (string | false | null | undefined)[]): string {
    return names.filter(Boolean).join(' ');
}
