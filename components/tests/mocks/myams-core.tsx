/**
 * Mock of the `@myams/core/all` host module for unit tests.
 *
 * At runtime these symbols are provided by the MyAMS container
 * (`window.__myams_shared__`). Outside of that runtime, minimal implementations
 * are enough to render the pyams_portal components under jsdom, while keeping
 * the calls observable (`vi.fn()`) so the tests can assert what the components
 * ask the host to do.
 */
import React from 'react';
import { vi } from 'vitest';

export const Icon = ({ name, className }: { name?: string; className?: string }): React.ReactElement => (
  <i data-icon={name} className={className} />
);

/** Icons rendering mock: unknown icons (whose name contains "Unknown") are rendered as an empty string. */
const mockIconHtml = (name: string, className?: string): string =>
  name.includes('Unknown') ? '' : `<svg data-icon="${name}" class="${`myams-icon ${className ?? ''}`.trim()}"></svg>`;

export const renderIconToHtml = vi.fn(
  (name: string, _size?: string | number, className?: string): Promise<string> =>
    Promise.resolve(mockIconHtml(name, className)),
);

export const getRenderedIconHtml = vi.fn(
  (_name: string, _size?: string | number, _className?: string): string | null => null,
);

/** Tooltip mock: its (HTML) title and state are exposed as `data-*` attributes of the trigger. */
export const Tooltip = ({
  title,
  disabled,
  placement,
  children,
}: {
  title?: string;
  disabled?: boolean;
  placement?: string;
  children: React.ReactElement;
}): React.ReactElement =>
  React.cloneElement(children, {
    'data-tooltip': title,
    'data-tooltip-placement': placement ?? 'top',
    'data-tooltip-disabled': disabled ? 'true' : undefined,
  } as Record<string, unknown>);

export const NavigationHandler = {
  execute: vi.fn((_action: unknown): Promise<void> => Promise.resolve()),
};

export const ApiClient = {
  get: vi.fn((_url: string): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  post: vi.fn((_url: string, _body?: unknown): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  put: vi.fn((_url: string, _body?: unknown): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  patch: vi.fn((_url: string, _body?: unknown): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  delete: vi.fn((_url: string): Promise<{ data: unknown }> => Promise.resolve({ data: undefined })),
  getAuthHeaders: vi.fn((): Record<string, string> => ({})),
};

export const ComponentRegistry = {
  register: vi.fn((_name: string, _component: unknown, _source?: string, _description?: string): void => {}),
  get: vi.fn(() => undefined),
  has: vi.fn(() => false),
  unregister: vi.fn(() => false),
};

/** Custom navigation actions registry: handlers are kept so tests can run them. */
type CustomHandler = (action: { payload?: unknown }, context?: unknown) => void | Promise<void>;
export const customActionHandlers = new Map<string, CustomHandler>();

export const CustomActionRegistry = {
  register: vi.fn((type: string, handler: CustomHandler, _source?: string, _description?: string): void => {
    customActionHandlers.set(type, handler);
  }),
  has: vi.fn((type: string): boolean => customActionHandlers.has(type)),
  unregister: vi.fn((type: string): boolean => customActionHandlers.delete(type)),
};

/** Minimal Event Bus: `on()` returns its unsubscribe function, like the core one. */
type Handler = (payload: unknown) => void;
const listeners = new Map<string, Set<Handler>>();

export const EventBus = {
  on: (event: string, handler: Handler): (() => void) => {
    const handlers = listeners.get(event) ?? new Set<Handler>();
    handlers.add(handler);
    listeners.set(event, handlers);
    return () => {
      handlers.delete(handler);
    };
  },
  off: (event: string, handler: Handler): void => {
    listeners.get(event)?.delete(handler);
  },
  emit: (event: string, payload?: unknown): void => {
    listeners.get(event)?.forEach((handler) => handler(payload));
  },
};

export const processMyAmsResponse = vi.fn((_data: unknown): void => {});
export const getMyAmsMessage = vi.fn((_data: unknown): string | null => null);

/**
 * Minimal dropdown components, mirroring the markup of the core ones: a toggle
 * button and a `<ul>` of `menuitem` links running their navigation action.
 */
export const DropdownOption = ({
  action,
  label,
  title,
  className,
  icon,
}: {
  action?: unknown;
  label?: string;
  title?: string;
  className?: string;
  icon?: string;
  active?: boolean;
}): React.ReactElement => (
  <li role="none">
    <a
      href="#"
      className={['dropdown-item', className].filter(Boolean).join(' ')}
      title={title}
      role="menuitem"
      onClick={(event) => {
        event.preventDefault();
        if (action) {
          NavigationHandler.execute(action);
        }
      }}
    >
      {icon && <Icon name={icon} />}
      {label}
    </a>
  </li>
);

export const DropdownDivider = (): React.ReactElement => (
  <li role="none">
    <hr className="dropdown-divider" />
  </li>
);

export const DropdownMenu = ({
  label,
  variant,
  className,
  icon,
  children,
}: {
  label?: string;
  variant?: string;
  className?: string;
  icon?: string;
  children?: React.ReactNode;
}): React.ReactElement => (
  <div className="dropdown">
    <button
      type="button"
      className={['btn', variant ? `btn-${variant}` : '', 'dropdown-toggle', className]
        .filter(Boolean)
        .join(' ')}
      data-bs-toggle="dropdown"
      aria-expanded="false"
    >
      {icon && <Icon name={icon} />}
      {label}
    </button>
    <ul className="dropdown-menu">{children}</ul>
  </div>
);

/** Renders the nested component configurations as identifiable placeholders. */
export const DynamicRenderer = ({ config }: { config: { component: string }[] }): React.ReactElement => (
  <>
    {config.map((item, index) => (
      <div key={index} data-component={item.component} />
    ))}
  </>
);


// ─── Hooks ───────────────────────────────────────────────────────────────────

/** Payload of an `image:reload` event, as emitted by the host. */
interface ImageReloadPayload {
  src: string;
  timestamp: string | number;
  newSrc?: string;
}

/** Compares two image URLs, their query string and hash being ignored. */
const sameImage = (src: string | undefined, target: string | undefined): boolean => {
  if (!src || !target || /^(data|blob):/i.test(src)) {
    return false;
  }
  const strip = (url: string): string => new URL(url, window.location.href).pathname;
  return strip(src) === strip(target);
};

/**
 * Minimal `useImageReload`: re-points the image to the `newSrc` carried by a
 * matching `image:reload` event, and stamps it with the payload timestamp
 * (`_` parameter), like the core hook does.
 */
export const useImageReload = (src: string | undefined): string | undefined => {
  const [entry, setEntry] = React.useState<{ timestamp: string | number; newSrc?: string } | undefined>(undefined);

  React.useEffect(() => {
    setEntry(undefined);
  }, [src]);

  React.useEffect(() => {
    return EventBus.on('image:reload', (payload: unknown) => {
      const event = payload as ImageReloadPayload;
      setEntry((previous) => {
        const currentSrc = previous?.newSrc ?? src;
        if (!sameImage(src, event.src) && !sameImage(currentSrc, event.src)) {
          return previous;
        }
        return { timestamp: event.timestamp, newSrc: event.newSrc ?? previous?.newSrc };
      });
    });
  }, [src]);

  if (!src || entry === undefined) {
    return src;
  }
  const url = new URL(entry.newSrc ?? src, window.location.href);
  url.searchParams.set('_', String(entry.timestamp));
  return `${url.pathname}${url.search}${url.hash}`;
};

/**
 * Minimal `useAuthenticatedSrc`: no access token is available under jsdom, so
 * the URL is always handed back unchanged — as the core hook does for a URL
 * which is not eligible for an authenticated fetch.
 */
export const useAuthenticatedSrc = (src: string | undefined): {
  src: string | undefined;
  loading: boolean;
  error: boolean;
} => ({ src, loading: false, error: false });
