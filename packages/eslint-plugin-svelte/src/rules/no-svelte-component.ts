import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { findVariable } from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import type { RuleContext } from '../types.js';

export default createRule('no-svelte-component', {
	meta: {
		docs: {
			description: 'disallow `<svelte:component>`, since components are dynamic in runes mode',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			unexpected:
				'`<svelte:component>` is deprecated. Components are dynamic by default in runes mode.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		const { sourceCode } = context;
		// Outside runes mode `<X>` does not re-render when `X` changes.
		const canFix = getSvelteContext(context)?.runes === true;
		return {
			SvelteElement(node) {
				if (node.kind !== 'special' || node.name.name !== 'svelte:component') {
					return;
				}
				context.report({
					node: node.startTag,
					messageId: 'unexpected',
					*fix(fixer) {
						const thisDirective = node.startTag.attributes.find(
							(attr): attr is AST.SvelteSpecialDirective => attr.type === 'SvelteSpecialDirective'
						);
						if (!canFix || !thisDirective) {
							return;
						}
						const name = getDynamicTagName(context, thisDirective.expression);
						if (name == null) {
							return;
						}
						yield fixer.replaceText(node.name, name);
						const before = sourceCode.text.slice(0, thisDirective.range[0]);
						yield fixer.removeRange([before.trimEnd().length, thisDirective.range[1]]);
						if (node.endTag) {
							yield fixer.replaceText(node.endTag, `</${name}>`);
						}
					}
				});
			}
		};
	}
});

/** Get the tag name that Svelte renders dynamically for the given expression. */
function getDynamicTagName(context: RuleContext, node: TSESTree.Expression): string | null {
	if (node.type === 'Identifier') {
		return /^[A-Z]/u.test(node.name) && isDynamicOrImported(context, node) ? node.name : null;
	}
	// Svelte always treats `<a.b>` as dynamic.
	return getMemberName(node);
}

function getMemberName(node: TSESTree.Expression): string | null {
	if (
		node.type !== 'MemberExpression' ||
		node.computed ||
		node.optional ||
		node.property.type !== 'Identifier'
	) {
		return null;
	}
	const object = node.object.type === 'Identifier' ? node.object.name : getMemberName(node.object);
	return object == null || object.startsWith('$') ? null : `${object}.${node.property.name}`;
}

/**
 * Checks whether `<X>` behaves like `<svelte:component this={X}>`.
 * Svelte does not treat plain variables as dynamic, so `<X>` throws if such a variable is nullish.
 */
function isDynamicOrImported(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = findVariable(context, node)?.defs[0];
	if (!definition) {
		return false;
	}
	if (definition.type !== 'Variable') {
		return definition.type === 'ImportBinding' || definition.type === 'Parameter';
	}
	const declarator = definition.node;
	if ((declarator.parent as unknown as AST.SvelteConstTag | undefined)?.type === 'SvelteConstTag') {
		return true;
	}
	if (declarator.init?.type !== 'CallExpression') {
		return false;
	}
	const { callee } = declarator.init;
	const rune = callee.type === 'MemberExpression' ? callee.object : callee;
	return rune.type === 'Identifier' && ['$state', '$derived', '$props'].includes(rune.name);
}
