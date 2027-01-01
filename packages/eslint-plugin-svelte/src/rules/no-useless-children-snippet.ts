import { createRule } from '../utils/index.js';

export default createRule('no-useless-children-snippet', {
	meta: {
		docs: {
			description: "disallow explicit children snippet where it's not needed",
			category: 'Best Practices',
			recommended: true
		},
		schema: [],
		messages: {
			uselessSnippet: 'Found an unnecessary children snippet.'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['5']
			}
		]
	},
	create(context) {
		return {
			SvelteSnippetBlock(node) {
				if (
					node.parent.type === 'SvelteElement' &&
					(node.parent.kind === 'component' ||
						(node.parent.kind === 'special' &&
							['svelte:component', 'svelte:self'].includes(node.parent.name.name))) &&
					node.id.name === 'children' &&
					node.params.length === 0
				) {
					context.report({ node, messageId: 'uselessSnippet' });
				}
			}
		};
	}
});
