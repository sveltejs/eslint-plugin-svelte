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
						const { attributes } = node.startTag;
						const thisDirective = attributes.find(
							(attr): attr is AST.SvelteSpecialDirective => attr.type === 'SvelteSpecialDirective'
						);
						if (!canFix || !thisDirective || hasSnippetWithAttributeName(node)) {
							return;
						}
						const name = getDynamicTagName(context, thisDirective.expression);
						const directiveText = sourceCode.getText(thisDirective);
						if (name == null || directiveText.includes('/*') || directiveText.includes('//')) {
							return;
						}
						yield fixer.replaceText(node.name, name);

						const previous = attributes[attributes.indexOf(thisDirective) - 1] ?? node.name;
						const start = thisDirective.range[0];
						// The parser includes the `/` of `this={X}/>` in the directive.
						const end = thisDirective.range[1] - (directiveText.endsWith('/') ? 1 : 0);
						// There may be a comment before the directive.
						const isAfterSpace = sourceCode.text.slice(previous.range[1], start).trim() === '';
						yield fixer.removeRange([isAfterSpace ? previous.range[1] : start, end]);

						if (node.endTag) {
							yield fixer.replaceText(node.endTag, `</${name}>`);
						}
					}
				});
			}
		};
	}
});

/** Svelte allows this for `<svelte:component>`, but not for `<X>`. */
function hasSnippetWithAttributeName(node: AST.SvelteElement): boolean {
	const snippetNames = node.children.flatMap((child) =>
		child.type === 'SvelteSnippetBlock' ? [child.id.name] : []
	);
	return node.startTag.attributes.some(
		(attr) =>
			((attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
				snippetNames.includes(attr.key.name)) ||
			(attr.type === 'SvelteDirective' &&
				attr.kind === 'Binding' &&
				snippetNames.includes(attr.key.name.name))
	);
}

/** Get the tag name that Svelte renders dynamically for the given expression. */
function getDynamicTagName(context: RuleContext, node: TSESTree.Expression): string | null {
	if (node.type === 'Identifier') {
		return /^[A-Z]/u.test(node.name) && isDynamicOrComponent(context, node) ? node.name : null;
	}
	return getMemberName(context, node);
}

/** Svelte treats `<a.b>` as dynamic if `a` is declared in the component. */
function getMemberName(context: RuleContext, node: TSESTree.Expression): string | null {
	if (
		node.type !== 'MemberExpression' ||
		node.computed ||
		node.optional ||
		node.property.type !== 'Identifier'
	) {
		return null;
	}
	const { object } = node;
	let objectName: string | null;
	if (object.type === 'Identifier') {
		// The tag name of `<a.b>` cannot start with `_` or `$`.
		objectName =
			/^\p{ID_Start}/u.test(object.name) && isDeclared(context, object) ? object.name : null;
	} else {
		objectName = getMemberName(context, object);
	}
	return objectName && `${objectName}.${node.property.name}`;
}

function isDeclared(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = findVariable(context, node)?.defs[0];
	return (
		definition != null &&
		// `declare const a` does not exist at runtime.
		!(definition.type === 'Variable' && definition.parent.declare)
	);
}

/**
 * Checks whether `<X>` behaves like `<svelte:component this={X}>`.
 * Svelte does not treat plain variables and imports as dynamic, so `<X>` throws if they are nullish.
 */
function isDynamicOrComponent(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = findVariable(context, node)?.defs[0];
	if (!definition) {
		return false;
	}
	if (definition.type === 'ImportBinding') {
		// The default export of a `.svelte` file is always a component.
		return (
			definition.node.type === 'ImportDefaultSpecifier' &&
			definition.parent.type === 'ImportDeclaration' &&
			definition.parent.source.value.endsWith('.svelte')
		);
	}
	if (definition.type !== 'Variable') {
		return definition.type === 'Parameter';
	}
	const declarator = definition.node;
	if ((declarator.parent as unknown as AST.SvelteConstTag | undefined)?.type === 'SvelteConstTag') {
		return true;
	}
	return declarator.init?.type === 'CallExpression' && isReactiveRune(declarator.init.callee);
}

/** Checks for the runes that declare a reactive variable. Others, such as `$state.snapshot`, do not. */
function isReactiveRune(callee: TSESTree.Expression): boolean {
	if (callee.type === 'Identifier') {
		return ['$state', '$derived', '$props'].includes(callee.name);
	}
	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		!callee.optional &&
		callee.object.type === 'Identifier' &&
		callee.property.type === 'Identifier' &&
		['$state.raw', '$derived.by'].includes(`${callee.object.name}.${callee.property.name}`)
	);
}
