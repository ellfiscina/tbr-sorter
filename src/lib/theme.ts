export const colors = {
  primary: {
    main: '#006466',
    light: '#0b525b',
    dark: '#144552',
  },
  accent: {
    main: '#212f45',
    light: '#1b3a4b',
    dark: '#272640',
  },
  coral: {
    main: '#4d194d',
    light: '#3e1f47',
    dark: '#312244',
  },
  cream: '#eef2f3',
  blush: '#d3dee1',
  error: {
    main: '#d32f2f',
    light: '#ef5350',
    dark: '#c62828',
  },
  warning: {
    main: '#ed6c02',
    light: '#ff9800',
    dark: '#e65100',
  },
  success: {
    main: '#2e7d32',
    light: '#4caf50',
    dark: '#1b5e20',
  },
  info: {
    main: '#0288d1',
    light: '#03a9f4',
    dark: '#01579b',
  },
} as const

export type ColorName = keyof typeof colors