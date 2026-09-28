/**
 * Full shim for @myams/core — resolved from window.__myams_shared__ provided by the host.
 *
 * This file is used by extensions (internal or external to MyAMS) to access
 * all core components and systems without rebundling them.
 *
 * Usage in the extension's vite.config.ts:
 *   { find: /^@myams\/core$/, replacement: '/path/to/myams-core-shim.mjs' }
 * (note: this shim must be aliased on a subpath, not on the exact '@myams/core'
 *  which is externalized by rollup — see documentation)
 */
const shared = window.__myams_shared__;

// ─── React & librairies ───────────────────────────────────────────────────────
export const React = shared.React;
export const ReactDOM = shared.ReactDOM;
export const ReactDOMClient = shared.ReactDOMClient;
export const ReactI18next = shared.ReactI18next;
export const i18next = shared.i18next;

// ─── Systems ──────────────────────────────────────────────────────────────────
export const EventBus = shared.EventBus;
export const ApiClient = shared.ApiClient;
export const ConfigLoader = shared.ConfigLoader;
export const ThemeManager = shared.ThemeManager;
export const DynamicRenderer = shared.DynamicRenderer;
export const ComponentRegistry = shared.ComponentRegistry;
export const ExtensionLoader = shared.ExtensionLoader;
export const NavigationHandler = shared.NavigationHandler;
export const registerComponent = shared.registerComponent;
export const AuthManager = shared.AuthManager;
export const CustomActionRegistry = shared.CustomActionRegistry;

// ─── API response protocol (@myams.* fields) ─────────────────────────────────
export const processMyAmsResponse = shared.processMyAmsResponse;
export const getMyAmsMessage = shared.getMyAmsMessage;
export const statusToVariant = shared.statusToVariant;

// ─── Hooks ────────────────────────────────────────────────────────────────────
export const useImageReload = shared.useImageReload;
export const useAuthenticatedSrc = shared.useAuthenticatedSrc;

// ─── Common components ────────────────────────────────────────────────────────
export const Alert = shared.Alert;
export const Button = shared.Button;
export const ButtonGroup = shared.ButtonGroup;
export const Card = shared.Card;
export const Div = shared.Div;
export const DropdownMenu = shared.DropdownMenu;
export const DropdownOption = shared.DropdownOption;
export const DropdownDivider = shared.DropdownDivider;
export const Frame = shared.Frame;
export const Heading = shared.Heading;
export const HTML = shared.HTML;
export const Icon = shared.Icon;
export const renderIconToHtml = shared.renderIconToHtml;
export const getRenderedIconHtml = shared.getRenderedIconHtml;
export const Image = shared.Image;
export const Loading = shared.Loading;
export const Text = shared.Text;
export const Tooltip = shared.Tooltip;

// ─── Form components ──────────────────────────────────────────────────────────
export const DynamicForm = shared.DynamicForm;
export const FormContent = shared.FormContent;
export const FormField = shared.FormField;
export const FormFieldset = shared.FormFieldset;
export const FormTabs = shared.FormTabs;
export const validateField = shared.validateField;
export const validateForm = shared.validateForm;
// Form fields
export const CheckboxField = shared.CheckboxField;
export const DateOnlyField = shared.DateOnlyField;
export const DateTimeField = shared.DateTimeField;
export const EmailField = shared.EmailField;
export const FileField = shared.FileField;
export const FloatField = shared.FloatField;
export const I18nField = shared.I18nField;
export const NumberField = shared.NumberField;
export const PasswordField = shared.PasswordField;
export const PhoneField = shared.PhoneField;
export const RadioField = shared.RadioField;
export const SelectField = shared.SelectField;
export const TextareaField = shared.TextareaField;
export const TextField = shared.TextField;
export const TimeOnlyField = shared.TimeOnlyField;
export const UrlField = shared.UrlField;

// ─── Layout components ────────────────────────────────────────────────────────
export const ContentContainer = shared.ContentContainer;
export const ModalContainer = shared.ModalContainer;
export const ToastContainer = shared.ToastContainer;
export const LoginModal = shared.LoginModal;
export const ConfirmContainer = shared.ConfirmContainer;
