// Ajustes de cera, guardados en el propio móvil (AsyncStorage). Nada sale del dispositivo.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

import { DEFAULT_FILTER_STATE, FilterId, FilterState } from '@/filters/filters';

const STORAGE_KEY = 'cera.settings.v1';

export interface Settings {
  filters: FilterState;
}

const DEFAULT_SETTINGS: Settings = { filters: DEFAULT_FILTER_STATE };

interface SettingsContextValue {
  settings: Settings;
  loaded: boolean;
  setFilter: (id: FilterId, enabled: boolean) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Settings>;
        // Mezcla con los valores por defecto: así un filtro nuevo empieza activado.
        setSettings({ filters: { ...DEFAULT_FILTER_STATE, ...saved.filters } });
      })
      .catch((e) => console.warn('cera: no se pudieron leer los ajustes', e))
      .finally(() => setLoaded(true));
  }, []);

  const setFilter = useCallback((id: FilterId, enabled: boolean) => {
    setSettings((prev) => {
      const next = { ...prev, filters: { ...prev.filters, [id]: enabled } };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((e) =>
        console.warn('cera: no se pudieron guardar los ajustes', e),
      );
      return next;
    });
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loaded, setFilter }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings debe usarse dentro de SettingsProvider');
  return ctx;
}
