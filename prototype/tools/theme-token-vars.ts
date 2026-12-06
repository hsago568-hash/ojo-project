import { parseColor } from 'tailwindcss/lib/util/color';

export type ThemeRecord = Record<string, unknown>;

export const isObjectRecord = (value: unknown): value is ThemeRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function toKebabCase(value: string): string {
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

const CSS_VARIABLE_OBJECT_KEYS = new Set([
  'cssVariables', 'css_variables', 'css-variables', 'cssVars', 'css_vars', 'css-vars',
]);
const CSS_SECTIONS = new Set([
  'colors', 'colour', 'colours', 'structural', 'semantic', 'semantic_tokens',
  'semanticTokens', 'tokens', 'spacing', 'radius', 'radii', 'elevation',
  'shadow', 'shadows', 'typography',
]);
const CONDITIONAL_KEYS = new Set(['reduced-motion', 'reduced_motion']);
const MOTION_RECORD_KEYS = new Set([
  'purpose', 'description', 'duration', 'easing', 'trigger', 'required',
  'visual-role', 'implementation-hint', 'implementation_hint',
  'reduced-motion', 'reduced_motion', 'value',
]);

// Keep this normal-state projection aligned with the runtime Theme collector.
// Color utilities, inventory and base CSS all consume this same projection.
export function collectThemeCssVariables(theme: ThemeRecord): Record<string, string> {
  const variables: Record<string, string> = {};
  const name = (key: string) => '--' + key.trim().replace(/^--/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '').toLowerCase();
  function add(key: string, value: unknown) {
    if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return;
    const token = name(key);
    const css = String(value).trim().replace(/[;\n\r{}]+/g, ' ').trim();
    if (token === '--' || !css) return;
    let quote = '', escaped = false;
    for (const char of css) {
      if (escaped) { escaped = false; continue; }
      if (char === '\\') { escaped = true; continue; }
      if (quote) { if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
    }
    if (quote || [...css.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)].some(match => match[1] === token)) return;
    variables[token] = css;
  }
  function first(record: ThemeRecord, keys: string[]): unknown {
    const key = keys.find(key => key in record);
    return key === undefined ? undefined : record[key];
  }
  function cssObject(value: unknown) {
    if (isObjectRecord(value)) {
      for (const [key, raw] of Object.entries(value)) {
        add(key, isObjectRecord(raw) ? first(raw, ['value', 'token', 'default', 'fallback']) : raw);
      }
    } else if (Array.isArray(value)) {
      for (const item of value) if (isObjectRecord(item)) {
        const key = first(item, ['name', 'variable', 'css_variable', 'cssVariable', 'var']);
        if (typeof key === 'string') add(key, first(item, ['value', 'token', 'default', 'fallback']));
      }
    }
  }
  function section(value: ThemeRecord, path: string[]) {
    for (const [key, child] of Object.entries(value)) {
      if (CSS_VARIABLE_OBJECT_KEYS.has(key)) cssObject(child);
      else if (isObjectRecord(child)) {
        if (path.join('.') === 'typography.roles') {
          for (const [prop, css] of Object.entries(child)) add(`${name(prop).slice(2)}-${name(key).slice(2)}`, css);
        } else section(child, [...path, key]);
      } else add(key, child);
    }
  }
  function semantic(value: ThemeRecord, motion: boolean) {
    for (const [key, child] of Object.entries(value)) {
      if (CONDITIONAL_KEYS.has(key)) continue;
      if (CSS_VARIABLE_OBJECT_KEYS.has(key)) cssObject(child);
      else if (!isObjectRecord(child)) add(key, child);
      else if (motion && !Object.keys(child).some(key => MOTION_RECORD_KEYS.has(key))) semantic(child, true);
      else {
        for (const [prop, nested] of Object.entries(child)) {
          if (CSS_VARIABLE_OBJECT_KEYS.has(prop)) cssObject(nested);
          else if (prop === 'value') add(key, nested);
          else if (!motion && isObjectRecord(nested)) semantic({[prop]: nested}, false);
        }
      }
    }
  }
  for (const [key, value] of Object.entries(theme)) {
    if (CSS_VARIABLE_OBJECT_KEYS.has(key)) cssObject(value);
    else if (key === 'motion' && isObjectRecord(value)) semantic(value, true);
    else if (['material', 'materials', 'effect', 'effects'].includes(key) && isObjectRecord(value)) semantic(value, false);
    else if (CSS_SECTIONS.has(key) && isObjectRecord(value)) section(value, [key]);
    else if (key.startsWith('--') || !isObjectRecord(value)) add(key, value);
  }
  return variables;
}

function resolveColorAlias(value: string, variables: Record<string, string>): string | null {
  function resolve(raw: string, seen: Set<string>): string | null {
    let text = raw.trim();
    if (/^--[A-Za-z0-9_-]+$/.test(text)) text = `var(${text})`;
    let output = '', index = 0, quote = '';
    while (index < text.length) {
      const char = text[index];
      if (char === '\\') {output += text.slice(index, index + 2); index += 2; continue;}
      if (quote) {if (char === quote) quote = '';}
      else if (char === '"' || char === "'") quote = char;
      else if (text.startsWith('var(', index)) {
        let end = index + 4, depth = 1, comma = -1, innerQuote = '';
        while (end < text.length && depth) {
          const token = text[end];
          if (token === '\\') {end += 2; continue;}
          if (innerQuote) {if (token === innerQuote) innerQuote = '';}
          else if (token === '"' || token === "'") innerQuote = token;
          else if (token === '(') depth++;
          else if (token === ')') depth--;
          else if (token === ',' && depth === 1 && comma < 0) comma = end;
          if (depth) end++;
        }
        if (depth) return null;
        const name = text.slice(index + 4, comma >= 0 ? comma : end).trim();
        if (!/^--[A-Za-z0-9_-]+$/.test(name)) return null;
        let resolved = variables[name] !== undefined && !seen.has(name)
          ? resolve(variables[name], new Set([...seen, name])) : null;
        if (resolved === null && comma >= 0) resolved = resolve(text.slice(comma + 1, end), seen);
        if (resolved === null) return null;
        output += resolved;
        index = end + 1;
        continue;
      }
      output += char;
      index++;
    }
    return output;
  }
  return resolve(value, new Set());
}

export function collectThemeColorValues(theme: ThemeRecord): ThemeRecord {
  // Preserve explicit legacy/nested colors while admitting only resolved colors
  // from the canonical variable graph. Fonts, spacing and motion stay out.
  const colors: ThemeRecord = isObjectRecord(theme.colors) ? {...theme.colors} : {};
  const variables = collectThemeCssVariables(theme);
  for (const [name, value] of Object.entries(variables)) {
    const resolved = resolveColorAlias(value, variables);
    if (resolved && normalizeColorToHslChannelTriplet(resolved)) {
      // Resolve only for classification. CSS must keep its live dependency.
      colors[name.slice(2)] = value.includes('var(') ? value : resolved;
    }
  }
  return colors;
}

export function buildThemeBaseVariables(
  theme: ThemeRecord,
  resolvedVariables?: Record<string, string>
): Record<string, string> {
  const variables = resolvedVariables
    ? {...resolvedVariables}
    : collectThemeCssVariables(theme);
  // Keep the scaffold's historical camel/nested aliases, deriving them from
  // effective values so a stale colors entry cannot override cssVariables.
  for (const section of [theme.colors, theme.structural]) {
    if (!isObjectRecord(section)) continue;
    for (const [key, raw] of Object.entries(flattenStringThemeValues(section))) {
      const name = toKebabCase(key);
      if (!name) continue;
      const value = variables[`--${name}`] ?? (
        resolvedVariables === undefined ? raw : undefined
      );
      if (value === undefined) continue;
      variables[`--${name}`] = value;
      const camel = toCamelCase(name);
      if (camel !== name) variables[`--${camel}`] = value;
    }
  }
  return variables;
}

function toCamelCase(value: string): string {
  return value.replace(/-([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

const HSL_CHANNEL_TRIPLET_PATTERN =
  /^\s*-?\d*\.?\d+(?:deg|rad|turn)?\s+-?\d*\.?\d+%\s+-?\d*\.?\d+%\s*$/i;

type RgbChannels = {
  r: number;
  g: number;
  b: number;
};

export function isHslChannelTriplet(value: string): boolean {
  return HSL_CHANNEL_TRIPLET_PATTERN.test(value);
}

function formatDecimal(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  const rounded = Math.round(normalized * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace(/0+$/, '').replace(/\.$/, '');
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseFiniteNumber(value: string): number | null {
  if (!/^[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?$/i.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatHueToken(value: string): string | null {
  const match = value.trim().match(/^([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/i);
  if (!match) return null;
  const numeric = parseFiniteNumber(match[1]);
  if (numeric == null) return null;
  const unit = (match[2] ?? '').toLowerCase();
  return unit === 'grad'
    ? `${formatDecimal(numeric * .9)}deg`
    : `${formatDecimal(numeric)}${unit}`;
}

function formatPercentageToken(value: string): string | null {
  const match = value.trim().match(/^([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)%$/i);
  if (!match) return null;
  const numeric = parseFiniteNumber(match[1]);
  if (numeric == null) return null;
  return `${formatDecimal(numeric)}%`;
}

function normalizeHslChannelTriplet(value: string): string | null {
  if (!isHslChannelTriplet(value)) return null;
  const parts = value.trim().split(/\s+/);
  if (parts.length !== 3) return null;
  const hue = formatHueToken(parts[0]);
  const saturation = formatPercentageToken(parts[1]);
  const lightness = formatPercentageToken(parts[2]);
  if (!hue || !saturation || !lightness) return null;
  return `${hue} ${saturation} ${lightness}`;
}

function parseHslFunctionToTriplet(value: string): string | null {
  const match = value.trim().match(/^hsla?\((.*)\)$/i);
  if (!match) return null;

  const withoutAlpha = match[1].split('/')[0]?.trim() ?? '';
  const parts = withoutAlpha.includes(',')
    ? withoutAlpha
        .split(',')
        .slice(0, 3)
        .map((part) => part.trim())
    : withoutAlpha.split(/\s+/).filter(Boolean);

  if (parts.length < 3) return null;
  const hue = formatHueToken(parts[0]);
  // Modern HSL accepts 0–100 bare channels; comma syntax requires %.
  const channel = (part: string) => formatPercentageToken(part)
    ?? (!withoutAlpha.includes(',') && parseFiniteNumber(part) != null
      ? `${formatDecimal(clamp(Number(part), 0, 100))}%` : null);
  const saturation = channel(parts[1]);
  const lightness = channel(parts[2]);
  if (!hue || !saturation || !lightness) return null;
  return `${hue} ${saturation} ${lightness}`;
}

function parseHexColorToRgb(value: string): RgbChannels | null {
  const match = value
    .trim()
    .match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!match) return null;

  const hex = match[1];
  const rgbHex =
    hex.length === 3 || hex.length === 4
      ? hex
          .slice(0, 3)
          .split('')
          .map((char) => `${char}${char}`)
          .join('')
      : hex.slice(0, 6);

  return {
    r: parseInt(rgbHex.slice(0, 2), 16),
    g: parseInt(rgbHex.slice(2, 4), 16),
    b: parseInt(rgbHex.slice(4, 6), 16),
  };
}

function parseRgbComponent(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.endsWith('%')) {
    const percentage = parseFiniteNumber(trimmed.slice(0, -1));
    if (percentage == null) return null;
    return clamp((percentage / 100) * 255, 0, 255);
  }
  const numeric = parseFiniteNumber(trimmed);
  if (numeric == null) return null;
  return clamp(numeric, 0, 255);
}

function parseRgbFunctionToRgb(value: string): RgbChannels | null {
  const match = value.trim().match(/^rgba?\((.*)\)$/i);
  if (!match) return null;

  const withoutAlpha = match[1].split('/')[0]?.trim() ?? '';
  const parts = withoutAlpha.includes(',')
    ? withoutAlpha
        .split(',')
        .slice(0, 3)
        .map((part) => part.trim())
    : withoutAlpha.split(/\s+/).filter(Boolean);

  if (parts.length < 3) return null;
  const [r, g, b] = parts.slice(0, 3).map(parseRgbComponent);
  if (r == null || g == null || b == null) return null;
  return { r, g, b };
}

function rgbToHslChannelTriplet({ r, g, b }: RgbChannels): string {
  const red = clamp(r, 0, 255) / 255;
  const green = clamp(g, 0, 255) / 255;
  const blue = clamp(b, 0, 255) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;

  if (max === min) {
    return `0 0% ${formatDecimal(lightness * 100)}%`;
  }

  const delta = max - min;
  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue: number;

  if (max === red) {
    hue = (green - blue) / delta + (green < blue ? 6 : 0);
  } else if (max === green) {
    hue = (blue - red) / delta + 2;
  } else {
    hue = (red - green) / delta + 4;
  }

  return `${formatDecimal(hue * 60)} ${formatDecimal(
    saturation * 100
  )}% ${formatDecimal(lightness * 100)}%`;
}

export function normalizeColorToHslChannelTriplet(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const hslTriplet = normalizeHslChannelTriplet(trimmed);
  if (hslTriplet) return hslTriplet;

  const hslFunction = parseHslFunctionToTriplet(trimmed);
  if (hslFunction) return hslFunction;

  const hexRgb = parseHexColorToRgb(trimmed);
  if (hexRgb) return rgbToHslChannelTriplet(hexRgb);

  const functionRgb = parseRgbFunctionToRgb(trimmed);
  if (functionRgb) return rgbToHslChannelTriplet(functionRgb);

  const named = parseColor(trimmed);
  if (named?.mode === 'rgb' && named.color.length === 3) {
    return rgbToHslChannelTriplet({r: Number(named.color[0]), g: Number(named.color[1]), b: Number(named.color[2])});
  }

  return null;
}

function formatCssValue(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `${value}px`;
  }
  return null;
}

function formatUnitlessCssValue(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function formatFontFamily(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const stack = value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : null))
    .filter((entry): entry is string => Boolean(entry));
  return stack.length > 0 ? stack.join(', ') : null;
}

function flattenStringThemeValues(
  values: Record<string, unknown>,
  prefix = ''
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value == null) continue;
    const name = prefix ? `${prefix}-${key}` : key;
    if (typeof value === 'string') {
      vars[name] = value;
    } else if (isObjectRecord(value)) {
      Object.assign(vars, flattenStringThemeValues(value, name));
    }
  }
  return vars;
}

function flattenCssThemeValues(
  values: Record<string, unknown>,
  prefix = ''
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value == null) continue;
    const name = prefix ? `${prefix}-${key}` : key;
    const cssValue = formatCssValue(value);
    if (cssValue) {
      vars[name] = cssValue;
    } else if (isObjectRecord(value)) {
      Object.assign(vars, flattenCssThemeValues(value, name));
    }
  }
  return vars;
}

function flattenColorsToVars(
  colors: Record<string, unknown>,
  prefix = ''
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(colors)) {
    if (value == null) continue;
    const name = prefix ? `${prefix}-${key}` : key;
    if (typeof value === 'string') {
      vars[name] = normalizeColorToHslChannelTriplet(value) ?? value.trim();
    } else if (isObjectRecord(value)) {
      Object.assign(vars, flattenColorsToVars(value, name));
    }
  }
  return vars;
}

function colorAlpha(value: string): string {
  const functional = value.trim().match(/^(?:rgba?|hsla?)\((.*)\)$/i);
  const body = functional?.[1] ?? '';
  const commaParts = body.split(',');
  const raw = parseColor(value)?.alpha
    ?? (body.includes('/') ? body.slice(body.lastIndexOf('/') + 1).trim()
      : commaParts.length === 4 ? commaParts[3].trim() : '1');
  // The pinned Tailwind parser excludes signed channels/hues, though the
  // scaffold accepts them. Alpha must survive independently of that parser.
  if (!/^[+-]?(?:\d*\.)?\d+%?$/.test(raw)) return `clamp(0, ${raw}, 1)`;
  const alpha = raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
  return String(Math.max(0, Math.min(1, alpha)));
}

const TOKEN_NAME_ALIASES: Record<
  'color' | 'radius' | 'shadow' | 'border',
  Record<string, readonly string[]>
> = {
  color: {
    background: ['bg'],
  },
  radius: {},
  shadow: {},
  border: {},
};

function expandTokenNamesWithAliases(
  category: 'color' | 'radius' | 'shadow' | 'border',
  kebabName: string
): string[] {
  const names = new Set<string>([kebabName]);
  const [head, ...rest] = kebabName.split('-');
  const aliases = TOKEN_NAME_ALIASES[category][head] || [];
  for (const aliasHead of aliases) {
    names.add([aliasHead, ...rest].join('-'));
  }
  return Array.from(names);
}

function setTokenVar(
  target: Record<string, string>,
  category: 'color' | 'radius' | 'shadow' | 'border',
  resolvedName: string,
  value: string
) {
  target[`--${category}-${resolvedName}`] = value;
  const camelName = toCamelCase(resolvedName);
  if (camelName !== resolvedName) {
    target[`--${category}-${camelName}`] = value;
  }
}

function assignTokenVar(
  target: Record<string, string>,
  category: 'color' | 'radius' | 'shadow' | 'border',
  name: string,
  value: string
) {
  const kebabName = toKebabCase(name);
  for (const resolvedName of expandTokenNamesWithAliases(category, kebabName)) {
    if (resolvedName === 'default') {
      setTokenVar(target, category, resolvedName, value);
      target[`--${category}-DEFAULT`] = value;
      continue;
    }
    if (resolvedName.endsWith('-default')) {
      const baseName = resolvedName.slice(0, -'-default'.length);
      if (!baseName) continue;
      setTokenVar(target, category, baseName, value);
      target[`--${category}-${baseName}-DEFAULT`] = value;
      target[`--${category}-${baseName}-default`] = value;
      const camelBaseName = toCamelCase(baseName);
      if (camelBaseName !== baseName) {
        target[`--${category}-${camelBaseName}-DEFAULT`] = value;
        target[`--${category}-${camelBaseName}-default`] = value;
      }
      continue;
    }
    setTokenVar(target, category, resolvedName, value);
  }
}

function setTokenIfMissing(
  target: Record<string, string>,
  name: string,
  value: string | null
): boolean {
  if (!value || target[name] !== undefined) {
    return false;
  }
  target[name] = value;
  return true;
}

function buildSpacingVarName(name: string): string {
  const kebabName = toKebabCase(name);
  return kebabName.startsWith('spacing-')
    ? `--${kebabName}`
    : `--spacing-${kebabName}`;
}

// One projection for the compiler and the author-facing utility inventory.
// Explicit native Tailwind entries win; derived utilities keep live token refs
// so data-theme changes do not freeze typography/spacing to the default theme.
export function buildThemeUtilityExtension(theme: ThemeRecord): ThemeRecord {
  const fontSize: ThemeRecord = {};
  const fontFamily: ThemeRecord = {};
  const spacing: ThemeRecord = {};
  const variables = collectThemeCssVariables(theme);
  const typography = isObjectRecord(theme.typography) ? theme.typography : {};
  const roles = isObjectRecord(typography.roles) ? typography.roles : {};
  for (const [name, role] of Object.entries(roles)) {
    if (!isObjectRecord(role)) continue;
    const key = toKebabCase(name);
    if (!key) continue;
    const reference = (property: string): string | undefined => {
      const variable = `--${property}-${key}`;
      return variables[variable] === undefined ? undefined : `var(${variable})`;
    };
    const size = reference('font-size');
    if (size) {
      const options: Record<string, string> = {};
      for (const [css, option] of [
        ['line-height', 'lineHeight'], ['letter-spacing', 'letterSpacing'], ['font-weight', 'fontWeight'],
      ]) {
        const value = reference(css);
        if (value) options[option] = value;
      }
      fontSize[key] = Object.keys(options).length ? [size, options] : size;
    }
    const family = reference('font-family');
    if (family) fontFamily[key] = family;
  }
  const nativeSpacing = isObjectRecord(theme.spacing) ? theme.spacing : {};
  for (const [name, value] of Object.entries(nativeSpacing)) {
    if (!name.startsWith('spacing-') || name.length === 'spacing-'.length) continue;
    if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    spacing[name.slice('spacing-'.length)] = `var(${buildSpacingVarName(name)})`;
  }
  return {
    fontSize: { ...fontSize, ...(isObjectRecord(theme.fontSize) ? theme.fontSize : {}) },
    fontFamily: { ...fontFamily, ...(isObjectRecord(theme.fontFamily) ? theme.fontFamily : {}) },
    spacing: { ...spacing, ...nativeSpacing },
  };
}

function collectTypeScaleVars(
  themeSource: ThemeRecord,
  vars: Record<string, string>
): void {
  const typeScale = isObjectRecord(themeSource._type_scale_ratio)
    ? themeSource._type_scale_ratio
    : null;
  const roundedPx =
    typeScale && isObjectRecord(typeScale.rounded_px)
      ? typeScale.rounded_px
      : null;
  let emittedMetadataSizes = false;

  if (roundedPx) {
    for (const [role, value] of Object.entries(roundedPx)) {
      const cssValue = formatCssValue(value);
      if (
        setTokenIfMissing(vars, `--font-size-${toKebabCase(role)}`, cssValue)
      ) {
        emittedMetadataSizes = true;
      }
    }
  }

  const nativeFontSize = isObjectRecord(themeSource.fontSize)
    ? themeSource.fontSize
    : null;
  if (!nativeFontSize) {
    return;
  }

  if (!emittedMetadataSizes) {
    for (const [role, value] of Object.entries(nativeFontSize)) {
      const sizeValue = Array.isArray(value) ? value[0] : value;
      setTokenIfMissing(
        vars,
        `--font-size-${toKebabCase(role)}`,
        formatCssValue(sizeValue)
      );
    }
  }

  for (const [role, value] of Object.entries(nativeFontSize)) {
    const roleName = toKebabCase(role);
    const metadata =
      Array.isArray(value) && isObjectRecord(value[1])
        ? value[1]
        : isObjectRecord(value)
          ? value
          : null;
    if (!metadata) continue;
    setTokenIfMissing(
      vars,
      `--line-height-${roleName}`,
      formatUnitlessCssValue(metadata.lineHeight)
    );
    setTokenIfMissing(
      vars,
      `--letter-spacing-${roleName}`,
      formatUnitlessCssValue(metadata.letterSpacing)
    );
  }
}

function collectFontFamilyVars(
  themeSource: ThemeRecord,
  vars: Record<string, string>
): void {
  const fontFamily = isObjectRecord(themeSource.fontFamily)
    ? themeSource.fontFamily
    : null;
  if (!fontFamily) {
    return;
  }

  for (const [role, value] of Object.entries(fontFamily)) {
    setTokenIfMissing(
      vars,
      `--font-${toKebabCase(role)}`,
      formatFontFamily(value)
    );
  }
}

function collectSpacingVars(
  themeSource: ThemeRecord,
  vars: Record<string, string>
): void {
  const spacingRhythm = isObjectRecord(themeSource._spacing_rhythm)
    ? themeSource._spacing_rhythm
    : null;
  const spacingTokens =
    spacingRhythm && isObjectRecord(spacingRhythm.tokens)
      ? spacingRhythm.tokens
      : null;
  let emittedMetadataSpacing = false;

  if (spacingTokens) {
    for (const [name, value] of Object.entries(spacingTokens)) {
      if (
        setTokenIfMissing(
          vars,
          buildSpacingVarName(name),
          formatCssValue(value)
        )
      ) {
        emittedMetadataSpacing = true;
      }
    }
  }

  const nativeSpacing = isObjectRecord(themeSource.spacing)
    ? themeSource.spacing
    : null;
  if (!nativeSpacing || emittedMetadataSpacing) {
    return;
  }

  const spacingVars = flattenCssThemeValues(nativeSpacing);
  for (const [name, value] of Object.entries(spacingVars)) {
    setTokenIfMissing(vars, buildSpacingVarName(name), value);
  }
}

export function buildThemeTokenVariables(
  themeSource: ThemeRecord
): Record<string, string> {
  const vars: Record<string, string> = {};

  const colors = collectThemeColorValues(themeSource);
  if (colors) {
    const colorVars = flattenColorsToVars(colors);
    for (const [name, value] of Object.entries(colorVars)) {
      assignTokenVar(vars, 'color', name, value);
    }
    for (const [name, value] of Object.entries(flattenStringThemeValues(colors))) {
      if (!normalizeColorToHslChannelTriplet(value)) continue;
      const alphaVars: Record<string, string> = {};
      assignTokenVar(alphaVars, 'color', name, colorAlpha(value));
      for (const [token, opacity] of Object.entries(alphaVars)) vars[`${token}-alpha`] = opacity;
    }
  }

  const radii = isObjectRecord(themeSource.radius)
    ? themeSource.radius
    : isObjectRecord(themeSource.borderRadius)
      ? themeSource.borderRadius
      : isObjectRecord(themeSource.radii)
        ? themeSource.radii
        : null;
  if (radii) {
    const radiusVars = flattenStringThemeValues(radii);
    for (const [name, value] of Object.entries(radiusVars)) {
      assignTokenVar(vars, 'radius', name, value);
    }
  }

  const shadowSources = [themeSource.shadows, themeSource.boxShadow].filter(
    (source): source is Record<string, unknown> => isObjectRecord(source)
  );
  for (const shadowSource of shadowSources) {
    const shadowVars = flattenStringThemeValues(shadowSource);
    for (const [name, value] of Object.entries(shadowVars)) {
      assignTokenVar(vars, 'shadow', name, value);
    }
  }

  const borders = isObjectRecord(themeSource.borders)
    ? themeSource.borders
    : null;
  if (borders) {
    const borderVars = flattenStringThemeValues(borders);
    for (const [name, value] of Object.entries(borderVars)) {
      assignTokenVar(vars, 'border', name, value);
    }
  }

  collectTypeScaleVars(themeSource, vars);
  collectFontFamilyVars(themeSource, vars);
  collectSpacingVars(themeSource, vars);

  return vars;
}
