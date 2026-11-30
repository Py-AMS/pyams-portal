/**
 * Regression tests for the Module Federation entry points.
 *
 * The host never evaluates `package/index.ts` when it resolves a component on
 * demand: it loads the container and calls `container.get('./PortalPage')`, which
 * only evaluates the **exposed** module and its imports. Every exposed module
 * must therefore register the extension translations by itself — otherwise the
 * `portal.*` keys are displayed raw (e.g. `portal.empty`) instead of the
 * localized text.
 *
 * This is checked here — and not in `PortalPage.test.tsx` — because the assertion
 * must observe the very first evaluation of the module, which happens once per
 * test file.
 */
import { describe, expect, it, vi } from 'vitest';

const { addResourceBundle } = vi.hoisted(() => ({ addResourceBundle: vi.fn() }));

vi.mock('i18next', () => ({
    default: { addResourceBundle, on: vi.fn(), emit: vi.fn(), language: 'fr', languages: ['fr', 'en'] },
}));

// Imported for its side effects only: evaluating the exposed module must be
// enough to register the translations.
//
// `package/index.ts` must NOT be imported here — not even for its
// `SUPPORTED_LANGUAGES` constant — since evaluating it registers the
// translations too, which would make this test pass whatever the exposed module
// does. The expected languages are therefore spelled out; their parity with
// `SUPPORTED_LANGUAGES` and with the locale files is covered by `i18n.test.tsx`.
import '../package/components/portal-page/PortalPage';

// Only the embedded English bundle and the active language ('fr') are loaded:
// the other languages are lazy loaders, never called while they are inactive.
const EXPECTED_LANGUAGES = ['en', 'fr'];

describe('exposed module `./PortalPage`', () => {
    it('registers the extension translations on its own evaluation', async () => {
        await vi.waitFor(() => {
            const registered = new Set(addResourceBundle.mock.calls.map((call) => call[0]));
            expect([...registered].sort()).toEqual([...EXPECTED_LANGUAGES].sort());
        });
    });

    it('registers them into the main `translation` namespace, with deep merge', () => {
        for (const call of addResourceBundle.mock.calls) {
            expect(call[1]).toBe('translation');
            expect(call[3]).toBe(true);
            expect(call[4]).toBe(true);
        }
    });
});
