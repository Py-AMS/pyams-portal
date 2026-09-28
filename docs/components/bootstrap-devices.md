# `form.bootstrap-devices` — Bootstrap devices visibility field

> A single form field displaying, on one line, a switch for each Bootstrap device (`xs` to `xl`),
> used to choose the devices on which an element (typically a portlet) is displayed.

|              |                                                                  |
|--------------|------------------------------------------------------------------|
| Registry key | `form.bootstrap-devices`                                         |
| Source       | `package/components/bootstrap-devices/BootstrapDevicesField.tsx` |
| Category     | Form field (extension)                                           |
| Package      | `@pyams/portal`                                                  |
| Exposed as   | `./BootstrapDevicesField` (Module Federation)                    |

## Description

The field is rendered by the core `FormField` inside a `FieldRow` (label, help icon, errors); the
component renders a `form-control` holding one Bootstrap switch per device, labelled by the device
icon (the long device name is displayed as tooltip and used as accessible label).

Its value is a mapping `{ xs, sm, md, lg, xl }` of booleans; a missing device is considered as
**visible**. When the field has no value, `defaultValue` is used.

## Submission

The component exposes a static `getSubmittedValues` serializer, matching the PyAMS
`BootstrapDevicesBooleanWidget` wire format:

| Input | Value | Submitted |
| --- | --- | --- |
| `{name}-empty-marker` | `1` | Always |
| `{name}-{device}` (e.g. `form.widgets.devices_visibility-md`) | `on` | Only for selected devices |

## Styling

The container has the `form-control bootstrap-devices` classes (`is-invalid` on error); each
switch is a `form-check form-switch form-check-inline`, its input carrying a `data-device` attribute.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | `string` | — | Field name, used as prefix of the submitted inputs. |
| `value` | `Partial<Record<Device, boolean>>` | — | Current value. |
| `defaultValue` | `Partial<Record<Device, boolean>>` | — | Value used when `value` is not set. |
| `disabled` / `readOnly` | `boolean` | `false` | Disables every switch. |
| `inputClassName` | `string` | — | Additional CSS class of the container. |

## JSON configuration

```json
{
  "type": "form.bootstrap-devices",
  "name": "form.widgets.devices_visibility",
  "label": "Devices visibility",
  "defaultValue": { "xs": true, "sm": true, "md": true, "lg": true, "xl": true },
  "props": { "description": "You can specify devices on which this portlet will be displayed" }
}
```

## i18n

`portal.devices.{device}Long` (tooltips and accessible labels).
