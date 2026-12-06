import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  buildThemeTokenVariables,
  buildThemeBaseVariables,
  buildThemeUtilityExtension,
  collectThemeColorValues,
  isObjectRecord,
  normalizeColorToHslChannelTriplet,
  toKebabCase,
  type ThemeRecord,
} from './tools/theme-token-vars.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Match the Rspack entry scope. Scanning every page mixes sibling utilities
// into this frame; scanning dist recursively feeds stale CSS back into builds.
const normalizePageId = (value: string | undefined) => (value || '')
  .trim()
  .replace(/^\/+|\/+$/g, '')
  .replace(/\//g, '-')
  .replace(/[^A-Za-z0-9_-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase();
const buildTargetPage = normalizePageId(process.env.IRISE_BUILD_PAGE);
const isSharedBundleBuild = process.env.IRISE_BUILD_SHARED === '1';
const sourceExtensions = '{ts,tsx,js,jsx,html,json}';
const commonContentFiles = [
  `./src/*.${sourceExtensions}`,
  `./src/!(pages)/**/*.${sourceExtensions}`,
  '../components/**/*.{ts,tsx,js,jsx}',
];
const pageContentFiles = (() => {
  if (isSharedBundleBuild) return [];
  if (!buildTargetPage) return [`./src/pages/**/*.${sourceExtensions}`];
  const pagesDir = path.resolve(__dirname, 'src/pages');
  if (!fs.existsSync(pagesDir)) return [];
  // Rspack normalizes IDs, not filesystem paths, and chooses the first matching
  // entry. Preserve that mapping for mixed-case names, spaces, and flat pages.
  // Tailwind normalizes backslashes to '/', so use literal character classes
  // instead of backslash escapes for names such as "Cities [US]".
  const escapeGlob = (value: string) => value.replace(/[()[\]{}*?+@]/g, char => `[${char}]`);
  for (const entry of fs.readdirSync(pagesDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.page.tsx')) {
      if (normalizePageId(entry.name.replace(/\.page\.tsx$/, '')) === buildTargetPage) {
        return [`./src/pages/${escapeGlob(entry.name)}`];
      }
    } else if (entry.isDirectory() && normalizePageId(entry.name) === buildTargetPage) {
      const hasEntry = ['entry.page.tsx', 'index.page.tsx'].some(name => {
        const candidate = path.join(pagesDir, entry.name, name);
        return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
      });
      if (hasEntry) return [`./src/pages/${escapeGlob(entry.name)}/**/*.${sourceExtensions}`];
    }
  }
  return [];
})();

const mergeThemeRecords = (
  base: ThemeRecord,
  override: ThemeRecord
): ThemeRecord => {
  const result: ThemeRecord = { ...base };
  for (const [key, overrideValue] of Object.entries(override)) {
    const baseValue = result[key];
    if (isObjectRecord(baseValue) && isObjectRecord(overrideValue)) {
      result[key] = mergeThemeRecords(baseValue, overrideValue);
      continue;
    }
    result[key] = overrideValue;
  }
  return result;
};

const buildBareThemeVariables = buildThemeBaseVariables;

const extractCssVariables = (value: unknown): Record<string, string> => {
  if (!isObjectRecord(value)) return {};
  const variables: Record<string, string> = {};
  for (const [name, raw] of Object.entries(value)) {
    if (name.startsWith('--') && typeof raw === 'string') {
      variables[name] = raw;
    }
  }
  return variables;
};

type ResolvedThemeVariables = {
  schema: string;
  source_sha256: string;
  root: Record<string, string>;
  themes: Record<string, Record<string, string>>;
};

const loadResolvedThemeVariables = (
  rawThemeText: string
): ResolvedThemeVariables | null => {
  const artifactPath = path.resolve(__dirname, '.irise/theme-css-variables.json');
  if (!fs.existsSync(artifactPath)) return null;
  try {
    const payload = JSON.parse(fs.readFileSync(artifactPath, 'utf-8')) as unknown;
    if (!isObjectRecord(payload)) return null;
    const expectedHash = crypto.createHash('sha256').update(rawThemeText).digest('hex');
    if (
      payload.schema !== 'irise.theme-css-variables.v1' ||
      payload.source_sha256 !== expectedHash ||
      !isObjectRecord(payload.root) ||
      !isObjectRecord(payload.themes)
    ) return null;
    const themes: Record<string, Record<string, string>> = {};
    for (const [name, variables] of Object.entries(payload.themes)) {
      if (isObjectRecord(variables)) themes[name] = extractCssVariables(variables);
    }
    return {
      schema: payload.schema,
      source_sha256: payload.source_sha256,
      root: extractCssVariables(payload.root),
      themes,
    };
  } catch {
    return null;
  }
};

const normalizeTailwindThemeExtend = (value: ThemeRecord): ThemeRecord => {
  const {
    meta: _ignoredMeta,
    cssVariables: _ignoredCssVariables,
    ...rest
  } = value;
  const normalized: ThemeRecord = { ...rest, ...buildThemeUtilityExtension(value) };
  if (
    isObjectRecord(normalized.radius) &&
    !isObjectRecord(normalized.borderRadius)
  ) {
    normalized.borderRadius = normalized.radius;
  }
  if (
    isObjectRecord(normalized.shadows) &&
    !isObjectRecord(normalized.boxShadow)
  ) {
    normalized.boxShadow = normalized.shadows;
  }
  normalized.colors = mapThemeColorsToHslTokens(collectThemeColorValues(value));
  return normalized;
};

function buildColorTokenName(pathParts: string[]): string {
  const normalizedParts = [...pathParts];
  const lastPart = normalizedParts[normalizedParts.length - 1];
  if (lastPart && lastPart.toLowerCase() === 'default') {
    normalizedParts.pop();
  }
  const tokenName = normalizedParts.join('-');
  return toKebabCase(tokenName || 'default');
}

export function mapThemeColorsToHslTokens(
  colors: Record<string, unknown>,
  pathParts: string[] = []
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(colors)) {
    const nextPath = [...pathParts, key];
    if (typeof value === 'string') {
      if (value.includes('var(')) {
        // Preserve live aliases, including their changing alpha. Mixing with
        // transparent scales the current color's alpha for /opacity utilities.
        mapped[key] = `color-mix(in srgb, ${value} calc(<alpha-value> * 100%), transparent)`;
      } else if (normalizeColorToHslChannelTriplet(value)) {
        const tokenName = buildColorTokenName(nextPath);
        // Utility opacity scales the theme's own alpha; the default 1 preserves it.
        mapped[key] = `hsl(var(--color-${tokenName}) / calc(var(--color-${tokenName}-alpha, 1) * <alpha-value>))`;
      } else {
        mapped[key] = value;
      }
      continue;
    }
    if (isObjectRecord(value)) {
      mapped[key] = mapThemeColorsToHslTokens(value, nextPath);
      continue;
    }
    mapped[key] = value;
  }
  return mapped;
}

const themePath = path.resolve(__dirname, 'delivery/artifacts/theme.json');
let themeExtend: ThemeRecord = {};
let defaultThemeSource: ThemeRecord = {};
let discoveredThemeNames: string[] = [];
let defaultThemeName: string | null = null;
const themesByName = new Map<string, ThemeRecord>();
let resolvedThemeVariables: ResolvedThemeVariables | null = null;

try {
  if (fs.existsSync(themePath)) {
    const rawThemeText = fs.readFileSync(themePath, 'utf-8');
    const rawTheme = JSON.parse(rawThemeText) as ThemeRecord;
    resolvedThemeVariables = loadResolvedThemeVariables(rawThemeText);
    const meta = isObjectRecord(rawTheme.meta) ? rawTheme.meta : {};
    const configuredThemeNames = Array.isArray(meta.themes)
      ? meta.themes.filter(
          (entry): entry is string =>
            typeof entry === 'string' && entry.trim().length > 0
        )
      : [];

    const candidateNames = configuredThemeNames;

    discoveredThemeNames = Array.from(
      new Set(candidateNames.filter((name) => isObjectRecord(rawTheme[name])))
    );

    const sharedTheme = isObjectRecord(rawTheme.shared) ? rawTheme.shared : {};
    for (const themeName of discoveredThemeNames) {
      const specificTheme = rawTheme[themeName];
      if (!isObjectRecord(specificTheme)) continue;
      themesByName.set(
        themeName,
        mergeThemeRecords(sharedTheme, specificTheme)
      );
    }

    if (themesByName.size > 0) {
      const configuredDefault =
        typeof meta.defaultTheme === 'string' &&
        themesByName.has(meta.defaultTheme)
          ? meta.defaultTheme
          : null;
      defaultThemeName = configuredDefault ?? discoveredThemeNames[0] ?? null;
      if (defaultThemeName) {
        const defaultTheme = themesByName.get(defaultThemeName);
        if (defaultTheme) {
          defaultThemeSource = defaultTheme;
          themeExtend = normalizeTailwindThemeExtend(defaultTheme);
        }
      }
    } else {
      defaultThemeSource = rawTheme;
      themeExtend = normalizeTailwindThemeExtend(rawTheme);
    }
  }
} catch {
  // Use empty theme extension when parsing fails.
}

/** @type {import('tailwindcss').Config} */
export default {
  content: {
    relative: true,
    files: [
      ...commonContentFiles,
      ...pageContentFiles,
      '!./src/**/node_modules/**',
      '!./src/**/dist/**',
      '!./src/**/.irise/**',
      '!../components/**/node_modules/**',
      '!../components/**/dist/**',
      '!../components/**/.irise/**',
    ],
  },
  theme: {
    extend: themeExtend,
  },
  plugins: [
    function ({
      addBase,
    }: {
      addBase: (styles: Record<string, Record<string, string>>) => void;
    }) {
      if (themesByName.size > 0 && defaultThemeName) {
        const baseStyles: Record<string, Record<string, string>> = {};
        for (const [themeName, themeSource] of themesByName.entries()) {
          const safeThemeVars = resolvedThemeVariables?.themes?.[themeName] ?? {};
          const themeBareVars = buildBareThemeVariables(themeSource, safeThemeVars);
          const themeTokenVars = buildThemeTokenVariables(themeSource);
          const mergedVars = {
            ...themeBareVars,
            ...themeTokenVars,
          };
          if (Object.keys(mergedVars).length === 0) continue;

          const selector = `[data-theme="${themeName.replace(/"/g, '\\"')}"]`;
          baseStyles[selector] = mergedVars;
          if (themeName === defaultThemeName) {
            baseStyles[':root'] = mergedVars;
          }
        }
        if (Object.keys(baseStyles).length > 0) {
          addBase(baseStyles);
        }
        return;
      }

      const singleThemeSource = defaultThemeSource;
      const root = buildThemeTokenVariables(singleThemeSource);
      const bareVars = buildBareThemeVariables(
        singleThemeSource,
        resolvedThemeVariables?.root ?? {}
      );

      const mergedRoot = {
        ...bareVars,
        ...root,
      };
      if (Object.keys(mergedRoot).length > 0) {
        addBase({ ':root': mergedRoot });
      }
    },
  ],
};
