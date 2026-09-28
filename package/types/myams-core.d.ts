/**
 * TypeScript declarations for @myams/core/all
 *
 * This file exposes the types of the MyAMS components and systems accessible
 * from an external extension through the myams-core-shim.mjs shim.
 *
 * IMPORTANT: always import from '@myams/core/all', never from '@myams/core' directly,
 * because the exact path '@myams/core' cannot be aliased in Rollup/Vite
 * (it is intercepted by rollupOptions.external before alias resolution).
 */

declare module '@myams/core/all' {
    import type { ComponentType, ReactElement, ReactNode, FC } from 'react';

    // ─── Systems ─────────────────────────────────────────────────────────────

    /** Registered component metadata. */
    export interface RegisteredComponent {
        component: ComponentType<Record<string, unknown>>;
        source: string;
        description?: string;
    }

    /** Dynamic component registry. */
    export const ComponentRegistry: {
        register(
            name: string,
            component: ComponentType<Record<string, unknown>>,
            source: string,
            description?: string
        ): void;
        get(name: string): RegisteredComponent | undefined;
        has(name: string): boolean;
        unregister(name: string): boolean;
    };

    /** Typed event bus. */
    export const EventBus: {
        on<T>(event: string, handler: (payload: T) => void): () => void;
        emit<T>(event: string, payload: T): void;
        off(event: string, handler: (payload: unknown) => void): void;
    };

    /** Loading and caching of server UI configurations. */
    export const ConfigLoader: {
        load<T>(url: string): Promise<T>;
        invalidate(url: string): void;
    };

    /** CSS theme manager. */
    export const ThemeManager: {
        register(theme: { id: string; label: string; stylesheetUrl: string; source?: string }): void;
        apply(themeId: string): void;
        getCurrent(): string;
    };

    /** Component configuration node of the server-driven UI. */
    export interface ComponentConfig {
        component: string;
        props?: Record<string, unknown>;
        [key: string]: unknown;
    }

    /** Dynamic rendering of JSON configurations. */
    export const DynamicRenderer: ComponentType<{
        config: ComponentConfig[];
        fallback?: ReactNode;
        extraProps?: Record<string, unknown>;
    }>;

    /** Loads remote extensions (Module Federation). */
    export const ExtensionLoader: {
        resolve(key: string): Promise<ComponentType<unknown>>;
    };

    /** Generic response returned by the ApiClient. */
    export interface ApiResponse<T> {
        data: T;
        status: number;
        headers: Record<string, string>;
    }

    /**
     * HTTP client with centralized handling of API responses.
     *
     * Handles authentication (`Authorization` header, silent token refresh on
     * 401) and CSRF protection. Relative URLs are prefixed with the configured
     * `baseUrl` (`/api` by default); pass an absolute URL (`http(s)://…`) to
     * target an endpoint outside of this prefix.
     */
    export const ApiClient: {
        get<T>(url: string): Promise<ApiResponse<T>>;
        post<T>(url: string, data: Record<string, unknown> | unknown[]): Promise<ApiResponse<T>>;
        put<T>(url: string, data: Record<string, unknown> | unknown[]): Promise<ApiResponse<T>>;
        patch<T>(url: string, data: Record<string, unknown> | unknown[]): Promise<ApiResponse<T>>;
        delete<T>(url: string): Promise<ApiResponse<T>>;
        /** Authentication headers (Bearer token + CSRF header on mutating methods). */
        getAuthHeaders(method?: string): Record<string, string>;
    };

    // ─── API response protocol (`@myams.*` fields) ────────────────────────────

    /** Processes the `@myams.*` fields of a server response (toast + Event Bus events). */
    export function processMyAmsResponse(data: unknown): void;

    /** Reads the `@myams.message` of a server response, if any. */
    export function getMyAmsMessage(data: unknown): string | null;

    // ─── Hooks ────────────────────────────────────────────────────────────────

    /**
     * Applies the `image:reload` events to an image URL.
     *
     * Returns the `src` to actually display: `src` itself until an `image:reload`
     * event matching that image is received, then the same URL — or the `newSrc`
     * carried by the payload, when set — with a `_={timestamp}` parameter so the
     * browser fetches the new content instead of serving its cached copy.
     */
    export function useImageReload(src: string | undefined): string | undefined;

    /** Result of an authenticated media URL resolution. */
    export interface AuthenticatedSrc {
        /** URL to feed to a native `<img>`/`<video>` `src` (a `blob:` URL, or the original one). */
        src: string | undefined;
        /** `true` while the authenticated fetch is in progress. */
        loading: boolean;
        /** `true` when the authenticated fetch failed. */
        error: boolean;
    }

    /**
     * Resolves a protected media URL to a JWT-authenticated `blob:` URL, since a
     * native `<img>` request cannot carry the `Authorization` header. URLs which
     * are not eligible (empty, `data:`/`blob:`, or no access token available) are
     * returned unchanged, keeping their usual browser caching.
     */
    export function useAuthenticatedSrc(src: string | undefined): AuthenticatedSrc;

    // ─── Navigation actions ───────────────────────────────────────────────────

    export type NavigationActionType = 'redirect' | 'content' | 'modal' | 'api' | 'emit' | 'custom';
    export type NavigationActionMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

    /** User confirmation requested before an `api` or `custom` action runs. */
    export interface NavigationActionConfirm {
        title?: string;
        message: string;
        okLabel?: string;
        cancelLabel?: string;
        variant?: BootstrapVariant;
        alert?: boolean;
    }

    /** Properties shared by every navigation action, whatever its type. */
    export interface NavigationActionBase {
        target?: string;
        containerId?: string;
        method?: NavigationActionMethod;
        openInNewTab?: boolean;
        signedUrlEndpoint?: string;
        payload?: Record<string, unknown>;
        confirm?: NavigationActionConfirm;
    }

    /** URL-driven action: the target is the whole point of the action. */
    export interface TargetedNavigationAction extends NavigationActionBase {
        type: 'redirect' | 'content' | 'modal' | 'api';
        target: string;
    }

    /** Emits an event on the Event Bus. */
    export interface EmitNavigationAction extends NavigationActionBase {
        type: 'emit';
        event?: string;
    }

    /** Runs a browser-side handler registered in the `CustomActionRegistry`. */
    export interface CustomNavigationAction extends NavigationActionBase {
        type: 'custom';
        customType: string;
    }

    export type NavigationAction =
        | TargetedNavigationAction
        | EmitNavigationAction
        | CustomNavigationAction;

    /** Navigation management (URL, history, active menu). */
    export const NavigationHandler: {
        execute(action: NavigationAction, context?: Record<string, unknown>): Promise<void>;
        getLastNavActive(): { path: string[]; target: string } | null;
    };

    /** Execution context of a `custom` navigation action. */
    export interface CustomActionContext {
        source?: string;
        formId?: string;
        fieldName?: string;
        value?: unknown;
        values?: Record<string, unknown>;
        element?: HTMLElement | null;
    }

    /** Registry of the browser-side (`custom`) navigation actions handlers. */
    export const CustomActionRegistry: {
        register(
            customType: string,
            handler: (action: CustomNavigationAction, context: CustomActionContext) => void | Promise<void>,
            source: string,
            description?: string
        ): void;
        has(customType: string): boolean;
        unregister(customType: string): boolean;
    };

    /** Registers a component in the registry and triggers its registration. */
    export function registerComponent(key: string, component: ComponentType<unknown>): void;

    // ─── Common components ────────────────────────────────────────────────────

    export interface IconProps {
        name: string;
        title?: string;
        size?: number | string;
        className?: string;
        action?: {
            type: 'redirect' | 'content' | 'modal';
            target: string;
            openInNewTab?: boolean;
        };
        onClick?: () => void;
    }
    export const Icon: FC<IconProps>;
    export function renderIconToHtml(name: string, size?: string | number, className?: string): Promise<string>;
    export function getRenderedIconHtml(name: string, size?: string | number, className?: string): string | null;

    export interface TooltipProps {
        title: string;
        placement?: 'top' | 'bottom' | 'left' | 'right';
        /** Offset [skidding, distance] in pixels. */
        offset?: [number, number];
        /** Disables (and hides) the tooltip. */
        disabled?: boolean;
        children: ReactElement;
    }
    export const Tooltip: FC<TooltipProps>;

    export interface AlertProps {
        variant?: 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'danger';
        dismissible?: boolean;
        children?: ReactNode;
        className?: string;
    }
    export const Alert: FC<AlertProps>;

    export interface ButtonProps {
        label?: string;
        variant?: 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'danger' | 'light' | 'dark' | 'link';
        type?: 'button' | 'submit' | 'cancel';
        disabled?: boolean;
        icon?: string;
        className?: string;
        onClick?: () => void;
    }
    export const Button: FC<ButtonProps>;
    export const ButtonGroup: FC<{ children?: ReactNode; className?: string }>;

    export interface CardProps {
        title?: string;
        icon?: string;
        collapsible?: boolean;
        className?: string;
        children?: ReactNode;
    }
    export const Card: FC<CardProps>;

    export type BootstrapVariant =
        | 'primary'
        | 'secondary'
        | 'success'
        | 'danger'
        | 'warning'
        | 'info'
        | 'light'
        | 'dark';

    /** Option of a Bootstrap dropdown menu (`ui.dropdown-option`). */
    export interface DropdownOptionProps {
        action?: NavigationAction;
        label?: string;
        title?: string;
        className?: string;
        icon?: string;
        active?: boolean;
    }
    export const DropdownOption: FC<DropdownOptionProps>;

    /** Separator of a Bootstrap dropdown menu (`ui.dropdown-divider`). */
    export const DropdownDivider: FC;

    /** Bootstrap dropdown menu (`ui.dropdown-menu`). */
    export interface DropdownMenuProps {
        label?: string;
        variant?: BootstrapVariant;
        className?: string;
        icon?: string;
        items?: ComponentConfig[];
        children?: ReactNode;
    }
    export const DropdownMenu: FC<DropdownMenuProps>;

    export const HTML: FC<{ content: string; className?: string }>;
    export interface FrameProps {
        src: string;
        title?: string;
        name?: string;
        height?: number | string;
        className?: string;
        allow?: string;
        allowFullScreen?: boolean;
        sandbox?: string;
        loading?: 'eager' | 'lazy';
    }
    export const Frame: FC<FrameProps>;
    export const Loading: FC<{ size?: 'sm' | 'md' | 'lg' }>;
    export const Image: FC<{ src: string; alt?: string; className?: string; action?: NavigationAction }>;
    export const Text: FC<{ text: string; className?: string }>;

    // ─── Form components ──────────────────────────────────────────────────────

    export const DynamicForm: FC<{ configUrl: string; onSuccess?: () => void }>;
    export const FormField: FC<{ config: unknown; value: unknown; onChange: (value: unknown) => void }>;
    export const FormFieldset: FC<{ config: unknown; children?: ReactNode }>;
    export const FormTabs: FC<{ config: unknown; children?: ReactNode }>;
    export const FormContent: FC<{ items: unknown[]; values: Record<string, unknown>; onChange: (name: string, value: unknown) => void }>;
    export function validateField(config: unknown, value: unknown): string[];
    export function validateForm(config: unknown, values: Record<string, unknown>): Record<string, string[]>;

    // ─── Layout components ────────────────────────────────────────────────────

    export const ModalContainer: FC;
    export const ToastContainer: FC;
    export const ContentContainer: FC<{ targetId?: string }>;
}
