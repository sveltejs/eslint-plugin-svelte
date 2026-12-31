import type { AST } from 'svelte-eslint-parser';
import type { AnyNode } from 'postcss';
import type {
	ClassName as SelectorClass,
	Identifier as SelectorIdentifier,
	Node as SelectorNode,
	Tag as SelectorTag
} from 'postcss-selector-parser';
import { extractAttributeNames } from '../utils/attribute-names.js';
import { createRule } from '../utils/index.js';
import { ElementOccurenceCount, elementOccurrenceCount } from '../utils/element-occurences.js';
import { stripVendorPrefix } from '../utils/css-utils/index.js';

interface Selections {
	exact: Map<string, AST.SvelteHTMLElement[]>;
	// Names that an element has only for some values, so another selector cannot replace them.
	conditional: Set<string>;
	partial: { prefix: string; suffix: string; element: AST.SvelteHTMLElement }[];
	universalSelector: boolean;
}

export default createRule('consistent-selector-style', {
	meta: {
		docs: {
			description: 'enforce a consistent style for CSS selectors',
			category: 'Stylistic Issues',
			recommended: false,
			conflictWithPrettier: false
		},
		schema: [
			{
				type: 'object',
				properties: {
					checkGlobal: {
						type: 'boolean'
					},
					style: {
						type: 'array',
						items: {
							enum: ['class', 'id', 'type']
						},
						maxItems: 3,
						uniqueItems: true
					}
				},
				additionalProperties: false
			}
		],
		messages: {
			classShouldBeId: 'Selector should select by ID instead of class',
			classShouldBeType: 'Selector should select by element type instead of class',
			idShouldBeClass: 'Selector should select by class instead of ID',
			idShouldBeType: 'Selector should select by element type instead of ID',
			typeShouldBeClass: 'Selector should select by class instead of element type',
			typeShouldBeId: 'Selector should select by ID instead of element type'
		},
		type: 'suggestion'
	},
	create(context) {
		const sourceCode = context.sourceCode;
		if (
			!sourceCode.parserServices.isSvelte ||
			sourceCode.parserServices.getStyleSelectorAST === undefined ||
			sourceCode.parserServices.styleSelectorNodeLoc === undefined
		) {
			return {};
		}
		const getStyleSelectorAST = sourceCode.parserServices.getStyleSelectorAST;
		const styleSelectorNodeLoc = sourceCode.parserServices.styleSelectorNodeLoc;

		const checkGlobal = context.options[0]?.checkGlobal ?? false;
		const style = context.options[0]?.style ?? ['type', 'id', 'class'];

		const selections: {
			class: Selections;
			id: Selections;
			type: Map<string, AST.SvelteHTMLElement[]>;
		} = {
			class: {
				exact: new Map(),
				conditional: new Set(),
				partial: [],
				universalSelector: false
			},
			id: {
				exact: new Map(),
				conditional: new Set(),
				partial: [],
				universalSelector: false
			},
			type: new Map()
		};

		/**
		 * Checks selectors in a given PostCSS node
		 */
		function checkSelectorsInPostCSSNode(node: AnyNode): void {
			if (node.type === 'rule') {
				checkSelector(getStyleSelectorAST(node));
			}
			if (
				(node.type === 'root' ||
					(node.type === 'rule' && (node.selector !== ':global' || checkGlobal)) ||
					(node.type === 'atrule' && !isKeyframesAtRule(node.name))) &&
				node.nodes !== undefined
			) {
				node.nodes.flatMap((node) => checkSelectorsInPostCSSNode(node));
			}
		}

		/**
		 * Checks an individual selector
		 */
		function checkSelector(node: SelectorNode): void {
			if (node.type === 'class') {
				checkClassSelector(node);
			}
			if (node.type === 'id') {
				checkIdSelector(node);
			}
			if (node.type === 'tag') {
				checkTypeSelector(node);
			}
			if (
				(node.type === 'pseudo' && (node.value !== ':global' || checkGlobal)) ||
				node.type === 'root' ||
				node.type === 'selector'
			) {
				node.nodes.flatMap((node) => checkSelector(node));
			}
		}

		/**
		 * Checks a class selector
		 */
		function checkClassSelector(node: SelectorClass): void {
			if (selections.class.universalSelector || selections.class.conditional.has(node.value)) {
				return;
			}
			const selection = matchSelection(selections.class, node.value);
			for (const styleValue of style) {
				if (styleValue === 'class') {
					return;
				}
				if (styleValue === 'id' && canUseIdSelector(selection.map(([elem]) => elem))) {
					context.report({
						messageId: 'classShouldBeId',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'type' && canUseTypeSelector(selection, selections.type)) {
					context.report({
						messageId: 'classShouldBeType',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
			}
		}

		/**
		 * Checks an ID selector
		 */
		function checkIdSelector(node: SelectorIdentifier): void {
			if (selections.id.universalSelector || selections.id.conditional.has(node.value)) {
				return;
			}
			const selection = matchSelection(selections.id, node.value);
			for (const styleValue of style) {
				if (styleValue === 'class') {
					context.report({
						messageId: 'idShouldBeClass',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'id') {
					return;
				}
				if (styleValue === 'type' && canUseTypeSelector(selection, selections.type)) {
					context.report({
						messageId: 'idShouldBeType',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
			}
		}

		/**
		 * Checks a type selector
		 */
		function checkTypeSelector(node: SelectorTag): void {
			const selection = selections.type.get(node.value) ?? [];
			for (const styleValue of style) {
				if (styleValue === 'class') {
					context.report({
						messageId: 'typeShouldBeClass',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'id' && canUseIdSelector(selection)) {
					context.report({
						messageId: 'typeShouldBeId',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'type') {
					return;
				}
			}
		}

		return {
			SvelteElement(node) {
				if (node.kind !== 'html') {
					return;
				}
				addToArrayMap(selections.type, node.name.name, node);
				for (const attribute of node.startTag.attributes) {
					if (attribute.type === 'SvelteDirective' && attribute.kind === 'Class') {
						selections.class.conditional.add(attribute.key.name.name);
					}
					if (
						(attribute.type !== 'SvelteAttribute' &&
							attribute.type !== 'SvelteShorthandAttribute') ||
						(attribute.key.name !== 'class' && attribute.key.name !== 'id')
					) {
						continue;
					}
					const target = selections[attribute.key.name];
					const names = extractAttributeNames(context, attribute);
					for (const { name } of names.exact) {
						addToArrayMap(target.exact, name, node);
					}
					for (const name of names.conditional) {
						target.conditional.add(name);
					}
					for (const { prefix, suffix } of names.partial) {
						target.partial.push({ prefix, suffix, element: node });
					}
					if (names.hasUnknown) {
						target.universalSelector = true;
					}
				}
			},
			'Program:exit'() {
				const styleContext = sourceCode.parserServices.getStyleContext!();
				if (
					styleContext.status !== 'success' ||
					sourceCode.parserServices.getStyleSelectorAST === undefined
				) {
					return;
				}
				checkSelectorsInPostCSSNode(styleContext.sourceAst);
			}
		};
	}
});

/**
 * Checks whether an at-rule is `@keyframes` (also with a vendor prefix). Keyframe selectors such as `from` or `50%` don't select elements.
 */
function isKeyframesAtRule(name: string): boolean {
	return stripVendorPrefix(name).toLowerCase() === 'keyframes';
}

/**
 * Helper function to add a value to a Map of arrays
 */
function addToArrayMap<T>(
	map: Map<T, AST.SvelteHTMLElement[]>,
	key: T,
	value: AST.SvelteHTMLElement
): void {
	map.set(key, (map.get(key) ?? []).concat(value));
}

/**
 * Finds all elements that could be matched by key, and whether each of them is certain to match
 */
function matchSelection(selections: Selections, key: string): [AST.SvelteHTMLElement, boolean][] {
	const selection = new Map<AST.SvelteHTMLElement, boolean>();
	for (const { prefix, suffix, element } of selections.partial) {
		if (
			key.length >= prefix.length + suffix.length &&
			key.startsWith(prefix) &&
			key.endsWith(suffix)
		) {
			selection.set(element, false);
		}
	}
	for (const element of selections.exact.get(key) ?? []) {
		selection.set(element, true);
	}
	return [...selection];
}

/**
 * Checks whether a given selection could be obtained using an ID selector
 */
function canUseIdSelector(selection: AST.SvelteHTMLElement[]): boolean {
	return (
		selection.length === 0 ||
		(selection.length === 1 &&
			elementOccurrenceCount(selection[0]) !== ElementOccurenceCount.ZeroToInf)
	);
}

/**
 * Checks whether a given selection could be obtained using a type selector
 */
function canUseTypeSelector(
	selection: [AST.SvelteHTMLElement, boolean][],
	typeSelections: Map<string, AST.SvelteHTMLElement[]>
): boolean {
	const types = new Set(selection.map(([node]) => node.name.name));
	if (types.size > 1) {
		return false;
	}
	if (types.size < 1) {
		return true;
	}
	if (selection.some(([, exact]) => !exact)) {
		// The type selector would also match when the element does not have the class or ID.
		return false;
	}
	const type = [...types][0];
	const typeSelection = typeSelections.get(type);
	return (
		typeSelection !== undefined &&
		arrayEquals(
			typeSelection,
			selection.map(([elem]) => elem)
		)
	);
}

/**
 * Compares two arrays for item equality
 */
function arrayEquals(array1: AST.SvelteHTMLElement[], array2: AST.SvelteHTMLElement[]): boolean {
	return array1.length === array2.length && array1.every((e) => array2.includes(e));
}
