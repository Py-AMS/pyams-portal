/**
 * react-dom/client shim for MyAMS extensions.
 * Resolves createRoot/hydrateRoot from the global scope (provided by the webpack host).
 */
const ReactDOMClient = window.__myams_shared__.ReactDOMClient;
export default ReactDOMClient;
export const { createRoot, hydrateRoot } = ReactDOMClient;
