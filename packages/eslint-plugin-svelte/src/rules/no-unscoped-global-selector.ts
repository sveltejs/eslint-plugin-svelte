import type { Container } from 'postcss';
import type { Combinator, Node as SelectorNode, Pseudo, Selector } from 'postcss-selector-parser';
import { createRule } from '../utils/index.js';
import { parseSelector, stripVendorPrefix } from '../utils/css-utils/index.js';

/** The selectors that Svelte limits to the elements of the component. */
const SCOPED_TYPES = new Set(['class', 'id', 'tag', 'attribute', 'universal']);
/** An element matches these only if it matches, or contains, an element that matches the argument. */
const TRANSPARENT_PSEUDO_CLASSES = new Set([':is', ':where', ':has']);
/** At-rules that add styles to the rule around them. */
const STYLE_AT_RULES = new Set(['apply', 'extend', 'include']);
/** At-rules that can contain styles of the rule around them. */
const GROUP_AT_RULES = new Set([
	'container',
	'each',
	'else',
	'for',
	'if',
	'layer',
	'media',
	'scope',
	'starting-style',
	'supports',
	'while'
]);
/** At-rules in which the selectors do not match elements, or only after SCSS moved them. */
const IGNORED_AT_RULES = new Set(['at-root', 'keyframes', 'mixin']);

type Scope = {
	selector: Selector;
	/** Whether the rule only matches inside of, or together with, an element of the component. */
	isScoped: boolean;
	/** Whether nested rules are global, because of `:global` without arguments. */
	isGlobalBlock: boolean;
	/** Whether the selector or a parent selector has `:global`. */
	hasGlobal: boolean;
};

export default createRule('no-unscoped-global-selector', {
	meta: {
		docs: {
			description: 'disallow `:global` selectors that are not limited to the component',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'This selector applies to the whole app. Combine it with an element of this component, e.g. `.wrapper :global(.foo)`, or move it to a global CSS file.'
		},
		type: 'suggestion'
	},
	create(context) {
		const { getStyleContext, getStyleSelectorAST, styleSelectorNodeLoc } =
			context.sourceCode.parserServices;
		if (!getStyleContext || !getStyleSelectorAST || !styleSelectorNodeLoc) {
			return {};
		}
		const getSelectorAST = getStyleSelectorAST;
		const getSelectorLoc = styleSelectorNodeLoc;

		return {
			'Program:exit'() {
				const styleContext = getStyleContext();
				if (styleContext.status !== 'success') return;
				checkChildren(styleContext.sourceAst, [], styleContext.sourceLang === 'scss');
			}
		};

		/** Checks the rules in the given node. `parents` has the scopes of the selectors of the parent rule. */
		function checkChildren(container: Container, parents: Scope[], isSCSS: boolean): void {
			for (const node of container.nodes ?? []) {
				if (node.type === 'atrule') {
					if (!IGNORED_AT_RULES.has(stripVendorPrefix(node.name.toLowerCase()))) {
						checkChildren(node, parents, isSCSS);
					}
				} else if (node.type === 'rule') {
					const selectors = parseSelector(node, getSelectorAST)?.nodes;
					if (!selectors) continue;
					const canApply = hasStyles(node);
					const scopes = selectors.flatMap((selector) => {
						const { first, last } = selector;
						// The selector is empty in `.a, , .b {}`.
						if (!first || !last) return [];
						const selectorScopes = isSCSS
							? resolveNesting(selector, parents).map((resolved) => getScope(resolved, []))
							: [getScope(selector, parents)];
						if (canApply && selectorScopes.some((scope) => scope.hasGlobal && !scope.isScoped)) {
							// The selector itself also contains the line break after the previous one.
							const start = getSelectorLoc(first).start!;
							const end = getSelectorLoc(last).end!;
							context.report({ loc: { start, end }, messageId: 'unexpected' });
						}
						return selectorScopes;
					});
					checkChildren(node, scopes, isSCSS);
				}
			}
		}
	}
});

/** Adds the parent selectors to the selector like Sass, which does this before Svelte reads the styles. */
function resolveNesting(selector: Selector, parents: Scope[]): Selector[] {
	if (parents.length === 0) return [selector];
	if (contains(selector, isNesting)) return replaceNesting(selector, parents);
	return parents.map((parent) =>
		withNodes(selector, [
			...parent.selector.nodes,
			{ type: 'combinator', value: ' ' } as Combinator,
			...selector.nodes
		])
	);
}

function replaceNesting(selector: Selector, parents: Scope[]): Selector[] {
	const nodes = selector.nodes.map((node) =>
		node.type === 'pseudo' && contains(node, isNesting)
			? withNodes(
					node,
					node.nodes.flatMap((child) => replaceNesting(child, parents))
				)
			: node
	);
	if (!nodes.some(isNesting)) return [withNodes(selector, nodes)];
	return parents.map((parent) =>
		withNodes(
			selector,
			nodes.flatMap((node) => (isNesting(node) ? parent.selector.nodes : node))
		)
	);
}

function withNodes<T extends Selector | Pseudo>(node: T, nodes: T['nodes']): T {
	return Object.assign(Object.create(node), { nodes });
}

function getScope(selector: Selector, parents: Scope[]): Scope {
	const isInGlobalBlock = parents.some((parent) => parent.isGlobalBlock);
	const isParentScoped = parents.length > 0 && parents.every((parent) => parent.isScoped);
	return {
		selector,
		isScoped:
			requiresComponent(selector, isParentScoped, isInGlobalBlock) ||
			// Without `&`, the parent selector is added at the start.
			(isParentScoped && !contains(selector, isNesting)),
		isGlobalBlock: isInGlobalBlock || contains(selector, isGlobalWithoutArguments),
		hasGlobal: parents.some((parent) => parent.hasGlobal) || contains(selector, isGlobal)
	};
}

/**
 * Checks whether the selector needs an element of the component.
 * In global parts, only `&` can stand for such an element.
 */
function requiresComponent(
	selector: Selector,
	isParentScoped: boolean,
	isGlobalPart: boolean
): boolean {
	let isGlobalCompound = isGlobalPart;
	for (const compound of getCompounds(selector)) {
		// Everything after `:global` is global.
		isGlobalCompound ||= compound.some(isGlobalWithoutArguments);
		if (isParentScoped && compound.some(isNesting)) return true;
		const isRoot = compound.some((node) => isPseudo(node, ':root'));
		if (!isGlobalCompound && !isRoot && isScopedCompound(compound)) return true;
		for (const node of compound) {
			if (node.type !== 'pseudo' || node.nodes.length === 0) continue;
			if (!isGlobal(node) && !TRANSPARENT_PSEUDO_CLASSES.has(node.value)) continue;
			const isGlobalArgument =
				isGlobalCompound ||
				isGlobal(node) ||
				// Of a selector with `:root`, Svelte only changes the argument of `:has()`.
				(isRoot && node.value !== ':has');
			if (node.nodes.every((child) => requiresComponent(child, isParentScoped, isGlobalArgument))) {
				return true;
			}
		}
	}
	return false;
}

/** Splits the selector at its combinators. */
function getCompounds(selector: Selector): SelectorNode[][] {
	const compounds: SelectorNode[][] = [[]];
	for (const node of selector.nodes) {
		if (node.type === 'combinator') compounds.push([]);
		else if (node.type !== 'comment') compounds.at(-1)!.push(node);
	}
	return compounds.filter((compound) => compound.length > 0);
}

/** Checks whether Svelte adds its class to the selector. */
function isScopedCompound(compound: SelectorNode[]): boolean {
	// Svelte does not change `&.a`.
	if (compound.some(isNesting)) return false;
	return (
		compound.some((node) => SCOPED_TYPES.has(node.type)) ||
		// `:hover` is the same as `*:hover`.
		!(
			isGlobal(compound[0]) ||
			(compound.length === 1 && (isPseudo(compound[0], ':is') || isPseudo(compound[0], ':where')))
		)
	);
}

function isNesting(node: SelectorNode): boolean {
	return node.type === 'nesting';
}

function isPseudo(node: SelectorNode, name: string): boolean {
	return node.type === 'pseudo' && node.value === name;
}

function isGlobal(node: SelectorNode): boolean {
	return isPseudo(node, ':global');
}

function isGlobalWithoutArguments(node: SelectorNode): boolean {
	return node.type === 'pseudo' && node.value === ':global' && node.nodes.length === 0;
}

function contains(node: SelectorNode, predicate: (node: SelectorNode) => boolean): boolean {
	return (
		predicate(node) || ('nodes' in node && node.nodes.some((child) => contains(child, predicate)))
	);
}

/** Checks whether the rule itself has styles, including the ones in nested at-rules. */
function hasStyles(container: Container): boolean {
	return (container.nodes ?? []).some((node) => {
		// `$name: value` only sets a variable of SCSS.
		if (node.type === 'decl') return !node.prop.startsWith('$');
		// `font: { size: 1rem; }` in SCSS
		if (node.type === 'rule') return node.selector.endsWith(':') && hasStyles(node);
		if (node.type !== 'atrule') return false;
		const name = node.name.toLowerCase();
		return STYLE_AT_RULES.has(name) || (GROUP_AT_RULES.has(name) && hasStyles(node));
	});
}
