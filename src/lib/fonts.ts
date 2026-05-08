import { invoke } from '@tauri-apps/api/core';

export type FontEntry = { family: string };

export type FontSettings = {
  ui: string;
  editor: string;
  preview: string;
  terminal: string;
};

export const DEFAULT_FONTS: FontSettings = {
  ui: 'Inter',
  editor: 'JetBrains Mono',
  preview: 'Inter',
  terminal: 'JetBrains Mono',
};

export const MONOSPACE_HINTS = new Set([
  'mono', 'code', 'console', 'typewriter', 'terminal',
  'jetbrains', 'fira', 'source code', 'cascadia',
  'hack', 'inconsolata', 'dejavu sans mono', 'liberation mono',
  'ubuntu mono', 'menlo', 'monaco', 'courier', 'droid sans mono',
  'noto mono', 'pt mono', 'roboto mono', 'space mono',
  'share tech mono', 'anonymous pro',
]);

export function isMonospace(name: string): boolean {
  const lower = name.toLowerCase();
  return MONOSPACE_HINTS.has(lower) || MONOSPACE_HINTS.has(lower.replace(/[-_]/g, ' '));
}

export async function listFonts(): Promise<FontEntry[]> {
  try {
    return await invoke<FontEntry[]>('list_fonts');
  } catch {
    // Fallback: return safe defaults if Tauri call fails
    return [
      { family: 'Inter' },
      { family: 'JetBrains Mono' },
      { family: 'Fira Code' },
      { family: 'Roboto' },
      { family: 'Source Code Pro' },
      { family: 'Cascadia Code' },
      { family: 'Hack' },
      { family: 'Monaco' },
      { family: 'Menlo' },
      { family: 'Consolas' },
      { family: 'DejaVu Sans Mono' },
      { family: 'Ubuntu Mono' },
    ];
  }
}
