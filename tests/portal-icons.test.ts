/**
 * Tests of the replacement of the Font Awesome tags of the portlets previews
 * by their react-icons (Font Awesome 6) equivalents.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';

import { getRenderedIconHtml, renderIconToHtml } from '@myams/core/all';

import {
    fontAwesomeIconName,
    parseFontAwesomeIcon,
    replaceFontAwesomeIcons,
} from '../package/components/portal-page/icons';

function container(html: string): HTMLDivElement {
    const element = document.createElement('div');
    element.innerHTML = html;
    document.body.appendChild(element);
    return element;
}

beforeEach(() => {
    document.body.innerHTML = '';
    vi.mocked(renderIconToHtml).mockClear();
    vi.mocked(getRenderedIconHtml).mockClear();
});

describe('Font Awesome icons names', () => {
    it('converts icon classes into react-icons names', () => {
        expect(fontAwesomeIconName('fa-square')).toBe('fa6/FaSquare');
        expect(fontAwesomeIconName('fa-pen-to-square')).toBe('fa6/FaPenToSquare');
        expect(fontAwesomeIconName('fa-fw')).toBeNull();
        expect(fontAwesomeIconName('fa-2x')).toBeNull();
        expect(fontAwesomeIconName('fa-spin')).toBeNull();
        expect(fontAwesomeIconName('far')).toBeNull();
        expect(fontAwesomeIconName('text-danger')).toBeNull();
    });

    it('ignores the style prefix and keeps the other classes', () => {
        expect(parseFontAwesomeIcon(container('<i class="far fa-fw fa-square text-danger mr-1"></i>').firstElementChild!))
            .toEqual({ name: 'fa6/FaSquare', className: 'myams-icon--fw text-danger mr-1' });
        expect(parseFontAwesomeIcon(container('<i class="fab fa-github"></i>').firstElementChild!))
            .toEqual({ name: 'fa6/FaGithub', className: '' });
        expect(parseFontAwesomeIcon(container('<i class="fa fa-fw"></i>').firstElementChild!)).toBeNull();
    });
});

describe('Font Awesome icons replacement', () => {
    it('replaces the icons tags by SVG icons', async () => {
        const root = container('<p><i class="far fa-square" title="Unchecked"></i> Option <i class="fas fa-check text-success"></i></p><i>text</i>');
        replaceFontAwesomeIcons(root);
        await waitFor(() => expect(root.querySelectorAll('svg')).toHaveLength(2));
        const [square, check] = Array.from(root.querySelectorAll('svg'));
        expect(square.getAttribute('data-icon')).toBe('fa6/FaSquare');
        expect(square.getAttribute('title')).toBe('Unchecked');
        expect(check.getAttribute('data-icon')).toBe('fa6/FaCheck');
        expect(check.getAttribute('class')).toBe('myams-icon text-success');
        expect(root.querySelector('i')?.textContent).toBe('text');
        expect(root.querySelector('p')?.textContent).toBe(' Option ');
    });

    it('uses the already rendered icons synchronously', () => {
        vi.mocked(getRenderedIconHtml).mockReturnValueOnce('<svg data-icon="cached"></svg>');
        const root = container('<i class="far fa-square"></i>');
        replaceFontAwesomeIcons(root);
        expect(root.querySelector('svg')?.getAttribute('data-icon')).toBe('cached');
        expect(renderIconToHtml).not.toHaveBeenCalled();
    });

    it('keeps the unknown icons', async () => {
        const root = container('<i class="fa fa-unknown-icon"></i>');
        replaceFontAwesomeIcons(root);
        await waitFor(() => expect(renderIconToHtml).toHaveBeenCalledWith('fa6/FaUnknownIcon', undefined, ''));
        await Promise.resolve();
        expect(root.querySelector('i.fa-unknown-icon')).not.toBeNull();
    });

    it('cancels the pending replacements', async () => {
        const root = container('<i class="far fa-square"></i>');
        const cancel = replaceFontAwesomeIcons(root);
        cancel();
        await Promise.resolve();
        await Promise.resolve();
        expect(root.querySelector('svg')).toBeNull();
    });
});
