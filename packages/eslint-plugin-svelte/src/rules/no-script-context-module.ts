import { createRule } from '../utils/index.js';
import { findAttribute, getStaticAttributeValue } from '../utils/ast-utils.js';

export default createRule('no-script-context-module', {
	meta: {
		docs: {
			description: 'disallow `<script context="module">` in favor of `<script module>`',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			unexpected: '`context="module"` is deprecated. Use the `module` attribute instead.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		return {
			SvelteScriptElement(node) {
				const attribute = findAttribute(node, 'context');
				if (!attribute || getStaticAttributeValue(attribute) !== 'module') {
					return;
				}
				context.report({
					node: attribute,
					messageId: 'unexpected',
					fix: (fixer) =>
						findAttribute(node, 'module') ? null : fixer.replaceText(attribute, 'module')
				});
			}
		};
	}
});
