import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';

export default createRule('no-index-as-each-key', {
	meta: {
		docs: {
			description: 'disallow using the index as the key of an `{#each}` block',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'Do not use the index as a key. It does not identify the item, so the state of the elements stays at the same position when items move. Use a unique value of the item.'
		},
		type: 'suggestion'
	},
	create(context) {
		const { sourceCode } = context;
		return {
			SvelteEachBlock(node: AST.SvelteEachBlock) {
				if (!node.key || !node.index || !node.context) return;
				const { context: item, index: indexNode } = node;
				// The scope also has the variables of `{@const}` and `{#snippet}`.
				const variables = (sourceCode.scopeManager.acquire(node as never)?.variables ?? []).filter(
					({ defs }) =>
						defs.some(
							({ name }) =>
								name.range[0] === indexNode.range[0] ||
								(item.range[0] <= name.range[0] && name.range[1] <= item.range[1])
						)
				);
				const index = variables.find(({ defs }) =>
					defs.some(({ name }) => name.range[0] === indexNode.range[0])
				);
				// If the block does not use the item, it does not matter which item an element belongs to.
				const usesItem = variables.some(
					(variable) => variable !== index && variable.references.length > 0
				);
				if (usesItem && index && isIndex(node.key as TSESTree.Node)) {
					context.report({ node: node.key, messageId: 'unexpected' });
				}

				/** Checks for the index, and for a string or another number that is made from it. */
				function isIndex(node: TSESTree.Node): boolean {
					switch (node.type) {
						case 'Identifier':
							return index!.references.some(({ identifier }) => identifier === node);
						case 'TemplateLiteral':
							return (
								node.expressions.some(isIndex) &&
								node.expressions.every(
									(expression) => isIndex(expression) || isFromOutside(expression)
								)
							);
						case 'BinaryExpression':
							return (
								node.operator === '+' &&
								((isIndex(node.left) && node.right.type === 'Literal') ||
									(node.left.type === 'Literal' && isIndex(node.right)))
							);
						case 'CallExpression':
							// `index.toString()` and `String(index)`
							return node.callee.type === 'MemberExpression'
								? getPropertyName(node.callee) === 'toString' && isIndex(node.callee.object)
								: node.callee.type === 'Identifier' &&
										node.callee.name === 'String' &&
										node.arguments.length === 1 &&
										isIndex(node.arguments[0]);
						default:
							return false;
					}
				}

				/** Checks whether the value is the same for all items. */
				function isFromOutside({ range }: TSESTree.Node): boolean {
					return !variables.some(({ references }) =>
						references.some(
							({ identifier }) => range[0] <= identifier.range[0] && identifier.range[1] <= range[1]
						)
					);
				}
			}
		};
	}
});
