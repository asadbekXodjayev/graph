import { createRegistry } from '@graphforge/core';
import flowchart from '@graphforge/plugin-flowchart';

/**
 * The composition root — the ONE place concrete plugins are imported. Adding a graph type
 * means adding its package to this list. Core/engine/backend never import plugins.
 */
export const registry = createRegistry([flowchart]);
