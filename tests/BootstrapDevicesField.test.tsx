/**
 * Tests of the `form.bootstrap-devices` field.
 */
import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

vi.mock('i18next', () => ({ default: { addResourceBundle: vi.fn(), t: (key: string) => key } }));

import { BootstrapDevicesField, normalizeDevices } from '../package/components/bootstrap-devices/BootstrapDevicesField';

const ALL_VISIBLE = { xs: true, sm: true, md: true, lg: true, xl: true };

function switches(container: HTMLElement): HTMLInputElement[] {
    return Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
}

describe('normalizeDevices', () => {
    it('completes missing devices as visible', () => {
        expect(normalizeDevices({ sm: false })).toEqual({ ...ALL_VISIBLE, sm: false });
    });

    it('uses the fallback when there is no value', () => {
        expect(normalizeDevices(undefined, { xl: false })).toEqual({ ...ALL_VISIBLE, xl: false });
        expect(normalizeDevices(null)).toEqual(ALL_VISIBLE);
    });
});

describe('BootstrapDevicesField', () => {
    it('renders one named switch per device, on a single line', () => {
        const { container } = render(
            <BootstrapDevicesField name="form.widgets.devices" value={{ md: false }} onChange={vi.fn()} />
        );
        const group = container.querySelector('[role="group"]');
        expect(group?.className).toContain('form-control');
        const inputs = switches(container);
        expect(inputs.map((input) => input.name)).toEqual(
            ['xs', 'sm', 'md', 'lg', 'xl'].map((device) => `form.widgets.devices-${device}`)
        );
        expect(inputs.map((input) => input.value)).toEqual(['on', 'on', 'on', 'on', 'on']);
        expect(inputs.map((input) => input.checked)).toEqual([true, true, false, true, true]);
        expect(container.querySelector('[data-icon="fa6/FaMobileScreenButton"]')).not.toBeNull();
        expect(inputs[0].getAttribute('aria-label')).toBe('portal.devices.xsLong');
    });

    it('emits the whole mapping when a switch is toggled', () => {
        const onChange = vi.fn();
        const { container } = render(<BootstrapDevicesField name="devices" value={undefined} onChange={onChange} />);
        fireEvent.click(switches(container)[1]);
        expect(onChange).toHaveBeenCalledWith({ ...ALL_VISIBLE, sm: false });
    });

    it('is controlled by its value', () => {
        const Wrapper = (): React.ReactElement => {
            const [value, setValue] = useState<Record<string, boolean>>({ ...ALL_VISIBLE, lg: false });
            return <BootstrapDevicesField name="devices" value={value} onChange={setValue} />;
        };
        const { container } = render(<Wrapper />);
        const lg = switches(container)[3];
        expect(lg.checked).toBe(false);
        fireEvent.click(lg);
        expect(lg.checked).toBe(true);
    });

    it('disables the switches when disabled or read-only', () => {
        const { container, rerender } = render(
            <BootstrapDevicesField name="devices" value={undefined} onChange={vi.fn()} disabled />
        );
        expect(switches(container).every((input) => input.disabled)).toBe(true);
        rerender(<BootstrapDevicesField name="devices" value={undefined} onChange={vi.fn()} readOnly />);
        expect(switches(container).every((input) => input.disabled)).toBe(true);
    });

    it('flags the group as invalid on error', () => {
        const { container } = render(
            <BootstrapDevicesField name="devices" value={undefined} onChange={vi.fn()} error={['Error']} />
        );
        expect(container.querySelector('[role="group"]')?.className).toContain('is-invalid');
    });
});

describe('BootstrapDevicesField.getSubmittedValues', () => {
    it('submits the empty marker and the selected devices only', () => {
        expect(BootstrapDevicesField.getSubmittedValues({ xs: false, sm: true, md: false }, { name: 'dv' })).toEqual({
            'dv-empty-marker': 1,
            'dv-sm': 'on',
            'dv-lg': 'on',
            'dv-xl': 'on',
        });
    });

    it('always submits the empty marker, even when no device is selected', () => {
        const none = { xs: false, sm: false, md: false, lg: false, xl: false };
        expect(BootstrapDevicesField.getSubmittedValues(none, { name: 'dv' })).toEqual({ 'dv-empty-marker': 1 });
    });

    it('falls back to the field default value when the field has no value', () => {
        expect(BootstrapDevicesField.getSubmittedValues(undefined, {
            name: 'dv',
            field: { defaultValue: { xs: true, sm: false, md: false, lg: false, xl: false } },
        })).toEqual({ 'dv-empty-marker': 1, 'dv-xs': 'on' });
    });
});
