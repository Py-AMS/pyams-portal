/**
 * Components of the pyams_portal extension.
 *
 * Export here every component (and its public helpers) so that it can be
 * registered by `package/index.ts`, and expose it to the MyAMS host in
 * `vite.config.ts` (`federation({ exposes })`).
 */

export { PortalPage, DEFAULT_RELOAD_EVENT } from './portal-page/PortalPage';
export { parsePortletPreview } from './portal-page/preview';
export { BootstrapDevicesField, normalizeDevices } from './bootstrap-devices/BootstrapDevicesField';
export type { BootstrapDevicesFieldProps } from './bootstrap-devices/BootstrapDevicesField';
export { DEVICES, DEVICE_ICONS } from './common/devices';
