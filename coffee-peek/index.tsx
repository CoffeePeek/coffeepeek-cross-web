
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

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
