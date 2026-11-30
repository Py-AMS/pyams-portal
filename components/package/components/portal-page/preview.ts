/**
 * Portlets preview helpers.
 *
 * The PyAMS server renders the preview of a portlet as HTML. The legacy preview
 * (`portlet-preview.pt` template) embeds a header — portlet label, hidden and
 * "unlinked" markers, action icons — and a first line holding the renderer label
 * and the devices visibility icons, followed by the portlet properties.
 *
 * The PortalPage component renders the header and the renderer line by itself,
 * so these parts are extracted from the legacy markup and only the portlet
 * properties are kept as raw HTML. This allows the component to handle the
 * responses of the existing PyAMS API without any server-side change.
 */

import type { BootstrapDevice, DevicesVisibility, PortalPortlet } from '../../types/portal';

import { DEVICES } from '../common/devices';

export { DEVICES };

/** Font Awesome icons classes used by PyAMS to display each device. */
const DEVICE_ICONS: Record<string, BootstrapDevice> = {
    'fa-mobile-screen-button': 'xs',
    'fa-mobile-alt': 'xs',
    'fa-mobile': 'xs',
    'fa-tablet-screen-button': 'sm',
    'fa-tablet-alt': 'sm',
    'fa-tablet': 'sm',
    'fa-desktop': 'md',
    'fa-tv': 'lg',
    'fa-solar-panel': 'xl',
};

/** Properties extracted from a portlet preview. */
export type ParsedPreview = Partial<Omit<PortalPortlet, 'id'>>;


function parseFragment(html: string): DocumentFragment | null {
    if (typeof document === 'undefined') {
        return null;
    }
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
}

/** Text of the nodes which are direct children of `element`, ignoring nested elements. */
function ownText(element: Element): string {
    return Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Reads the devices visibility from the icons of the renderer line. */
function parseDevices(container: Element): DevicesVisibility | undefined {
    const icons = Array.from(container.querySelectorAll('i'));
    if (icons.length === 0) {
        return undefined;
    }
    const result: DevicesVisibility = {};
    icons.forEach((icon, index) => {
        const known = Array.from(icon.classList).find((name) => name in DEVICE_ICONS);
        const device = known ? DEVICE_ICONS[known] : DEVICES[index];
        if (device) {
            result[device] = !icon.classList.contains('text-warning');
        }
    });
    return result;
}

/**
 * Extracts the renderer line (renderer label and devices) of a preview body,
 * which is removed from it.
 */
function extractRendererLine(body: Element | DocumentFragment, result: ParsedPreview): void {
    const first = body.firstElementChild;
    if (!first || !first.classList.contains('text-info') || !first.classList.contains('border-bottom')) {
        return;
    }
    const renderer = ownText(first);
    if (renderer) {
        result.renderer = renderer;
    }
    const visibility = first.querySelector('.float-right, .float-end');
    const devices = visibility ? parseDevices(visibility) : undefined;
    if (devices) {
        result.devices = devices;
    }
    first.remove();
}

/** Serializes the content of an element or of a fragment. */
function innerMarkup(body: Element | DocumentFragment): string {
    if (body instanceof Element) {
        return body.innerHTML.trim();
    }
    const container = document.createElement('div');
    container.appendChild(body);
    return container.innerHTML.trim();
}

/**
 * Parses a portlet preview.
 *
 * Returns the portlet properties which can be read from a legacy preview, and
 * the remaining HTML markup (the portlet properties) as `preview`. A preview
 * which is not a legacy one is returned unchanged.
 */
export function parsePortletPreview(html: string | undefined): ParsedPreview {
    if (!html) {
        return { preview: html };
    }
    const fragment = parseFragment(html);
    if (!fragment) {
        return { preview: html };
    }
    const result: ParsedPreview = {};
    let body: Element | DocumentFragment = fragment;

    const child = (name: string) => Array.from(fragment.children).find((item) => item.classList.contains(name));
    const header = child('header');
    const preview = child('preview');
    if (header && preview) {
        const label = header.querySelector('.label');
        if (label) {
            result.label = ownText(label);
        }
        result.visible = !(label ?? header).querySelector('.fa-eye-slash');
        result.overridden = !!header.querySelector('.fa-unlink, .fa-link-slash');
        result.canDelete = !!header.querySelector('.fa-trash, .fa-trash-can');
        body = preview;
    }

    if (body.querySelector('.fa-stack .fa-ban')) {
        result.hidden = true;
        result.preview = '';
        return result;
    }

    extractRendererLine(body, result);
    if (result.renderer === undefined && body === fragment) {
        // Not a legacy preview: the markup is kept as is.
        return { preview: html };
    }
    result.preview = innerMarkup(body);
    return result;
}


/** Keeps only the properties which are actually defined. */
function definedProperties<T extends object>(source: T): Partial<T> {
    return Object.fromEntries(
        Object.entries(source).filter(([, value]) => value !== undefined)
    ) as Partial<T>;
}

/**
 * Normalizes a portlet: the properties extracted from a legacy preview are used
 * as default values for the explicitly provided ones.
 */
export function normalizePortlet(portlet: PortalPortlet): PortalPortlet {
    const parsed = parsePortletPreview(portlet.preview);
    return {
        ...definedProperties(parsed),
        ...definedProperties(portlet),
        id: portlet.id,
        preview: parsed.preview,
    };
}

/**
 * Applies a new server preview to an existing portlet: the properties read from
 * the new preview replace the current ones.
 */
export function applyPortletPreview(portlet: PortalPortlet, html: string | undefined): PortalPortlet {
    return {
        ...portlet,
        ...definedProperties(parsePortletPreview(html)),
    };
}

/**
 * Merges the updated properties of a portlet (as provided by a reload event)
 * into an existing portlet: a new preview is parsed as on loading, the
 * explicitly provided properties having precedence on the parsed ones.
 */
export function mergePortlet(portlet: PortalPortlet, patch: Partial<PortalPortlet>): PortalPortlet {
    const { id: _id, ...properties } = patch;
    const base = properties.preview !== undefined ? applyPortletPreview(portlet, properties.preview) : portlet;
    const { preview: _preview, ...explicit } = definedProperties(properties);
    return { ...base, ...explicit };
}
