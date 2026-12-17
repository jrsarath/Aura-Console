import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemePreference = 'light' | 'dark';
export type DensityPreference = 'comfortable' | 'compact';

const THEME_STORAGE_KEY = 'aura_ui_theme';
const DENSITY_STORAGE_KEY = 'aura_ui_density';

interface ThemeContextValue {
  theme: ThemePreference;
  toggleTheme: () => void;
  density: DensityPreference;
  toggleDensity: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'light';
}

function readInitialDensity(): DensityPreference {
  if (typeof window === 'undefined') return 'comfortable';
  try {
    const stored = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (stored === 'compact' || stored === 'comfortable') return stored;
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'comfortable';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemePreference>(readInitialTheme);
  const [density, setDensity] = useState<DensityPreference>(readInitialDensity);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = density;
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // Ignore storage access errors
    }
  }, [density]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  const toggleDensity = () =>
    setDensity((prev) => (prev === 'compact' ? 'comfortable' : 'compact'));

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, density, toggleDensity }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
