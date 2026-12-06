import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@rspack/cli';
import { rspack } from '@rspack/core';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isDev = process.env.NODE_ENV === 'development';
const srcDir = path.resolve(__dirname, 'src');
const componentsDir = path.resolve(srcDir, 'components');
const tsconfigPath = path.resolve(__dirname, 'tsconfig.json');
const packageJsonPath = path.resolve(__dirname, 'package.json');
const postcssConfigPath = path.resolve(__dirname, 'postcss.config.js');
const tailwindConfigPath = path.resolve(__dirname, 'tailwind.config.ts');
const supabaseRuntimeConfigPath = path.resolve(__dirname, 'supabase.config.json');
const normalizePageId = (value: string | undefined) =>
  (value || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\//g, '-')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
const buildTargetPage = normalizePageId(process.env.IRISE_BUILD_PAGE);
const isPageScopedBuild = Boolean(buildTargetPage);
const isFastPageScopedBuild = isPageScopedBuild && process.env.IRISE_BUILD_FAST === '1';
const isSharedBundleBuild = process.env.IRISE_BUILD_SHARED === '1';
const isFastBundleBuild = isFastPageScopedBuild || isSharedBundleBuild;
const buildOutputPath = process.env.IRISE_BUILD_OUTPUT_DIR
  ? path.resolve(__dirname, process.env.IRISE_BUILD_OUTPUT_DIR)
  : path.resolve(__dirname, isSharedBundleBuild ? '.irise/shared-build' : 'dist');
const buildOutputCacheKey = path.relative(__dirname, buildOutputPath).replace(/\\/g, '/');
const sourceDataDir = path.resolve(__dirname, 'src/data');
const themeArtifactPath = path.resolve(__dirname, 'delivery/artifacts/theme.json');
const reactPackageRoot = path.dirname(require.resolve('react/package.json'));
const reactDomPackageRoot = path.dirname(require.resolve('react-dom/package.json'));
const reactDomClientEntry = require.resolve('react-dom/client');

const pagesDir = path.resolve(__dirname, 'src/pages');
if (!isSharedBundleBuild && !fs.existsSync(pagesDir)) {
  throw new Error(`Pages directory not found: ${pagesDir}`);
}

const pageEntryFileNames = new Set(['entry.page.tsx', 'index.page.tsx']);

const discoverPageFiles = () => {
  const pages: Array<{ name: string; path: string }> = [];
  const seen = new Set<string>();
  const addPage = (name: string, filePath: string) => {
    const normalizedName = normalizePageId(name);
    if (!normalizedName || seen.has(normalizedName)) {
      return;
    }
    seen.add(normalizedName);
    pages.push({ name: normalizedName, path: filePath });
  };

  for (const entry of fs.readdirSync(pagesDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.page.tsx')) {
      addPage(entry.name.replace(/\.page\.tsx$/, ''), path.resolve(pagesDir, entry.name));
      continue;
    }
    if (!entry.isDirectory()) {
      continue;
    }
    const pageDir = path.resolve(pagesDir, entry.name);
    for (const pageEntryName of pageEntryFileNames) {
      const pageEntryPath = path.resolve(pageDir, pageEntryName);
      if (fs.existsSync(pageEntryPath) && fs.statSync(pageEntryPath).isFile()) {
        addPage(entry.name, pageEntryPath);
        break;
      }
    }
  }

  return pages;
};

const readRequiredJson = (filePath: string) => {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required JSON file not found: ${filePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (error) {
    throw new Error(`Failed to parse JSON file: ${filePath}\n${String(error)}`);
  }
};

const resolvePrototypeVersion = () => {
  const packageJson = readRequiredJson(packageJsonPath) as { version?: unknown };
  const version = typeof packageJson.version === 'string' ? packageJson.version.trim() : '';
  if (!version) {
    throw new Error(
      `Invalid package.json: "version" is required and must be a non-empty string. File: ${packageJsonPath}`
    );
  }
  return version;
};

const prototypeVersion = resolvePrototypeVersion();
const buildCacheMode = isSharedBundleBuild ? 'shared' : isPageScopedBuild ? 'page' : 'full';
// Tailwind compiles global.css using IRISE_BUILD_PAGE. File snapshots alone
// cannot detect this environment-dependent change. Isolate page caches, including
// their storage, so sequential and concurrent builds cannot reuse sibling CSS.
const buildCacheScope = buildTargetPage || 'all';
const buildCacheOutputScope = isPageScopedBuild
  ? 'page-output-independent'
  : buildOutputCacheKey || 'dist';
const buildCacheName = ['prototype', buildCacheMode, buildCacheScope].join('-');
const buildCacheVersion = [
  prototypeVersion,
  buildCacheMode,
  buildCacheScope,
  buildCacheOutputScope,
].join('|');
const rspackCacheBuildDependencies = [
  __filename,
  packageJsonPath,
  tsconfigPath,
  postcssConfigPath,
  tailwindConfigPath,
  supabaseRuntimeConfigPath,
].filter((filePath) => fs.existsSync(filePath));

const storeDataPath = path.resolve(sourceDataDir, 'store.json');
const initialStoreData = isSharedBundleBuild
  ? (fs.existsSync(storeDataPath) ? readRequiredJson(storeDataPath) : {})
  : readRequiredJson(storeDataPath);
const initialThemeData = readRequiredJson(themeArtifactPath);
const supabaseRuntimeConfig = fs.existsSync(supabaseRuntimeConfigPath)
  ? readRequiredJson(supabaseRuntimeConfigPath)
  : {};
const appRuntimeConfig = {
  supabaseUrl: typeof supabaseRuntimeConfig.supabaseUrl === 'string' ? supabaseRuntimeConfig.supabaseUrl : '',
  supabaseAnonKey: typeof supabaseRuntimeConfig.supabaseAnonKey === 'string' ? supabaseRuntimeConfig.supabaseAnonKey : '',
};

const allPageFiles = isSharedBundleBuild ? [] : discoverPageFiles();

const pageFiles = isSharedBundleBuild
  ? []
  : buildTargetPage
    ? allPageFiles.filter((page) => page.name === buildTargetPage)
    : allPageFiles;

if (!isSharedBundleBuild && pageFiles.length === 0) {
  const available = allPageFiles.map((page) => page.name).sort().join(', ');
  throw new Error(
    buildTargetPage
      ? `No .page.tsx file found for IRISE_BUILD_PAGE="${buildTargetPage}". Available pages: ${available || '(none)'}`
      : `No .page.tsx files found in pages directory: ${pagesDir}`
  );
}

const validateAppEntryPageForBuild = () => {
  const appDataPath = path.resolve(__dirname, 'src/data/app.json');
  const appData = readRequiredJson(appDataPath) as {
    entryPage?: unknown;
    pages?: unknown;
  };

  const entryPage =
    typeof appData.entryPage === 'string' ? appData.entryPage.trim() : '';
  if (!entryPage) {
    throw new Error(`Invalid app.json: "entryPage" is required and must be a non-empty string. File: ${appDataPath}`);
  }

  if (buildTargetPage) {
    return;
  }

  const compiledPageNames = new Set(allPageFiles.map((page) => page.name));
  if (!compiledPageNames.has(entryPage)) {
    throw new Error(
      `Invalid app.json: entryPage "${entryPage}" does not exist in src/pages (*.page.tsx). ` +
        `Available pages: ${Array.from(compiledPageNames).sort().join(', ')}`
    );
  }

  if (Array.isArray(appData.pages) && !appData.pages.includes(entryPage)) {
    throw new Error(
      `Invalid app.json: entryPage "${entryPage}" is not included in app.json pages.`
    );
  }
};

if (!isSharedBundleBuild) {
  validateAppEntryPageForBuild();
}

const tempEntriesDir = path.resolve(__dirname, '.temp-entries');
if (!fs.existsSync(tempEntriesDir)) {
  fs.mkdirSync(tempEntriesDir, { recursive: true });
}

const writeFileIfChanged = (filePath: string, content: string) => {
  try {
    if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf-8') === content) {
      return;
    }
  } catch {
    // Fall through and rewrite; rspack will surface permission/path errors.
  }
  fs.writeFileSync(filePath, content, 'utf-8');
};

const buildSharedKitEntry = () => {
  const sharedKitEntryPath = path.resolve(componentsDir, 'index.ts');
  if (!fs.existsSync(sharedKitEntryPath)) {
    throw new Error(
      `Shared kit entry not found: ${sharedKitEntryPath}. ` +
        'Write the shared component kit (including src/components/index.ts) before invoking IRISE_BUILD_SHARED.'
    );
  }
  const wrapperPath = path.resolve(tempEntriesDir, 'shared.ts');
  const relativeImportPath = path
    .relative(tempEntriesDir, sharedKitEntryPath)
    .replace(/\\/g, '/');
  const normalizedImportPath = relativeImportPath.startsWith('.')
    ? relativeImportPath.replace(/\.tsx?$/, '')
    : `./${relativeImportPath.replace(/\.tsx?$/, '')}`;
  const wrapperContent = `// Auto-generated wrapper entry for the shared component kit smoke build.
// rspack pulls the shared barrel through the page-worker loader chain so that
// downstream implement_page_code imports of "@/components" cannot fail at bundle
// time. The produced bundle is throwaway.
import * as SharedKit from '${normalizedImportPath}';
import '../src/global.css';

const __sharedKitExportNames = Object.keys(SharedKit);
if (__sharedKitExportNames.length === 0) {
  throw new Error('Shared kit barrel exported nothing; check src/components/index.ts.');
}

(globalThis as Record<string, unknown>).__SHARED_KIT_EXPORTS__ = __sharedKitExportNames;
`;
  writeFileIfChanged(wrapperPath, wrapperContent);
  return { shared: wrapperPath };
};

const entry = isSharedBundleBuild
  ? buildSharedKitEntry()
  : pageFiles.reduce(
      (acc, page) => {
        const wrapperPath = path.resolve(tempEntriesDir, `${page.name}.ts`);
        const pageRelativePath = path
          .relative(tempEntriesDir, page.path)
          .replace(/\\/g, '/');
        const normalizedPagePath = pageRelativePath.startsWith('.')
          ? pageRelativePath
          : `./${pageRelativePath}`;

        // NOTE: rspack 2.x defaults ``module.parser.javascript.exportsPresence``
        // to ``'error'``, which means a *static* reference to any export that the
        // source file does not actually export can become a hard
        // ``ESModulesLinkingError``. We therefore avoid statically naming even
        // ``default`` and read it through a computed property before falling
        // back to PascalCase named-export shapes.
        const wrapperContent = `// Auto-generated wrapper entry for ${page.name}
import { initPage } from '../src/core/page-entry';
import '../src/global.css';
import * as PageModule from '${normalizedPagePath}';

const pageModule = PageModule as Record<string, unknown>;
const defaultExport = pageModule["default"];

const exportedComponents = Object.values(PageModule).filter(
  (exp) => typeof exp === 'function' && /^[A-Z]/.test(exp.name || '')
);

const PageComponent =
  (typeof defaultExport === 'function' ? defaultExport : undefined) ??
  exportedComponents[0];

if (!PageComponent) {
  throw new Error(
    'No React page component export found in ${normalizedPagePath}. ' +
      'Available exports: ' +
      Object.keys(PageModule).join(', ')
  );
}

initPage(PageComponent);
`;

        writeFileIfChanged(wrapperPath, wrapperContent);
        acc[page.name] = wrapperPath;
        return acc;
      },
      {} as Record<string, string>
    );

const htmlPlugins = isSharedBundleBuild
  ? []
  : pageFiles.map((page) => {
      const pageTitle = `${page.name.charAt(0).toUpperCase() + page.name.slice(1)} - App`;
      return new rspack.HtmlRspackPlugin({
        template: './src/template.html',
        filename: `${page.name}.html`,
        chunks: [page.name],
        inject: 'body',
        templateParameters: { title: pageTitle },
        minify: !isDev,
      });
    });

class InlineAssetsPlugin {
  // @ts-ignore - Compiler type compatibility issue in rspack definitions.
  apply(compiler: rspack.Compiler) {
    if (isDev) return;
    if (isFastPageScopedBuild) return;
    if (isSharedBundleBuild) return;

    compiler.hooks.afterEmit.tapAsync('InlineAssetsPlugin', (compilation, callback) => {
      const outputPath =
        compilation.options.output?.path || path.resolve(__dirname, 'dist');

      setTimeout(async () => {
        try {
          if (!fs.existsSync(outputPath)) {
            callback();
            return;
          }

          const htmlFiles = fs.readdirSync(outputPath).filter((f) => f.endsWith('.html'));
          let storeData = null;
          let themeData = null;

          try {
            const storePath = path.resolve(sourceDataDir, 'store.json');
            if (fs.existsSync(storePath)) {
              storeData = JSON.parse(fs.readFileSync(storePath, 'utf-8'));
            }
            if (fs.existsSync(themeArtifactPath)) {
              themeData = JSON.parse(fs.readFileSync(themeArtifactPath, 'utf-8'));
            }
          } catch (error) {
            console.warn('Failed to load data files:', error);
          }

          htmlFiles.forEach((htmlFile) => {
            const htmlPath = path.resolve(outputPath, htmlFile);
            let html = fs.readFileSync(htmlPath, 'utf-8');

            if (storeData || themeData) {
              const jsonScript = `
  <script>
    window.__INLINE_DATA__ = {
      store: ${JSON.stringify(storeData)},
      theme: ${JSON.stringify(themeData)}
    };
  </script>`;

              if (html.includes('</head>')) {
                html = html.replace('</head>', `${jsonScript}\n</head>`);
              } else if (html.includes('<body')) {
                html = html.replace(/<body([^>]*)>/, `${jsonScript}\n<body$1>`);
              }
            }

            html = html.replace(
              /<script[^>]*src="([^"]+\.js)"[^>]*><\/script>/gi,
              (match, src) => {
                if (src.startsWith('http://') || src.startsWith('https://')) return match;
                const jsPath = path.resolve(outputPath, src.replace(/^\//, ''));
                if (!fs.existsSync(jsPath)) return match;
                return `<script>${fs.readFileSync(jsPath, 'utf-8')}</script>`;
              }
            );

            html = html.replace(
              /<link[^>]*href="([^"]+\.css)"[^>]*>/gi,
              (match, href) => {
                if (href.startsWith('http://') || href.startsWith('https://')) return match;
                const cssPath = path.resolve(outputPath, href.replace(/^\//, ''));
                if (!fs.existsSync(cssPath)) return match;
                return `<style>${fs.readFileSync(cssPath, 'utf-8')}</style>`;
              }
            );

            fs.writeFileSync(htmlPath, html, 'utf-8');
          });

          fs.readdirSync(outputPath).forEach((file) => {
            if (
              file.endsWith('.js') ||
              file.endsWith('.js.map') ||
              file.endsWith('.css') ||
              file.endsWith('.css.map')
            ) {
              fs.unlinkSync(path.resolve(outputPath, file));
            }
          });

          if (isPageScopedBuild) {
            // Page-scoped builds emit only the HTML frame and directly referenced assets.
            callback();
            return;
          }

          const copyJsonDir = (fromDir: string, toDir: string) => {
            if (!fs.existsSync(fromDir)) return;
            if (!fs.existsSync(toDir)) {
              fs.mkdirSync(toDir, { recursive: true });
            }
            fs.readdirSync(fromDir).forEach((file) => {
              if (file.endsWith('.json')) {
                const sourcePath = path.resolve(fromDir, file);
                const targetPath = path.resolve(toDir, file);
                fs.copyFileSync(sourcePath, targetPath);
              }
            });
          };

          const copyJsonFile = (fromFile: string, toFile: string) => {
            if (!fs.existsSync(fromFile)) return;
            const toDir = path.dirname(toFile);
            if (!fs.existsSync(toDir)) {
              fs.mkdirSync(toDir, { recursive: true });
            }
            fs.copyFileSync(fromFile, toFile);
          };

          const generateBlueprint = (
            sourceDataDir: string,
            sourceSnapshotsDir: string,
            outputDataDir: string
          ) => {
            const appPath = path.resolve(sourceDataDir, 'app.json');
            if (!fs.existsSync(appPath)) {
              console.warn(`Blueprint skipped: app.json not found at ${appPath}`);
              return;
            }

            let entryPage: string | null = null;
            try {
              const appData = JSON.parse(fs.readFileSync(appPath, 'utf-8')) as {
                entryPage?: unknown;
              };
              if (typeof appData.entryPage === 'string' && appData.entryPage.trim()) {
                entryPage = appData.entryPage;
              } else {
                console.warn('Blueprint skipped: app.json entryPage is missing or invalid');
                return;
              }
            } catch (error) {
              console.warn('Blueprint skipped: failed to parse app.json', error);
              return;
            }

            const snapshots: Array<Record<string, unknown>> = [];
            if (fs.existsSync(sourceSnapshotsDir)) {
              const snapshotFiles = fs
                .readdirSync(sourceSnapshotsDir)
                .filter((file) => file.endsWith('.snapshots.json'))
                .sort();

              snapshotFiles.forEach((file) => {
                const snapshotPath = path.resolve(sourceSnapshotsDir, file);
                try {
                  const snapshotContent = JSON.parse(
                    fs.readFileSync(snapshotPath, 'utf-8')
                  ) as Record<string, unknown>;
                  snapshots.push(snapshotContent);
                } catch (error) {
                  console.warn(`Blueprint skipped snapshot file: ${file}`, error);
                }
              });
            }

            if (!fs.existsSync(outputDataDir)) {
              fs.mkdirSync(outputDataDir, { recursive: true });
            }

            const blueprint = {
              version: prototypeVersion,
              entryPage,
              snapshots,
            };
            fs.writeFileSync(
              path.resolve(outputDataDir, 'blueprint.json'),
              JSON.stringify(blueprint, null, 2),
              'utf-8'
            );
          };

          const sourceSnapshotsDir = path.resolve(__dirname, 'src/snapshots');
          const outputDataDir = path.resolve(outputPath, 'data');

          copyJsonDir(sourceDataDir, outputDataDir);
          copyJsonFile(themeArtifactPath, path.resolve(outputDataDir, 'theme.json'));
          copyJsonDir(sourceSnapshotsDir, path.resolve(outputPath, 'snapshots'));
          generateBlueprint(sourceDataDir, sourceSnapshotsDir, outputDataDir);
        } catch (error) {
          console.error('InlineAssetsPlugin error:', error);
        }
        callback();
      }, 100);
    });
  }
}

export default defineConfig({
  name: buildCacheName,
  bail: true,
  stats: {
    preset: 'errors-warnings',
    errorDetails: true,
    moduleTrace: true,
  },
  entry,
  output: {
    path: buildOutputPath,
    filename: isDev || isFastBundleBuild ? '[name].js' : '[name].[contenthash].js',
    clean: true,
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@components': path.resolve(__dirname, '../components'),
      'react$': reactPackageRoot,
      'react-dom$': reactDomPackageRoot,
      'react-dom/client$': reactDomClientEntry,
      'zustand$': path.resolve(__dirname, 'src/core/zustand-wrapper.ts'),
    },
  },
  module: {
    ...(!isDev && {
      parser: {
        javascript: {
          dynamicImportMode: 'eager',
        },
      },
    }),
    rules: [
      {
        test: /\.[jt]sx?$/,
        include: [srcDir, path.resolve(__dirname, '../components')],
        exclude: /node_modules/,
        enforce: 'pre',
        use: [
          {
            loader: path.resolve(__dirname, 'tools/loaders/safe-area-env-rewrite-loader.cjs'),
          },
        ],
      },
      {
        test: /\.tsx?$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'builtin:swc-loader',
            options: {
              jsc: {
                parser: {
                  syntax: 'typescript',
                  tsx: true,
                  decorators: false,
                },
                transform: {
                  react: {
                    runtime: 'automatic',
                    development: true,
                    refresh: false,
                  },
                },
              },
            },
          },
          {
            loader: path.resolve(__dirname, 'tools/loaders/jsx-unicode-compat-loader.cjs'),
          },
        ],
        type: 'javascript/auto',
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
      {
        test: /\.json$/,
        type: 'json',
      },
      {
        test: /\.(png|jpe?g|gif|svg|webp)$/i,
        type: 'asset',
      },
    ],
  },
  plugins: [
    ...htmlPlugins,
    new InlineAssetsPlugin(),
    ...(!isDev && !isSharedBundleBuild && !isFastPageScopedBuild
      ? [new rspack.optimize.LimitChunkCountPlugin({ maxChunks: pageFiles.length })]
      : []),
    new rspack.NormalModuleReplacementPlugin(
      /^react\/jsx-dev-runtime$/,
      path.resolve(__dirname, 'src/core/jsx-dev-runtime.js')
    ),
    new rspack.NormalModuleReplacementPlugin(
      /^react\/jsx-runtime$/,
      path.resolve(__dirname, 'src/core/jsx-dev-runtime.js')
    ),
    new rspack.DefinePlugin({
      __APP_INITIAL_STORE__: JSON.stringify(initialStoreData),
      __APP_INITIAL_THEME__: JSON.stringify(initialThemeData),
      __APP_CONFIG__: JSON.stringify(appRuntimeConfig),
      __INLINE_DATA_AVAILABLE__: JSON.stringify(
        !isDev && fs.existsSync(path.resolve(__dirname, 'src/data/store.json'))
      ),
    }),
  ],
  devServer: {
    port: 3000,
    hot: false,
    open: true,
    historyApiFallback: true,
  },
  optimization: {
    minimize: !isDev && !isFastBundleBuild,
    splitChunks: isDev ? undefined : false,
  },
  // Rspack 2.0 moved persistent cache from experiments.cache to top-level
  // cache. The 1.7.x version had the hot-start path commented out upstream,
  // so cache writes never sped up subsequent builds; 2.0 ships a stable
  // implementation with `incremental` to actually skip work on cache hit.
  cache: {
    type: 'persistent',
    buildDependencies: rspackCacheBuildDependencies,
    version: buildCacheVersion,
    storage: {
      type: 'filesystem',
      directory: path.resolve(__dirname, '.rspack-cache', buildCacheName),
    },
  },
  incremental: true,
});
