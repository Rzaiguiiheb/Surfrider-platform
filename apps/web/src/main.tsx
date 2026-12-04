import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import './styles.css';
import './ocean-image.css';
import './page-worlds.css';
import './polish.css';
import './crossing-room.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

createRoot(root).render(<StrictMode><App /></StrictMode>);
registerServiceWorker();
