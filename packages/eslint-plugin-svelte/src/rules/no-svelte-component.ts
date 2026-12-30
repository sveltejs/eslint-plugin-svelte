import type { AST } from 'svelte-eslint-parser';
import type { Definition, Variable } from '@typescript-eslint/scope-manager';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { findVariable } from '../utils/ast-utils.js';
import { getSvelteCompileWarnings } from '../shared/svelte-compile-warns/index.js';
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
						if (!thisDirective || hasSnippetWithAttributeName(node)) {
							return;
						}
						const name = getDynamicTagName(context, thisDirective.expression);
						const range = getRemovalRange(context, node, thisDirective);
						if (
							name == null ||
							range == null ||
							// Outside runes mode `<X>` does not re-render when `X` changes.
							getSvelteCompileWarnings(context).runes !== true
						) {
							return;
						}
						yield fixer.replaceText(node.name, name);
						yield fixer.removeRange(range);
						if (node.endTag) {
							yield fixer.replaceText(node.endTag, `</${name}>`);
						}
					}
				});
			}
		};
	}
});

/**
 * Gets the range of the directive and the space before it.
 * Returns null if there are comments, or if the parser included other text in the directive.
 */
function getRemovalRange(
	context: RuleContext,
	node: AST.SvelteElement,
	directive: AST.SvelteSpecialDirective
): [number, number] | null {
	const { text } = context.sourceCode;
	const [start, directiveEnd] = directive.range;
	const { expression } = directive;
	// The parser includes the `/` of `this={X}/>` in the directive.
	const end = text[directiveEnd - 1] === '/' ? directiveEnd - 1 : directiveEnd;
	const previousEnd = Math.max(
		node.name.range[1],
		...node.startTag.attributes
			.filter((attr) => attr !== directive && attr.range[0] < start)
			.map((attr) => attr.range[1])
	);
	if (
		previousEnd > start ||
		text.slice(previousEnd, start).trim() ||
		!/^this\s*=\s*["']?\{[\s(]*$/u.test(text.slice(start, expression.range[0])) ||
		!/^[\s)]*\}["']?$/u.test(text.slice(expression.range[1], end))
	) {
		return null;
	}
	return [previousEnd, end];
}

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
	return Boolean(getVariable(context, node)?.defs.some(isRuntimeDefinition));
}

/** Gets the variable that both the expression and the tag name refer to. */
function getVariable(context: RuleContext, node: TSESTree.Identifier): Variable | null {
	const variable = context.sourceCode.scopeManager.scopes
		.flatMap((scope) => scope.references)
		.find((reference) => (reference.identifier as TSESTree.Node) === node)?.resolved;
	// `let:X` or `{@const X}` inside the component may shadow the variable.
	return variable && variable === findVariable(context, node) ? variable : null;
}

/** Svelte removes types and ambient declarations, so they do not declare a variable for it. */
function isRuntimeDefinition(definition: Definition): boolean {
	switch (definition.type as string) {
		case 'Parameter':
			return true;
		case 'Variable':
			return !(definition.parent as TSESTree.VariableDeclaration).declare;
		case 'ClassName':
			return !(definition.node as TSESTree.ClassDeclaration).declare;
		case 'FunctionName':
			return definition.node.type !== 'TSDeclareFunction';
		case 'ImportBinding':
			return (
				(definition.parent as TSESTree.ImportDeclaration).importKind !== 'type' &&
				!(definition.node.type === 'ImportSpecifier' && definition.node.importKind === 'type')
			);
		default:
			return false;
	}
}

/**
 * Checks whether `<X>` behaves like `<svelte:component this={X}>`.
 * Svelte does not treat plain variables and imports as dynamic, so `<X>` throws if they are nullish.
 */
function isDynamicOrComponent(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = getVariable(context, node)?.defs.find(isRuntimeDefinition);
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
