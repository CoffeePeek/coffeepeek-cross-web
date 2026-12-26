
import React from 'react';
import ReactDOM from 'react-dom/client';
import './src/index.css';
import App from './src/App';
import { readAttributionMarker } from './src/lib/attribution';
import { setPublicBrowsing } from './src/api/core/webAccessMode';

setPublicBrowsing(true);
readAttributionMarker();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Static routes ship as rendered HTML in the default dark theme (scripts/prerender-home.mjs).
const prerendered = rootElement.hasAttribute('data-prerendered');
const hydrate = prerendered && document.documentElement.dataset.theme !== 'light';
if (prerendered) {
  rootElement.removeAttribute('data-prerendered');
  document.getElementById('app-startup')?.remove();
}

const app = (
  <React.StrictMode>
    <App prerendered={hydrate} />
  </React.StrictMode>
);
if (hydrate) ReactDOM.hydrateRoot(rootElement, app);
else ReactDOM.createRoot(rootElement).render(app);
