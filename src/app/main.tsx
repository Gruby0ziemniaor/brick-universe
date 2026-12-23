import '@fontsource-variable/inter';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { settleIn } from './claudepage.ts';
import { choose, lang, setLanguage } from './i18n/i18n.ts';
import { app, boot, readSettings } from './studio.ts';
import { useStore } from './store.ts';
import './theme.css';

/** another language draws everything anew; the open model stays as it is */
function Root() {
  const want = choose(useStore(app, s => s.settings.language));
  const [now, setNow] = useState(lang);
  useEffect(() => {
    if (want !== now) void setLanguage(want).then(() => setNow(want));
  }, [want, now]);
  return <App key={now} />;
}
settleIn();
// a slow disk must not hold up the first picture
await Promise.race([readSettings(), new Promise(r => setTimeout(r, 1500))]);
await setLanguage(choose(app.state.settings.language)).catch(e => console.error(e));
void boot();
createRoot(document.getElementById('root')!).render(<Root />);
