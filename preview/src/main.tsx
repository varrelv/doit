// Test switch for the fallback: ?glass=off makes WebGL2 unavailable before any glass mounts.
if (new URLSearchParams(location.search).get('glass') === 'off') {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    if (type === 'webgl2') return null;
    return (get as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
  } as typeof get;
}

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
