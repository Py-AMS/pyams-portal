/**
 * Bootstrap devices shared definitions.
 */

import type { BootstrapDevice } from '../../types/portal';

/** Bootstrap devices, from the smallest to the largest. */
export const DEVICES: readonly BootstrapDevice[] = ['xs', 'sm', 'md', 'lg', 'xl'];

/** Icons of the Bootstrap devices. */
export const DEVICE_ICONS: Record<BootstrapDevice, string> = {
    xs: 'fa6/FaMobileScreenButton',
    sm: 'fa6/FaTabletScreenButton',
    md: 'fa6/FaDesktop',
    lg: 'fa6/FaTv',
    xl: 'fa6/FaSolarPanel',
};
