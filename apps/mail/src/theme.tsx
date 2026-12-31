import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark' | 'system';
const storageKey = 'yesode-mail-theme';

function currentTheme(): Theme {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'dark' || saved === 'system') return saved;
  } catch { /* preferences are optional */ }
  return 'light';
}

export function ThemeSelect() {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    function apply() {
      document.documentElement.dataset.theme = theme === 'dark' || (theme === 'system' && media.matches) ? 'dark' : 'light';
    }
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  return <label className="mail-theme">
    Tema
    <select value={theme} onChange={event => {
      const value = event.target.value as Theme;
      setTheme(value);
      try { localStorage.setItem(storageKey, value); } catch { /* preferences are optional */ }
    }}>
      <option value="light">Claro</option>
      <option value="dark">Escuro</option>
      <option value="system">Sistema</option>
    </select>
  </label>;
}
