/**
 * The exposed `./BootstrapDevicesField` module must register the extension
 * translations on its own (see `extension-entry.test.tsx`).
 */
import { describe, expect, it, vi } from 'vitest';

const { addResourceBundle } = vi.hoisted(() => ({ addResourceBundle: vi.fn() }));

vi.mock('i18next', () => ({ default: { addResourceBundle } }));

import '../package/components/bootstrap-devices/BootstrapDevicesField';

describe('exposed module `./BootstrapDevicesField`', () => {
    it('registers the extension translations on its own evaluation', () => {
        const registered = new Set(addResourceBundle.mock.calls.map((call) => call[0]));
        for (const language of ['en', 'fr', 'es', 'de', 'zh', 'hi', 'ar', 'pt']) {
            expect(registered.has(language), `language "${language}"`).toBe(true);
        }
    });
});
