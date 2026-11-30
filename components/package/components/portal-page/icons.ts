/**
 * Font Awesome icons of the portlets previews.
 *
 * The previews rendered by the PyAMS server use Font Awesome markup, such as
 * `<i class="far fa-square"></i>`; these tags are replaced by the equivalent
 * Font Awesome 6 SVG icons of the react-icons package (`fa6/FaSquare`), rendered
 * by the MyAMS core. The style prefix (`fas`, `far`, `fab`…) is ignored.
 */

import { getRenderedIconHtml, renderIconToHtml } from '@myams/core/all';

/** Font Awesome classes which are not icons names. */
const MODIFIERS = new Set([
    'fw', 'xs', 'sm', 'lg', 'xl', '2xs', '2xl', 'spin', 'pulse', 'spin-pulse', 'spin-reverse',
    'beat', 'fade', 'beat-fade', 'bounce', 'flip', 'shake', 'border', 'inverse', 'li', 'ul',
    'pull-left', 'pull-right', 'pull-start', 'pull-end', 'stack', 'stack-1x', 'stack-2x',
    'rotate-90', 'rotate-180', 'rotate-270', 'rotate-by', 'flip-horizontal', 'flip-vertical', 'flip-both',
    'solid', 'regular', 'light', 'thin', 'duotone', 'brands', 'sharp',
]);

const SIZE_MODIFIER = /^\d+x$/;

/** CSS classes of the Font Awesome styles prefixes, which are dropped. */
const PREFIXES = new Set(['fa', 'fas', 'far', 'fal', 'fat', 'fad', 'fab', 'fass', 'fasr']);

/**
 * Converts a Font Awesome icon class into a react-icons name
 * (`fa-pen-to-square` → `fa6/FaPenToSquare`); returns `null` for other classes.
 */
export function fontAwesomeIconName(cssClass: string): string | null {
    if (!cssClass.startsWith('fa-')) {
        return null;
    }
    const name = cssClass.slice(3);
    if (!name || MODIFIERS.has(name) || SIZE_MODIFIER.test(name)) {
        return null;
    }
    return `fa6/Fa${name.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('')}`;
}

/** Icon name and remaining CSS classes of a Font Awesome `<i>` element. */
export function parseFontAwesomeIcon(element: Element): { name: string; className: string } | null {
    let name: string | null = null;
    const classes: string[] = [];
    for (const cssClass of Array.from(element.classList)) {
        const iconName: string | null = name === null ? fontAwesomeIconName(cssClass) : null;
        if (iconName) {
            name = iconName;
        } else if (cssClass === 'fa-fw') {
            classes.push('myams-icon--fw');
        } else if (!PREFIXES.has(cssClass)) {
            classes.push(cssClass);
        }
    }
    return name ? { name, className: classes.join(' ') } : null;
}

/** Replaces an `<i>` element by the SVG markup of its icon, keeping its other attributes. */
function replaceIcon(element: Element, html: string): void {
    if (!html || !element.parentNode) {
        return;
    }
    const template = element.ownerDocument.createElement('template');
    template.innerHTML = html;
    const svg = template.content.firstElementChild;
    if (!svg) {
        return;
    }
    for (const attribute of Array.from(element.attributes)) {
        if (attribute.name !== 'class') {
            svg.setAttribute(attribute.name, attribute.value);
        }
    }
    element.replaceWith(svg);
}

/**
 * Replaces the Font Awesome `<i>` tags of a container by their react-icons
 * equivalents; already loaded icons are replaced synchronously, the other ones
 * once loaded (an unknown icon is left unchanged).
 *
 * Returns a function cancelling the pending replacements.
 */
export function replaceFontAwesomeIcons(container: Element): () => void {
    let cancelled = false;
    for (const element of Array.from(container.querySelectorAll('i[class*="fa-"]'))) {
        const icon = parseFontAwesomeIcon(element);
        if (!icon) {
            continue;
        }
        const cached = getRenderedIconHtml(icon.name, undefined, icon.className);
        if (cached !== null) {
            replaceIcon(element, cached);
            continue;
        }
        renderIconToHtml(icon.name, undefined, icon.className)
            .then((html) => {
                if (!cancelled && container.contains(element)) {
                    replaceIcon(element, html);
                }
            })
            .catch(() => undefined);
    }
    return () => {
        cancelled = true;
    };
}
