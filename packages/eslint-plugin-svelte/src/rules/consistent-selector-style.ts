import type { AST } from 'svelte-eslint-parser';
import type { AnyNode } from 'postcss';
import type {
	ClassName as SelectorClass,
	Identifier as SelectorIdentifier,
	Node as SelectorNode,
	Tag as SelectorTag
} from 'postcss-selector-parser';
import { isHTMLElementLike } from '../utils/ast-utils.js';
import { findKnownText } from '../utils/class-names.js';
import { createRule } from '../utils/index.js';
import { parseSelector } from '../utils/css-utils/index.js';
import { ElementOccurenceCount, elementOccurrenceCount } from '../utils/element-occurences.js';
import { stripVendorPrefix } from '../utils/css-utils/index.js';

type HTMLElementLike = AST.SvelteHTMLElement | AST.SvelteSpecialElement;

interface Selections {
	/** The elements by their class or ID */
	known: Map<string, HTMLElementLike[]>;
	/** Whether an element can have a class or ID that is not known, e.g. `class={name}` or `{...props}` */
	hasUnknown: boolean;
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
		const styleContext = sourceCode.parserServices.getStyleContext!();
		if (styleContext.status !== 'success') {
			// There are no selectors to check.
			return {};
		}

		const checkGlobal = context.options[0]?.checkGlobal ?? false;
		const style = context.options[0]?.style ?? ['type', 'id', 'class'];

		const whitelistedClasses: string[] = [];

		const classSelections: Selections = { known: new Map(), hasUnknown: false };
		const idSelections: Selections = { known: new Map(), hasUnknown: false };
		const typeSelections = new Map<string, HTMLElementLike[]>();
		/** `<svelte:element>` can be any element, so type selectors can also match it. */
		let hasSvelteElement = false;

		/**
		 * Adds the class or the ID of an element
		 */
		function addSelection(
			target: Selections,
			element: HTMLElementLike,
			attributeName: 'class' | 'id'
		): void {
			// The last one wins.
			const attribute = findLastAttribute(element, attributeName);
			if (attribute === undefined) {
				return;
			}
			const text =
				attribute.type === 'SvelteSpreadAttribute' ? null : findKnownText(context, attribute);
			if (text === null) {
				target.hasUnknown = true;
				return;
			}
			for (const name of new Set(attributeName === 'class' ? text.split(/\s+/u) : [text])) {
				addToArrayMap(target.known, name, element);
			}
		}

		/**
		 * Checks selectors in a given PostCSS node
		 */
		function checkSelectorsInPostCSSNode(node: AnyNode): void {
			if (node.type === 'rule') {
				const selectorAST = parseSelector(node, getStyleSelectorAST);
				if (selectorAST !== null) {
					checkSelector(selectorAST);
				}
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
		 * Checks whether a given selection could be obtained using a type selector
		 */
		function canUseTypeSelector(selection: HTMLElementLike[]): boolean {
			if (hasSvelteElement) {
				return false;
			}
			if (selection.length === 0) {
				return true;
			}
			return arrayEquals(typeSelections.get(selection[0].name.name) ?? [], selection);
		}

		/**
		 * Checks a class selector
		 */
		function checkClassSelector(node: SelectorClass): void {
			if (classSelections.hasUnknown || whitelistedClasses.includes(node.value)) {
				return;
			}
			const selection = classSelections.known.get(node.value) ?? [];
			for (const styleValue of style) {
				if (styleValue === 'class') {
					return;
				}
				if (styleValue === 'id' && canUseIdSelector(selection)) {
					context.report({
						messageId: 'classShouldBeId',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'type' && canUseTypeSelector(selection)) {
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
			const selection = idSelections.known.get(node.value) ?? [];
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
				if (styleValue === 'type' && !idSelections.hasUnknown && canUseTypeSelector(selection)) {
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
			const selection = typeSelections.get(node.value) ?? [];
			for (const styleValue of style) {
				if (styleValue === 'class') {
					context.report({
						messageId: 'typeShouldBeClass',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'id' && !hasSvelteElement && canUseIdSelector(selection)) {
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
				if (!isHTMLElementLike(node)) {
					return;
				}
				if (node.kind === 'html') {
					addToArrayMap(typeSelections, node.name.name, node);
				} else {
					hasSvelteElement = true;
				}
				addSelection(classSelections, node, 'class');
				addSelection(idSelections, node, 'id');
				for (const attribute of node.startTag.attributes) {
					if (attribute.type === 'SvelteDirective' && attribute.kind === 'Class') {
						whitelistedClasses.push(attribute.key.name.name);
					}
				}
			},
			'Program:exit'() {
				checkSelectorsInPostCSSNode(styleContext.sourceAst);
			}
		};
	}
});

/**
 * Finds the attribute that sets the class or the ID of an element. The last one wins.
 */
function findLastAttribute(
	element: HTMLElementLike,
	name: 'class' | 'id'
): AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteSpreadAttribute | undefined {
	const { attributes } = element.startTag;
	for (let i = attributes.length - 1; i >= 0; i--) {
		const attr = attributes[i];
		if (
			attr.type === 'SvelteSpreadAttribute' ||
			((attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
				attr.key.name.toLowerCase() === name)
		) {
			return attr;
		}
	}
	return undefined;
}

/**
 * Checks whether an at-rule is `@keyframes` (also with a vendor prefix). Keyframe selectors such as `from` or `50%` don't select elements.
 */
function isKeyframesAtRule(name: string): boolean {
	return stripVendorPrefix(name).toLowerCase() === 'keyframes';
}

/**
 * Helper function to add a value to a Map of arrays
 */
function addToArrayMap(
	map: Map<string, HTMLElementLike[]>,
	key: string,
	value: HTMLElementLike
): void {
	const values = map.get(key);
	if (values) {
		values.push(value);
	} else {
		map.set(key, [value]);
	}
}

/**
 * Checks whether a given selection could be obtained using an ID selector
 */
function canUseIdSelector(selection: HTMLElementLike[]): boolean {
	return (
		selection.length === 0 ||
		(selection.length === 1 &&
			elementOccurrenceCount(selection[0]) !== ElementOccurenceCount.ZeroToInf)
	);
}

/**
 * Compares two arrays for item equality
 */
function arrayEquals(array1: HTMLElementLike[], array2: HTMLElementLike[]): boolean {
	return array1.length === array2.length && array1.every((e) => array2.includes(e));
}
