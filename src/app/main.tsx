import '@fontsource-variable/inter';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { settleIn } from './claudepage.ts';
import { boot } from './studio.ts';
import './theme.css';
settleIn();
void boot();
createRoot(document.getElementById('root')!).render(<App />);
