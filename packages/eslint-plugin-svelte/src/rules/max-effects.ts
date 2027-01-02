import type { TSESTree } from '@typescript-eslint/types';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';

const DEFAULT_MAX = 4;

export default createRule('max-effects', {
	meta: {
		docs: {
			description: 'enforce a maximum number of `$effect` calls in a component',
			category: 'Best Practices',
			recommended: false
		},
		schema: [
			{
				type: 'object',
				properties: {
					max: { type: 'integer', minimum: 0 }
				},
				additionalProperties: false
			}
		],
		messages: {
			tooMany:
				'This component has too many effects ({{count}}). Maximum allowed is {{max}}. Use `$derived` or event handlers instead, or split the component.'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['5'],
				svelteFileTypes: ['.svelte'],
				runes: [true, 'undetermined']
			}
		]
	},
	create(context) {
		const max: number = context.options[0]?.max ?? DEFAULT_MAX;
		const effects: TSESTree.CallExpression[] = [];

		return {
			CallExpression(node: TSESTree.CallExpression) {
				if (isEffect(node.callee)) effects.push(node);
			},
			'Program:exit'() {
				if (effects.length <= max) return;
				context.report({
					node: effects[max].callee,
					messageId: 'tooMany',
					data: { count: String(effects.length), max: String(max) }
				});
			}
		};
	}
});

/** Checks for `$effect` and `$effect.pre`. */
function isEffect(callee: TSESTree.Expression): boolean {
	return callee.type === 'MemberExpression'
		? callee.object.type === 'Identifier' &&
				callee.object.name === '$effect' &&
				getPropertyName(callee) === 'pre'
		: callee.type === 'Identifier' && callee.name === '$effect';
}
