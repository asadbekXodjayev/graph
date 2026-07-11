import {
  type EdgeTypeDef,
  type GraphCategory,
  type GraphTypePlugin,
  type NodeTypeDef,
} from './types';

export interface ResolvedNodeType {
  plugin: GraphTypePlugin;
  def: NodeTypeDef;
}

/**
 * Data-driven plugin discovery. The composition root (apps/web) registers concrete
 * plugins here; core and the engine only ever read from the registry. This is the
 * firewall that guarantees "add a graph type = new package + one registry line".
 */
export class PluginRegistry {
  #plugins = new Map<string, GraphTypePlugin>();
  #nodeTypeIndex = new Map<string, ResolvedNodeType>();

  register(plugin: GraphTypePlugin): this {
    if (this.#plugins.has(plugin.id)) {
      throw new Error(`Plugin "${plugin.id}" is already registered.`);
    }
    // Validate node-type uniqueness across the whole registry (types are namespaced).
    for (const def of plugin.nodeTypes) {
      if (this.#nodeTypeIndex.has(def.type)) {
        throw new Error(
          `Node type "${def.type}" (plugin "${plugin.id}") collides with an existing type.`,
        );
      }
    }
    this.#plugins.set(plugin.id, plugin);
    for (const def of plugin.nodeTypes) {
      this.#nodeTypeIndex.set(def.type, { plugin, def });
    }
    return this;
  }

  registerAll(plugins: GraphTypePlugin[]): this {
    for (const p of plugins) this.register(p);
    return this;
  }

  has(id: string): boolean {
    return this.#plugins.has(id);
  }

  get(id: string): GraphTypePlugin | undefined {
    return this.#plugins.get(id);
  }

  require(id: string): GraphTypePlugin {
    const p = this.#plugins.get(id);
    if (!p) throw new Error(`Unknown plugin "${id}".`);
    return p;
  }

  all(): GraphTypePlugin[] {
    return [...this.#plugins.values()];
  }

  byCategory(category: GraphCategory): GraphTypePlugin[] {
    return this.all().filter((p) => p.meta.category === category);
  }

  resolveNodeType(type: string): ResolvedNodeType | undefined {
    return this.#nodeTypeIndex.get(type);
  }

  resolveEdgeType(pluginId: string, type: string): EdgeTypeDef | undefined {
    return this.#plugins.get(pluginId)?.edgeTypes.find((e) => e.type === type);
  }
}

/** Convenience factory. */
export function createRegistry(plugins: GraphTypePlugin[] = []): PluginRegistry {
  return new PluginRegistry().registerAll(plugins);
}
