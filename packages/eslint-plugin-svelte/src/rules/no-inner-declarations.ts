import { createRule } from '../utils/index.js';
import { getCoreRule } from '../utils/eslint-core.js';
import type { RuleContext } from '../types.js';

const coreRule = getCoreRule('no-inner-declarations');

export default createRule('no-inner-declarations', {
	meta: {
		...coreRule.meta,
		docs: {
			description: 'disallow variable or `function` declarations in nested blocks',
			category: 'Extension Rules',
			recommended: true,
			extensionRule: 'no-inner-declarations'
		},
		fixable: coreRule.meta.fixable,
		schema: coreRule.meta.schema,
		messages: coreRule.meta.messages,
		type: coreRule.meta.type
	},
	create(context) {
		// Pass the real nodes: ESLint finds the scope of a node by its identity.
		// ESLint's rule reports a declaration directly inside `<script>`, because its parent
		// is `SvelteScriptElement`, not `Program`. Drop these reports.
		// `context` is frozen, so `report` must be defined with a property descriptor.
		return coreRule.create(
			Object.create(context, {
				report: {
					value(descriptor: Parameters<RuleContext['report']>[0]) {
						const node: { type: string; parent?: { type: string } | null } | null =
							'node' in descriptor ? descriptor.node : null;
						if (node?.parent?.type === 'SvelteScriptElement') {
							return;
						}
						context.report(descriptor);
					}
				}
			})
		);
	}
});
