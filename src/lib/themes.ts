export type ThemeId = 'paper' | 'catppuccin' | 'gruvbox' | 'nord';

export interface Theme {
  bg: string;
  fg: string;
  muted: string;
  sub: string;
  line: string;
  accent: string;
  glow: string;
  glowSoft: string;
  chrome: string;
  tab: string;
  tabActive: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  paper: {
    bg: '#fafaf7',
    fg: '#1a1a1a',
    muted: '#8a8a82',
    sub: '#6a6a62',
    line: '#c8c6bd',
    accent: '#c96442',
    glow: '#c96442',
    glowSoft: 'rgba(201,100,66,0.20)',
    chrome: '#ece9e0',
    tab: '#ece9e0',
    tabActive: '#fafaf7',
  },
  catppuccin: {
    bg: '#1e1e2e',
    fg: '#cdd6f4',
    muted: '#6c7086',
    sub: '#a6adc8',
    line: '#45475a',
    accent: '#cba6f7',
    glow: '#cba6f7',
    glowSoft: 'rgba(203,166,247,0.25)',
    chrome: '#181825',
    tab: '#181825',
    tabActive: '#313244',
  },
  gruvbox: {
    bg: '#282828',
    fg: '#ebdbb2',
    muted: '#928374',
    sub: '#bdae93',
    line: '#504945',
    accent: '#fabd2f',
    glow: '#fabd2f',
    glowSoft: 'rgba(250,189,47,0.22)',
    chrome: '#1d2021',
    tab: '#1d2021',
    tabActive: '#3c3836',
  },
  nord: {
    bg: '#2e3440',
    fg: '#d8dee9',
    muted: '#616e88',
    sub: '#81a1c1',
    line: '#4c566a',
    accent: '#88c0d0',
    glow: '#88c0d0',
    glowSoft: 'rgba(136,192,208,0.22)',
    chrome: '#3b4252',
    tab: '#434c5e',
    tabActive: '#4c566a',
  },
};

export const THEME_ORDER: ThemeId[] = ['paper', 'catppuccin', 'gruvbox', 'nord'];