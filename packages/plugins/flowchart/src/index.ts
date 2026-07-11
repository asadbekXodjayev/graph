import { type GraphTypePlugin, type ValidationIssue } from '@graphforge/core';
import { nodeTypes } from './nodes';
import { flowEdge } from './edges';
import { en, ru } from './i18n';

export const flowchartPlugin: GraphTypePlugin = {
  id: 'flowchart',
  meta: {
    label: 'plugin.flowchart.label',
    category: 'business',
    icon: 'flowchart',
    description: 'plugin.flowchart.description',
  },
  nodeTypes,
  edgeTypes: [flowEdge],
  defaultLayout: 'dagre',
  defaultLayoutOptions: { direction: 'TB', rankSep: 80, nodeSep: 60 },
  palette: [
    {
      label: 'plugin.flowchart.palette.basic',
      nodeTypes: [
        'flowchart.start',
        'flowchart.process',
        'flowchart.decision',
        'flowchart.io',
        'flowchart.end',
      ],
    },
  ],
  validateDocument(doc): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const nodes = Object.values(doc.nodes);
    if (nodes.length > 0 && !nodes.some((n) => n.type === 'flowchart.start')) {
      issues.push({ level: 'warning', message: 'flowchart.validate.noStart' });
    }
    return issues;
  },
  i18n: { en, ru },
};

export default flowchartPlugin;
