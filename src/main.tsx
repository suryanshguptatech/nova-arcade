import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { printDeveloperSignature } from './developer';
import './index.css';

// The artist signs the canvas before anyone looks at it (open F12 to see it).
printDeveloperSignature();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
