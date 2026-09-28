/**
 * Entry point of the pyams_portal extension.
 *
 * Registers the PyAMS portal components in the MyAMS `ComponentRegistry`, and
 * injects the extension translations into the shared i18next instance.
 *
 * The server references a component through `@ui_config(component='…')` and
 * passes it its JSON configuration, e.g.:
 * `{ "component": "pyams_portal.<name>", "props": { … } }`
 *
 * To add a component:
 * 1. create it in `package/components/<name>/` and export it from `package/components/index.ts`;
 * 2. register it below with `ComponentRegistry.register('pyams_portal.<name>', …, EXTENSION_NAME, '…')`;
 * 3. expose it in `vite.config.ts` (`exposes: { './<Name>': './package/components/<name>/<Name>' }`).
 */

import { ComponentRegistry } from '@myams/core/all';

import { BootstrapDevicesField, PortalPage } from './components';
import { registerTranslations } from './i18n';

/** Languages shipped with this extension (mirrors the MyAMS core list). */
export const SUPPORTED_LANGUAGES = ['en', 'fr', 'es', 'de', 'zh', 'hi', 'ar', 'pt'] as const;

/** Name of the extension, used as the `source` of the registered components. */
export const EXTENSION_NAME = '@pyams/portal';

// Register translations as soon as the extension loads
registerTranslations();

ComponentRegistry.register(
    'pyams_portal.page',
    PortalPage as never,
    EXTENSION_NAME,
    'Portal template layout editor (rows, slots and portlets)'
);

ComponentRegistry.register(
    'form.bootstrap-devices',
    BootstrapDevicesField as never,
    EXTENSION_NAME,
    'Bootstrap devices visibility field (one switch per device)'
);

export { BootstrapDevicesField, PortalPage, registerTranslations };
export { DEFAULT_RELOAD_EVENT, DEVICES, DEVICE_ICONS, normalizeDevices, parsePortletPreview } from './components';
export type { BootstrapDevicesFieldProps } from './components';
export type * from './types/portal';
