
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/ui';
import './index.css';
import { startPwa } from './lib/pwa';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

/** Without this, a screen that fails to load (offline on the first visit, or mid-update) leaves a blank page. */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center text-slate-800">
        <h1 className="text-xl font-semibold">This screen didn't load</h1>
        <p className="text-slate-600">Check your connection and reload. Everything you saved is still on this device.</p>
        <button onClick={() => location.reload()} className="h-12 px-5 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700">Reload</button>
      </main>
    );
  }
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <App />
      </ToastProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

// Offline app shell, the update prompt and the install card (the service worker registers in production only).
startPwa();
