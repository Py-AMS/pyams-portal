/**
 * Unit tests of the PortalPage server helpers (API calls, portlets previews
 * parsing, legacy callbacks).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiClient, EventBus, NavigationHandler, customActionHandlers } from '@myams/core/all';

import {
    CONFIRM_ACTION_TYPE,
    PortalApiError,
    confirmAction,
    endpointUrl,
    errorMessage,
    openModal,
    postJson,
    showAlert,
    showToast,
} from '../package/components/portal-page/api';
import { escapeHtml } from '../package/components/portal-page/parts';
import { applyPortletPreview, mergePortlet, normalizePortlet, parsePortletPreview } from '../package/components/portal-page/preview';

const LEGACY_PREVIEW = `<div class="header px-1 d-flex align-items-center">
    <i class="action mr-1 fa fa-fw fa-minus-square"></i>
    <span class="label flex-grow-1">
        Rich text
        <i class="action ml-2 fa fa-fw fa-eye-slash text-danger hint" title="This portlet is hidden"></i>
    </span>
    <i class="action fa fa-fw fa-edit hint"></i>
    <i class="action fas fa-fw fa-unlink text-danger hint"></i>
    <i class="action fa fa-fw fa-trash hint"></i>
</div>
<div class="preview p-1">
    <div class="text-info text-truncate border-bottom mb-1">
        <small>Renderer:</small>
        Default renderer
        <span class="float-right"><i class="fa fa-fw fa-mobile-alt hint"></i><i class="fa fa-fw fa-tablet-alt text-warning hint"></i><i class="fa fa-fw fa-desktop hint"></i><i class="fa fa-fw fa-tv hint"></i><i class="fa fa-fw fa-solar-panel hint"></i></span>
    </div>
    <p>Hello <strong>world</strong></p>
</div>`;

describe('portlets previews', () => {
    it('parses a legacy preview', () => {
        const parsed = parsePortletPreview(LEGACY_PREVIEW);
        expect(parsed).toMatchObject({
            label: 'Rich text',
            visible: false,
            overridden: true,
            canDelete: true,
            renderer: 'Default renderer',
            devices: { xs: true, sm: false, md: true, lg: true, xl: true },
        });
        expect(parsed.preview).toBe('<p>Hello <strong>world</strong></p>');
    });

    it('parses a hidden renderer preview', () => {
        const parsed = parsePortletPreview('<div class="fa-stack"><i class="fa fa-ban fa-stack-2x"></i></div>');
        expect(parsed.hidden).toBe(true);
        expect(parsed.preview).toBe('');
    });

    it('keeps other previews unchanged', () => {
        expect(parsePortletPreview('<p>Plain</p>')).toEqual({ preview: '<p>Plain</p>' });
        expect(parsePortletPreview(undefined)).toEqual({ preview: undefined });
    });

    it('merges explicit properties with parsed ones', () => {
        const portlet = normalizePortlet({ id: 5, label: 'Custom', preview: LEGACY_PREVIEW });
        expect(portlet).toMatchObject({ id: 5, label: 'Custom', renderer: 'Default renderer', visible: false });
        const updated = applyPortletPreview(portlet, LEGACY_PREVIEW.replace('Default renderer', 'Other'));
        expect(updated).toMatchObject({ id: 5, renderer: 'Other' });
    });
});

describe('portlets reload', () => {
    it('merges the provided properties only, explicit ones overriding the preview', () => {
        const portlet = { id: 1, label: 'Text', renderer: 'Default', visible: true };
        expect(mergePortlet(portlet, { id: 1, label: 'Rich text' })).toEqual({ ...portlet, label: 'Rich text' });
        const merged = mergePortlet(portlet, {
            id: 1,
            renderer: 'Explicit',
            preview: '<div class="portlet-preview"><div class="renderer">Parsed</div><p>Body</p></div>',
        });
        expect(merged.renderer).toBe('Explicit');
        expect(merged.label).toBe('Text');
        expect(merged.id).toBe(1);
    });
});

describe('tooltips', () => {
    it('escapes the tooltips text', () => {
        expect(escapeHtml(`<b class="x">Tom & Jerry's</b>`)).toBe('&lt;b class=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/b&gt;');
    });
});

describe('api helpers', () => {
    const post = vi.mocked(ApiClient.post);

    beforeEach(() => {
        post.mockReset();
        vi.mocked(NavigationHandler.execute).mockReset().mockResolvedValue(undefined);
    });

    it('builds absolute endpoints URLs', () => {
        expect(endpointUrl('http://host/tpl/', 'a.json')).toBe('http://host/tpl/a.json');
        expect(endpointUrl('http://host/tpl', '/abs.json', { a: 1, 'b c': 'd&e' })).toBe('http://host/abs.json?a=1&b+c=d%26e');
        expect(endpointUrl('http://host/tpl', 'https://other/x.html?y=1', { z: 2 })).toBe('https://other/x.html?y=1&z=2');
        expect(endpointUrl('/site/tpl', 'a.json')).toBe(`${window.location.origin}/site/tpl/a.json`);
    });

    it('reads error messages', () => {
        expect(errorMessage(new Error('boom'))).toBe('boom');
        expect(errorMessage({ message: 'oops' })).toBe('oops');
        expect(errorMessage(new Error(''))).toBeUndefined();
        expect(errorMessage(null)).toBeUndefined();
    });

    it('posts JSON requests through the ApiClient', async () => {
        post.mockResolvedValueOnce({ data: { status: 'success', row_id: 2 }, status: 200, headers: {} });
        await expect(postJson('http://host/x.json', { a: 1 })).resolves.toEqual({ status: 'success', row_id: 2 });
        expect(post).toHaveBeenCalledWith('http://host/x.json', { a: 1 });
        post.mockResolvedValueOnce({ data: null, status: 200, headers: {} });
        await expect(postJson('http://host/x.json')).resolves.toEqual({});
        expect(post).toHaveBeenLastCalledWith('http://host/x.json', {});
    });

    it('rejects failed requests', async () => {
        post.mockRejectedValueOnce({ status: 403, message: 'Forbidden' });
        await expect(postJson('http://host/x.json')).rejects.toMatchObject({ status: 403, message: 'Forbidden' });
        post.mockResolvedValueOnce({ data: { status: 'error', message: 'Invalid' }, status: 200, headers: {} });
        await expect(postJson('http://host/x.json')).rejects.toBeInstanceOf(PortalApiError);
        post.mockResolvedValueOnce({ data: { status: 'error', '@myams.message': 'Denied' }, status: 200, headers: {} });
        await expect(postJson('http://host/x.json')).rejects.toMatchObject({ message: 'Denied' });
    });

    it('opens modals and shows toasts', async () => {
        await openModal('/form.html');
        expect(NavigationHandler.execute).toHaveBeenCalledWith({ type: 'modal', target: '/form.html' });
        const listener = vi.fn();
        const off = EventBus.on('toast:show', listener);
        showToast('Hello', 'info');
        off();
        expect(listener).toHaveBeenCalledWith({ message: 'Hello', variant: 'info' });
    });

    it('asks for confirmations through a custom action', async () => {
        vi.mocked(NavigationHandler.execute).mockImplementation(async (action: unknown) => {
            await customActionHandlers.get(CONFIRM_ACTION_TYPE)?.(action as { payload?: unknown });
        });
        await expect(confirmAction({ message: 'Sure?' })).resolves.toBe(true);
        const action = vi.mocked(NavigationHandler.execute).mock.calls[0][0] as Record<string, unknown>;
        expect(action).toMatchObject({ type: 'custom', customType: CONFIRM_ACTION_TYPE, confirm: { message: 'Sure?', variant: 'danger' } });

        vi.mocked(NavigationHandler.execute).mockResolvedValue(undefined);
        await expect(confirmAction({ message: 'Sure?' })).resolves.toBe(false);

        await showAlert('Not allowed', 'Error');
        expect(vi.mocked(NavigationHandler.execute).mock.calls.at(-1)?.[0]).toMatchObject({
            confirm: { alert: true, message: 'Not allowed', title: 'Error' },
        });
    });

});
