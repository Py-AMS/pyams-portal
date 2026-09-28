/**
 * BootstrapDevicesField — form field selecting, for each Bootstrap device (`xs` to `xl`),
 * whether an element (typically a portlet) is displayed.
 *
 * Registered in the ComponentRegistry under the `form.bootstrap-devices` key.
 * Value: `{ xs: boolean, sm: boolean, md: boolean, lg: boolean, xl: boolean }`; a missing
 * device is considered as visible.
 *
 * The field is rendered inside a core `FieldRow` (main label and errors); this component
 * renders a single line holding one switch per device, labelled by the device icon.
 *
 * Submission: the component exposes a static `getSubmittedValues` method (core
 * `FieldComponentWithSubmission` convention), matching the PyAMS
 * `BootstrapDevicesBooleanWidget` wire format:
 *   {name}-empty-marker → 1 (always)
 *   {name}-{device}     → "on" (only for the selected devices)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Tooltip } from '@myams/core/all';

import type { BootstrapDevice, DevicesVisibility } from '../../types/portal';
import { registerTranslations } from '../../i18n';
import { DEVICES, DEVICE_ICONS } from '../common/devices';

// The host only evaluates the exposed module: translations must be registered here.
registerTranslations();

/** Suffix of the always-submitted empty marker input. */
export const EMPTY_MARKER_SUFFIX = '-empty-marker';

/** Value submitted for a selected device. */
export const SELECTED_VALUE = 'on';

/** Structural copy of the core `FieldSubmissionSerializer` contract. */
type BootstrapDevicesSubmissionSerializer = (
    value: unknown,
    context: { name: string; field?: { defaultValue?: unknown; props?: Record<string, unknown> } }
) => Record<string, unknown>;

export interface BootstrapDevicesFieldProps {
    name: string;
    value: DevicesVisibility | undefined;
    onChange: (value: Record<BootstrapDevice, boolean>) => void;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    error?: string[];
    aria?: Record<string, string>;
    /** Value used when the field has no value yet */
    defaultValue?: unknown;
    /** Additional CSS class of the field container */
    inputClassName?: string;
    /** Extension settings (not used by this component) */
    extensionSettings?: Record<string, unknown>;
}

type BootstrapDevicesFieldComponent = React.FC<BootstrapDevicesFieldProps> & {
    getSubmittedValues: BootstrapDevicesSubmissionSerializer;
};

function isVisibility(value: unknown): value is DevicesVisibility {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Normalizes a value into a complete devices mapping (missing devices being visible). */
export function normalizeDevices(value: unknown, fallback?: unknown): Record<BootstrapDevice, boolean> {
    const source = isVisibility(value) ? value : isVisibility(fallback) ? fallback : {};
    const result = {} as Record<BootstrapDevice, boolean>;
    for (const device of DEVICES) {
        result[device] = source[device] !== false;
    }
    return result;
}

export const BootstrapDevicesField: BootstrapDevicesFieldComponent = ({
    name,
    value,
    onChange,
    disabled = false,
    readOnly = false,
    error,
    aria,
    defaultValue,
    inputClassName,
}) => {
    const { t } = useTranslation();
    const devices = normalizeDevices(value, defaultValue);
    const hasError = error !== undefined && error.length > 0;

    const toggle = (device: BootstrapDevice, checked: boolean): void => {
        onChange({ ...devices, [device]: checked });
    };

    return (
        <div
            id={`field-${name}`}
            role="group"
            className={[
                'form-control bootstrap-devices d-flex flex-wrap align-items-center column-gap-4 row-gap-1',
                hasError && 'is-invalid',
                inputClassName,
            ].filter(Boolean).join(' ')}
            {...aria}
        >
            {DEVICES.map((device) => {
                const inputId = `field-${name}-${device}`;
                const title = t(`portal.devices.${device}Long`);
                return (
                    <Tooltip key={device} title={title} placement="top">
                        <div className="form-check form-switch form-check-inline d-inline-flex align-items-center gap-1 m-0">
                            <input
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                id={inputId}
                                name={`${name}-${device}`}
                                value={SELECTED_VALUE}
                                checked={devices[device]}
                                disabled={disabled || readOnly}
                                aria-label={title}
                                data-device={device}
                                onChange={(event) => toggle(device, event.target.checked)}
                            />
                            <label className="form-check-label" htmlFor={inputId}>
                                <Icon name={DEVICE_ICONS[device]} className="myams-icon--fw" />
                            </label>
                        </div>
                    </Tooltip>
                );
            })}
        </div>
    );
};

BootstrapDevicesField.getSubmittedValues = (value, { name, field }) => {
    const devices = normalizeDevices(value, field?.defaultValue ?? field?.props?.defaultValue);
    const result: Record<string, unknown> = { [`${name}${EMPTY_MARKER_SUFFIX}`]: 1 };
    for (const device of DEVICES) {
        if (devices[device]) {
            result[`${name}-${device}`] = SELECTED_VALUE;
        }
    }
    return result;
};

export default BootstrapDevicesField;
