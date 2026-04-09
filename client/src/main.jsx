// React's StrictMode is a development tool that helps highlight potential problems
// in the application - it intentionally double-invokes certain functions to detect
// side effects, and warns about deprecated API usage. It has no effect in production.
import { StrictMode } from 'react'
// createRoot is React 18's new rendering API, replacing the older ReactDOM.render().
// It enables concurrent rendering features, improving responsiveness and performance.
import { createRoot } from 'react-dom/client'
// Global stylesheet - applies base styles, the dark low-contrast background,
// and typography choices that support the calm UX design principles
// discussed in the dissertation (Seppälä et al., 2020; Chen and Zhang, 2026)
import './index.css'
// The root App component - this is the top-level component that contains
// the entire study organiser UI, including the input area, tier buttons,
// character counter and explanation display panel
import App from './App.jsx'
// Mount the React application into the HTML element with id="root" (defined in index.html).
// createRoot().render() replaces the older ReactDOM.render() and is required for
// React 18 features. Wrapping App in StrictMode helps catch issues early during development.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
