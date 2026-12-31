import type { AST } from 'svelte-eslint-parser';
import type { AnyNode } from 'postcss';
import type {
	ClassName as SelectorClass,
	Identifier as SelectorIdentifier,
	Node as SelectorNode,
	Tag as SelectorTag
} from 'postcss-selector-parser';
import { findClassesInAttribute } from '../utils/ast-utils.js';
import {
	extractExpressionPrefixLiteral,
	extractExpressionSuffixLiteral
} from '../utils/expression-affixes.js';
import type { RuleContext } from '../types.js';
import { createRule } from '../utils/index.js';
import { ElementOccurenceCount, elementOccurrenceCount } from '../utils/element-occurences.js';

interface Selections {
	exact: Map<string, AST.SvelteHTMLElement[]>;
	// [prefix, suffix]
	affixes: Map<[string | null, string | null], AST.SvelteHTMLElement[]>;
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

		const whitelistedClasses: string[] = [];

		const selections: {
			class: Selections;
			id: Selections;
			type: Map<string, AST.SvelteHTMLElement[]>;
		} = {
			class: {
				exact: new Map(),
				affixes: new Map(),
				universalSelector: false
			},
			id: {
				exact: new Map(),
				affixes: new Map(),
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
					node.type === 'atrule') &&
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
			if (selections.class.universalSelector || whitelistedClasses.includes(node.value)) {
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
			if (selections.id.universalSelector) {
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
						whitelistedClasses.push(attribute.key.name.name);
					}
					for (const className of findClassesInAttribute(attribute)) {
						addToArrayMap(selections.class.exact, className, node);
					}
					if (attribute.type !== 'SvelteAttribute') {
						continue;
					}
					if (attribute.key.name !== 'class' && attribute.key.name !== 'id') {
						continue;
					}
					const target = selections[attribute.key.name];
					for (const [index, value] of attribute.value.entries()) {
						if (value.type === 'SvelteMustacheTag') {
							const affixes = extractAffixes(context, attribute.value, index);
							if (affixes === null) {
								target.universalSelector = true;
							} else {
								addToArrayMap(target.affixes, affixes, node);
							}
						} else if (attribute.key.name === 'id' && attribute.value.length === 1) {
							addToArrayMap(target.exact, value.value, node);
						}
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
 * Extracts the known prefix and suffix of the class name or ID that contains the expression at the given index,
 * including any literal text touching the expression. Returns null if the name could be anything.
 */
function extractAffixes(
	context: RuleContext,
	values: AST.SvelteAttribute['value'],
	index: number
): [string | null, string | null] | null {
	const value = values[index];
	if (value.type !== 'SvelteMustacheTag') {
		return null;
	}
	const expressionPrefix = extractExpressionPrefixLiteral(context, value.expression);
	const expressionSuffix = extractExpressionSuffixLiteral(context, value.expression);
	if (/\s/u.test(`${expressionPrefix ?? ''}${expressionSuffix ?? ''}`)) {
		// The expression may contain multiple names.
		return null;
	}
	const textBefore = extractTouchingText(values, index, -1);
	const textAfter = extractTouchingText(values, index, 1);
	const prefix =
		textBefore === null || expressionPrefix === null ? null : textBefore + expressionPrefix;
	const suffix =
		textAfter === null || expressionSuffix === null ? null : expressionSuffix + textAfter;
	return prefix === null && suffix === null ? null : [prefix, suffix];
}

/**
 * Extracts the literal text between the expression at the given index and the closest whitespace (or the end of the attribute) in the given direction.
 * Returns null if there is another expression before the whitespace.
 */
function extractTouchingText(
	values: AST.SvelteAttribute['value'],
	index: number,
	direction: -1 | 1
): string | null {
	const neighbor = values[index + direction];
	if (neighbor === undefined) {
		return '';
	}
	if (neighbor.type !== 'SvelteLiteral') {
		return null;
	}
	const tokens = neighbor.value.split(/\s+/u);
	if (tokens.length === 1 && values[index + 2 * direction] !== undefined) {
		return null;
	}
	return direction === -1 ? tokens[tokens.length - 1] : tokens[0];
}

/**
 * Finds all nodes in selections that could be matched by key
 */
function matchSelection(selections: Selections, key: string): [AST.SvelteHTMLElement, boolean][] {
	const selection = (selections.exact.get(key) ?? []).map<[AST.SvelteHTMLElement, boolean]>(
		(elem) => [elem, true]
	);
	selections.affixes.forEach((nodes, [prefix, suffix]) => {
		if ((prefix === null || key.startsWith(prefix)) && (suffix === null || key.endsWith(suffix))) {
			selection.push(...nodes.map<[AST.SvelteHTMLElement, boolean]>((elem) => [elem, false]));
		}
	});
	return selection;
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
	if (
		selection.some(
			([elem, exact]) => !exact && elementOccurrenceCount(elem) === ElementOccurenceCount.ZeroToInf
		)
	) {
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
