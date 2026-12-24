import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// foliate-js's internal paginator ResizeObservers mutate layout synchronously during
// reflow, which can emit Chromium's benign ResizeObserver loop notification.
const BENIGN_RO_MESSAGES = new Set([
  'ResizeObserver loop completed with undelivered notifications.',
  'ResizeObserver loop limit exceeded',
]);
window.addEventListener(
  'error',
  (event) => {
    if (BENIGN_RO_MESSAGES.has(event.message)) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  },
  true
);

createRoot(document.getElementById('root')!).render(<App />);
