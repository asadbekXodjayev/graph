/**
 * Machine-enforced architecture boundaries for GraphForge.
 * The core→plugin firewall and the acyclic-sink invariant live here.
 * Rules apply to SOURCE only (packages/<x>/src, apps/<x>/src); build output + tooling
 * config files are excluded. Run: pnpm boundaries
 */
'use strict';

/** A package's SOURCE path prefix within the monorepo. */
const pkg = (name) => `(^|/)packages/${name}/src/`;
const app = (name) => `(^|/)apps/${name}/src/`;
const pluginSrc = '(^|/)packages/plugins/([^/]+)/src/';

module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'Circular dependencies are forbidden anywhere in the monorepo.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'core-is-the-sink',
      comment: '@graphforge/core must not import any other internal package. It is the acyclic sink.',
      severity: 'error',
      from: { path: pkg('core') },
      to: {
        path: '(^|/)packages/(?!core/)[^/]+/src/',
      },
    },
    {
      name: 'core-never-imports-plugins',
      comment:
        'THE firewall: core is forbidden from importing any plugin. Plugins are discovered via the registry (data), never by import.',
      severity: 'error',
      from: { path: pkg('core') },
      to: { path: '(^|/)packages/plugins/' },
    },
    {
      name: 'engine-never-imports-plugins',
      comment:
        'layout, renderer-svg and the api must not import plugins. Only apps/web (the composition root) may.',
      severity: 'error',
      from: { path: `${pkg('layout')}|${pkg('renderer-svg')}|${app('api')}` },
      to: { path: '(^|/)packages/plugins/' },
    },
    {
      name: 'plugins-never-import-plugins',
      comment: 'Plugins must never import each other.',
      severity: 'error',
      from: { path: pluginSrc },
      to: { path: '(^|/)packages/plugins/([^/]+)/', pathNot: '(^|/)packages/plugins/$2/' },
    },
    {
      name: 'plugins-never-import-apps',
      comment: 'Plugins must not depend on either app.',
      severity: 'error',
      from: { path: pluginSrc },
      to: { path: '(^|/)apps/' },
    },
    {
      name: 'api-is-graph-type-agnostic',
      comment:
        'The backend treats the Yjs doc as opaque. It must not import ui, renderer-svg, design-system, or layout.',
      severity: 'error',
      from: { path: app('api') },
      to: {
        path: `${pkg('ui')}|${pkg('renderer-svg')}|${pkg('design-system')}|${pkg('layout')}`,
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: '(^|/)(node_modules|dist|\\.next|\\.turbo|coverage)/|\\.config\\.(js|cjs|mjs|ts)$|eslint\\.config\\.mjs$|\\.test\\.[jt]sx?$|__tests__',
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'types', 'default'],
      mainFields: ['module', 'main', 'types'],
    },
  },
};
