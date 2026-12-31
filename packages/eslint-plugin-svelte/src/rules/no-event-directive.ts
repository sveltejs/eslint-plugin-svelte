import { createRule } from '../utils/index.js';

export default createRule('no-event-directive', {
	meta: {
		docs: {
			description: 'disallow `on:` directives in favor of event attributes and callback props',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'`on:{{name}}` is deprecated. Use event attributes on elements and callback props on components instead.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		return {
			SvelteDirective(node) {
				if (node.kind !== 'EventHandler') return;
				context.report({
					node,
					messageId: 'unexpected',
					data: { name: node.key.name.name }
				});
			}
		};
	}
});
