import { Component, ErrorInfo, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SonicLyric Studio UI Error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="h-screen w-screen bg-[#0b0d12] text-zinc-100 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md p-5 rounded-xl border border-red-500/40 bg-red-950/20 space-y-2">
            <h2 className="text-sm font-semibold text-red-300">Something went wrong</h2>
            <p className="text-xs text-zinc-300 font-mono break-all">{this.state.error.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-2 px-4 py-1.5 rounded bg-violet-600 text-xs font-medium text-white"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
