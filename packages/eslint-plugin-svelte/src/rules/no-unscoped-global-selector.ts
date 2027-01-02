import type { Container } from 'postcss';
import type { Node as SelectorNode, Selector } from 'postcss-selector-parser';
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
	'layer',
	'media',
	'scope',
	'starting-style',
	'supports'
]);
/** At-rules in which the selectors do not match elements, or only after SCSS moved them. */
const IGNORED_AT_RULES = new Set(['at-root', 'keyframes', 'mixin']);

type Scope = {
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
				checkChildren(styleContext.sourceAst, [
					{ isScoped: false, isGlobalBlock: false, hasGlobal: false }
				]);
			}
		};

		/** Checks the rules in the given node. `parents` has one scope for each selector of the parent rule. */
		function checkChildren(container: Container, parents: Scope[]): void {
			for (const node of container.nodes ?? []) {
				if (node.type === 'atrule') {
					if (!IGNORED_AT_RULES.has(stripVendorPrefix(node.name))) checkChildren(node, parents);
				} else if (node.type === 'rule') {
					const selectors = parseSelector(node, getSelectorAST)?.nodes;
					if (!selectors) continue;
					const scopes = selectors.map((selector) => {
						const scope = getScope(selector, parents);
						if (scope.hasGlobal && !scope.isScoped && hasStyles(node)) {
							// The selector itself also contains the line break after the previous one.
							const start = getSelectorLoc(selector.first).start;
							const end = getSelectorLoc(selector.last).end;
							context.report({
								loc: { start: start!, end: end! },
								messageId: 'unexpected'
							});
						}
						return scope;
					});
					checkChildren(node, scopes);
				}
			}
		}
	}
});

function getScope(selector: Selector, parents: Scope[]): Scope {
	const isInGlobalBlock = parents.some((parent) => parent.isGlobalBlock);
	return {
		isScoped:
			(!isInGlobalBlock && hasScopedPart(selector)) || parents.every((parent) => parent.isScoped),
		isGlobalBlock: isInGlobalBlock || contains(selector, isGlobalWithoutArguments),
		hasGlobal: parents.some((parent) => parent.hasGlobal) || contains(selector, isGlobal)
	};
}

/** Checks whether the selector needs an element of the component. */
function hasScopedPart(selector: Selector): boolean {
	for (const compound of getCompounds(selector)) {
		// Everything after `:global` is global.
		if (compound.some(isGlobalWithoutArguments)) return false;
		if (
			isScopedCompound(compound) ||
			compound.some(
				(node) =>
					node.type === 'pseudo' &&
					TRANSPARENT_PSEUDO_CLASSES.has(node.value) &&
					node.nodes.length > 0 &&
					node.nodes.every(hasScopedPart)
			)
		) {
			return true;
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
	if (compound.some((node) => node.type === 'nesting' || isPseudo(node, ':root'))) {
		return false;
	}
	return (
		compound.some((node) => SCOPED_TYPES.has(node.type)) ||
		// `:hover` is the same as `*:hover`.
		!(
			compound.some(isGlobal) ||
			(compound.length === 1 && (isPseudo(compound[0], ':is') || isPseudo(compound[0], ':where')))
		)
	);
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
		return (
			node.type === 'atrule' &&
			(STYLE_AT_RULES.has(node.name) || (GROUP_AT_RULES.has(node.name) && hasStyles(node)))
		);
	});
}
