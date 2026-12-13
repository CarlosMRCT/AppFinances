import { useCallback, useSyncExternalStore } from 'react';

/**
 * Tema do app. "system" segue o celular ou o computador; claro e escuro forçam.
 * A escolha fica no navegador (cada aparelho tem a sua), em localStorage.
 * O index.html aplica o tema antes do primeiro desenho com a mesma regra.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'tema';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

function apply() {
  const preference = readPreference();
  const dark = preference === 'dark' || (preference === 'system' && window.matchMedia(DARK_QUERY).matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  // Barra do navegador no celular com a cor do fundo do tema.
  const paper = getComputedStyle(root).getPropertyValue('--color-paper').trim();
  if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
}

/** Chamado uma vez em main.tsx: aplica o tema e acompanha a troca do tema do aparelho. */
export function startTheme() {
  apply();
  window.matchMedia(DARK_QUERY).addEventListener('change', apply);
  // Outra aba mudou a escolha.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    apply();
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Escolha atual e como trocar. Usado em Ajustes. */
export function useTheme(): [ThemePreference, (next: ThemePreference) => void] {
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'system' as const);
  const setPreference = useCallback((next: ThemePreference) => {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
    apply();
    listeners.forEach((listener) => listener());
  }, []);
  return [preference, setPreference];
}
