import type { AST } from 'svelte-eslint-parser';
import type { Definition, Variable } from '@typescript-eslint/scope-manager';
import type { TSESTree } from '@typescript-eslint/types';
import semver from 'semver';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import { createRule } from '../utils/index.js';
import { findVariable } from '../utils/ast-utils.js';
import { getSvelteCompileWarnings } from '../shared/svelte-compile-warns/index.js';
import type { RuleContext } from '../types.js';

/**
 * Before Svelte 5.48.3, `<X>` throws on the server if `X` is nullish, unlike `<svelte:component>`.
 */
const supportsNullishComponent = semver.satisfies(SVELTE_VERSION, '>=5.48.3', {
	includePrerelease: true
});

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
		// The fix would leave an unused `svelte-ignore` comment.
		const isIgnored = /\bsvelte[-_]component[-_]deprecated\b/u.test(context.sourceCode.text);
		// This compiles the file, so it runs only if there is something to fix.
		let isRunesMode: boolean | undefined;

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
						if (isIgnored || !thisDirective || hasSnippetWithAttributeName(node)) {
							return;
						}
						const name = getDynamicTagName(context, thisDirective.expression);
						const range = name && getRemovalRange(context, node, thisDirective, name);
						if (!range) {
							return;
						}
						// Outside runes mode `<X>` does not re-render when `X` changes.
						isRunesMode ??= getSvelteCompileWarnings(context).runes === true;
						if (!isRunesMode) {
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
 * Returns null if there are comments, if the parser included other text in the directive, or if the
 * tag may not be valid without the directive.
 */
function getRemovalRange(
	context: RuleContext,
	node: AST.SvelteElement,
	directive: AST.SvelteSpecialDirective,
	name: string
): [number, number] | null {
	const { text } = context.sourceCode;
	const [start, directiveEnd] = directive.range;
	// The parser includes the `/` of `this={X}/>` in the directive.
	const end = text[directiveEnd - 1] === '/' ? directiveEnd - 1 : directiveEnd;
	const others = node.startTag.attributes.filter((attr) => attr !== directive);
	const previousEnd = Math.max(
		node.name.range[1],
		...others.filter((attr) => attr.range[0] < start).map((attr) => attr.range[1])
	);
	if (
		// If `href=/docs/` becomes the last attribute, its `/` can become a part of `/>`.
		others.some((attr) => text[attr.range[1] - 1] === '/') ||
		previousEnd > start ||
		text.slice(previousEnd, start).trim() ||
		// Only quotes, parentheses and spaces can be removed without losing anything.
		text.slice(start, end).replace(/[\s"'()]/gu, '') !== `this={${name}}`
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
	if (node.type === 'Identifier' && isImportedComponent(context, node)) {
		return /^[A-Z]/u.test(node.name) ? node.name : null;
	}
	if (!supportsNullishComponent) {
		return null;
	}
	if (node.type === 'Identifier') {
		return /^[A-Z]/u.test(node.name) && isDynamic(context, node) ? node.name : null;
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
	const variable = findVariable(context, node);
	// `let:X` or `{@const X}` inside the component may shadow the variable.
	return variable?.references.some(
		(reference) => (reference.identifier as TSESTree.Node) === node
	) && !isOutsideDefaultSlot(node, variable)
		? variable
		: null;
}

/**
 * Checks for `<Parent let:X><svelte:component slot="name" this={X} /></Parent>`. In Svelte, `let:X`
 * and `{@const X}` of the default slot do not exist in named slots, but the parser finds them.
 */
function isOutsideDefaultSlot(node: TSESTree.Identifier, variable: Variable): boolean {
	const parent = variable.scope.block as TSESTree.Node | AST.SvelteElement;
	if (parent.type !== 'SvelteElement') {
		return false;
	}
	let child = node as AST.SvelteNode | TSESTree.Node;
	while (child.parent && child.parent !== parent) {
		child = child.parent as AST.SvelteNode | TSESTree.Node;
	}
	return (
		child.type === 'SvelteElement' &&
		child.startTag.attributes.some(
			(attr) => attr.type === 'SvelteAttribute' && attr.key.name === 'slot'
		)
	);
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

/** Checks for the default import of a `.svelte` file, which is always a component. */
function isImportedComponent(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = getVariable(context, node)?.defs.find(isRuntimeDefinition);
	return (
		definition?.type === 'ImportBinding' &&
		definition.node.type === 'ImportDefaultSpecifier' &&
		definition.parent.type === 'ImportDeclaration' &&
		definition.parent.source.value.endsWith('.svelte')
	);
}

/**
 * Checks whether Svelte treats `<X>` as dynamic, like `<svelte:component this={X}>`.
 * It does not do so for plain variables and imports, so `<X>` throws if they are nullish.
 */
function isDynamic(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = getVariable(context, node)?.defs.find(isRuntimeDefinition);
	if (!definition) {
		return false;
	}
	if (definition.type !== 'Variable') {
		return definition.type === 'Parameter';
	}
	const declarator = definition.node;
	if ((declarator.parent as unknown as AST.SvelteConstTag | undefined)?.type === 'SvelteConstTag') {
		return true;
	}
	return (
		declarator.init?.type === 'CallExpression' && isReactiveRune(context, declarator.init.callee)
	);
}

/** Checks for the runes that declare a reactive variable. Others, such as `$state.snapshot`, do not. */
function isReactiveRune(context: RuleContext, callee: TSESTree.Expression): boolean {
	if (callee.type === 'Identifier') {
		return ['$state', '$derived', '$props'].includes(callee.name) && !isStore(context, callee.name);
	}
	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		!callee.optional &&
		callee.object.type === 'Identifier' &&
		callee.property.type === 'Identifier' &&
		['$state.raw', '$derived.by'].includes(`${callee.object.name}.${callee.property.name}`) &&
		!isStore(context, callee.object.name)
	);
}

/**
 * Checks whether the name of a rune reads a store instead, such as `$state` for `const state = writable()`.
 * This follows how Svelte resolves these names.
 */
function isStore(context: RuleContext, runeName: string): boolean {
	const definition = context.sourceCode.scopeManager.scopes
		.filter((scope) => scope.type === 'module' || scope.type === 'global')
		.flatMap((scope) => scope.set.get(runeName.slice(1))?.defs ?? [])
		.find(isRuntimeDefinition);
	if (!definition) {
		return false;
	}
	if (definition.type === 'ImportBinding') {
		// `import { derived } from 'svelte/store'` does not conflict with `$derived()`.
		return !(
			runeName === '$derived' &&
			definition.parent.type === 'ImportDeclaration' &&
			definition.parent.source.value === 'svelte/store'
		);
	}
	const init = definition.type === 'Variable' ? definition.node.init : null;
	if (init?.type !== 'CallExpression') {
		return true;
	}
	const callee = init.callee.type === 'MemberExpression' ? init.callee.object : init.callee;
	// `const state = $state()` is valid, but `let { state } = $props()` may be a store.
	return !(
		callee.type === 'Identifier' &&
		(callee.name === '$state' ||
			callee.name === '$derived' ||
			(callee.name === '$props' && runeName === '$props'))
	);
}
