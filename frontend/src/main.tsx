import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { MashupProvider } from './context';
import { validateEnv } from './utils/validateEnv';
import './styles/reset.css';
import './styles/design-tokens.css';
import './styles/utilities.css';
import './styles/components.css';
import './index.css';

// Validate environment variables on startup
try {
  validateEnv();
  console.log('✓ Environment variables validated successfully');
} catch (error) {
  console.error('✗ Environment validation failed:');
  console.error((error as Error).message);
  const rootEl = document.getElementById('root');
  if (rootEl) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'padding: 20px; color: #f87171; font-family: monospace;';
    const heading = document.createElement('h2');
    heading.textContent = 'Environment Configuration Error';
    const pre = document.createElement('pre');
    pre.textContent = (error as Error).message;
    wrapper.appendChild(heading);
    wrapper.appendChild(pre);
    rootEl.replaceChildren(wrapper);
  }
  throw error;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MashupProvider>
      <App />
    </MashupProvider>
  </React.StrictMode>
);
