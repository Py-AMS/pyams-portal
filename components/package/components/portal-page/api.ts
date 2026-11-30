/**
 * Server interactions of the PortalPage component.
 *
 * The component relies on the existing PyAMS portal API:
 *
 *  - JSON views (`*.json`): they are called through the MyAMS `ApiClient`,
 *    with a JSON body — the PyAMS `get_param()` request method reading its
 *    parameters from it;
 *  - forms (`*.html`), opened in MyAMS modals.
 *
 * The changes made by the server (new or updated slots and portlets) are
 * notified through the `@myams.events` of the responses, which the MyAMS
 * `ApiClient` emits on the Event Bus, where the component listens for them.
 */

import { ApiClient, CustomActionRegistry, EventBus, NavigationHandler } from '@myams/core/all';

import type { PortalPageEndpoints } from '../../types/portal';

/** Default endpoints names, relative to the page location. */
export const DEFAULT_ENDPOINTS: PortalPageEndpoints = {
    addRow: 'add-template-row.json',
    setRowOrder: 'set-template-row-order.json',
    deleteRow: 'delete-template-row.json',
    addSlot: 'add-template-slot.html',
    slotProperties: 'slot-properties.html',
    setSlotOrder: 'set-template-slot-order.json',
    switchSlotVisibility: 'switch-slot-visibility.json',
    setSlotWidth: 'set-slot-width.json',
    setSlotOffset: 'set-slot-offset.json',
    deleteSlot: 'delete-template-slot.json',
    addPortlet: 'add-template-portlet.html',
    dropPortlet: 'drop-template-portlet.json',
    portletProperties: 'portlet-properties.html',
    setPortletOrder: 'set-template-portlet-order.json',
    deletePortlet: 'delete-template-portlet.json',
};

/** Error raised when a request fails. */
export class PortalApiError extends Error {
    constructor(message: string, public readonly status?: number) {
        super(message);
        this.name = 'PortalApiError';
    }
}


/**
 * Builds the absolute URL of an endpoint: endpoints names are resolved against
 * the page location, itself resolved against the current document URL.
 *
 * Absolute URLs are required by the `ApiClient`, which prefixes the other ones
 * with its base URL, and by the MyAMS modals.
 */
export function endpointUrl(location: string, endpoint: string, params?: Record<string, string | number>): string {
    const documentUrl = typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
    const base = new URL(`${location.replace(/\/+$/, '')}/`, documentUrl);
    const url = new URL(endpoint, base);
    for (const [name, value] of Object.entries(params ?? {})) {
        url.searchParams.append(name, String(value));
    }
    return url.href;
}


/** Reads the message of a rejected request. */
export function errorMessage(reason: unknown): string | undefined {
    if (reason instanceof Error) {
        return reason.message || undefined;
    }
    if (reason != null && typeof reason === 'object') {
        const message = (reason as { message?: unknown }).message;
        if (typeof message === 'string' && message.length > 0) {
            return message;
        }
    }
    return undefined;
}


/**
 * Posts a JSON request to a PyAMS JSON view, through the MyAMS `ApiClient`.
 *
 * The client handles the authentication and CSRF headers, rejects the failed
 * requests (`{ status, message }` errors) and processes the `@myams.*` fields of
 * the response. A response whose `status` is `error` is also rejected.
 *
 * The URL should be absolute (`http(s)://…`): other URLs are prefixed by the
 * `ApiClient` base URL.
 */
export async function postJson<T = Record<string, unknown>>(url: string, data: Record<string, unknown> = {}): Promise<T> {
    const response = await ApiClient.post<T | null>(url, data);
    const result = response?.data ?? null;
    const status = (result as { status?: unknown } | null)?.status;
    if (status === 'error') {
        const message = (result as { message?: unknown }).message
            ?? (result as Record<string, unknown>)['@myams.message'];
        throw new PortalApiError(typeof message === 'string' ? message : 'error', response.status);
    }
    return (result ?? {}) as T;
}


/** Opens a server form in a MyAMS modal. */
export function openModal(url: string): Promise<void> {
    return NavigationHandler.execute({ type: 'modal', target: url });
}


/** Displays a toast notification. */
export function showToast(message: string, variant: 'success' | 'info' | 'warning' | 'danger' = 'danger'): void {
    EventBus.emit('toast:show', { message, variant });
}


// ─── Confirmation ────────────────────────────────────────────────────────────

/** Custom navigation action type used to run a confirmed operation. */
export const CONFIRM_ACTION_TYPE = 'pyams_portal.confirmed';

const pendingConfirmations = new Map<string, () => void>();
let confirmationCounter = 0;
let confirmHandlerRegistered = false;

function registerConfirmHandler(): boolean {
    if (confirmHandlerRegistered) {
        return true;
    }
    if (!CustomActionRegistry?.register) {
        return false;
    }
    CustomActionRegistry.register(CONFIRM_ACTION_TYPE, (action) => {
        const token = (action.payload as { token?: unknown } | undefined)?.token;
        if (typeof token === 'string') {
            pendingConfirmations.get(token)?.();
        }
    }, '@pyams/portal', 'Runs a confirmed PyAMS portal layout operation');
    confirmHandlerRegistered = true;
    return true;
}

/** Options of a confirmation dialog. */
export interface ConfirmOptions {
    title?: string;
    message: string;
    okLabel?: string;
    cancelLabel?: string;
    variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'light' | 'dark';
}

/**
 * Asks the user for a confirmation, through the MyAMS confirmation dialog.
 *
 * The core `ConfirmService` is not shared with the extensions, so the dialog is
 * obtained through a `custom` navigation action guarded by a `confirm` object:
 * its handler only runs — and resolves the promise to `true` — when the user
 * confirms.
 */
export async function confirmAction(options: ConfirmOptions): Promise<boolean> {
    if (!registerConfirmHandler()) {
        return typeof window !== 'undefined' && typeof window.confirm === 'function'
            ? window.confirm(options.message)
            : true;
    }
    confirmationCounter += 1;
    const token = `confirm-${confirmationCounter}`;
    let confirmed = false;
    pendingConfirmations.set(token, () => {
        confirmed = true;
    });
    try {
        await NavigationHandler.execute({
            type: 'custom',
            customType: CONFIRM_ACTION_TYPE,
            payload: { token },
            confirm: { variant: 'danger', ...options },
        });
    } finally {
        pendingConfirmations.delete(token);
    }
    return confirmed;
}


/**
 * Displays a blocking informational message (only an "OK" button), falling
 * back to a toast when the MyAMS confirmation dialog is not available.
 */
export async function showAlert(message: string, title?: string): Promise<void> {
    if (!registerConfirmHandler()) {
        showToast(message, 'danger');
        return;
    }
    await NavigationHandler.execute({
        type: 'custom',
        customType: CONFIRM_ACTION_TYPE,
        payload: {},
        confirm: { title, message, variant: 'danger', alert: true },
    });
}
