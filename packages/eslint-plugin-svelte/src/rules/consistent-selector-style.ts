import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AnyNode } from 'postcss';
import type {
	ClassName as SelectorClass,
	Identifier as SelectorIdentifier,
	Node as SelectorNode,
	Tag as SelectorTag
} from 'postcss-selector-parser';
import { FindVariableContext, isHTMLElementLike } from '../utils/ast-utils.js';
import { createRule } from '../utils/index.js';
import { parseSelector, stripVendorPrefix } from '../utils/css-utils/index.js';
import { ElementOccurenceCount, elementOccurrenceCount } from '../utils/element-occurences.js';

/** Whether an element matches a class, ID or type selector */
enum Match {
	Never,
	/** Only because a part of the text is not known, e.g. `class={name}` or `{...props}` */
	Unknown,
	/** The known part of the text fits, e.g. `.state-error` and `class={'state-' + status}` */
	Maybe,
	Always
}

interface RenderedElement {
	node: AST.SvelteElement;
	/**
	 * All the texts that the attribute or the tag name can have. Each text is a list of tokens, and
	 * only `class` can have more than one token.
	 */
	tokens: { class: string[][]; id: string[][]; type: string[][] };
}

interface SelectorMatch {
	element: RenderedElement;
	match: Match;
}

/** Stands for text that is not known. A selector can't have this character. */
const UNKNOWN = '\0';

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

		const elements: RenderedElement[] = [];

		/** The values of the constant variables, by declaration */
		const variableValues = new Map<TSESTree.VariableDeclarator, number | string>();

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
		 * Returns all the texts that an attribute can have. Unknown parts are replaced with `UNKNOWN`.
		 */
		function getAttributeTexts(
			element: AST.SvelteElement,
			attributeName: 'class' | 'id'
		): string[] {
			let texts = [''];
			for (const attribute of element.startTag.attributes) {
				if (
					attribute.type === 'SvelteAttribute' &&
					attribute.key.name.toLowerCase() === attributeName
				) {
					texts = [
						attribute.value
							.map((part) =>
								part.type === 'SvelteLiteral' ? part.value : getKnownValue(part.expression)
							)
							.join('')
					];
				} else if (
					attribute.type === 'SvelteShorthandAttribute' &&
					attribute.key.name.toLowerCase() === attributeName
				) {
					texts = [String(getKnownValue(attribute.value))];
				} else if (attribute.type === 'SvelteSpreadAttribute') {
					// It may or may not replace the attributes before it.
					texts = [...texts, UNKNOWN];
				}
			}
			return texts;
		}

		/**
		 * Returns the tag name of an element. It is `UNKNOWN` for `<svelte:element this={tag}>`.
		 */
		function getTagName(element: AST.SvelteElement): string {
			if (element.kind === 'html') {
				return element.name.name.toLowerCase();
			}
			for (const attribute of element.startTag.attributes) {
				if (attribute.type === 'SvelteSpecialDirective' && attribute.kind === 'this') {
					return String(getKnownValue(attribute.expression)).toLowerCase();
				}
				if (attribute.type === 'SvelteAttribute' && attribute.key.name === 'this') {
					return attribute.value
						.map((part) => sourceCode.getText(part))
						.join('')
						.toLowerCase();
				}
			}
			return UNKNOWN;
		}

		/**
		 * Returns the string or the number of an expression. Parts that can change are replaced with
		 * `UNKNOWN`.
		 */
		function getKnownValue(expression: TSESTree.Expression): number | string {
			if (
				expression.type === 'TSAsExpression' ||
				expression.type === 'TSSatisfiesExpression' ||
				expression.type === 'TSNonNullExpression' ||
				expression.type === 'TSTypeAssertion'
			) {
				return getKnownValue(expression.expression);
			}
			if (
				expression.type === 'Literal' &&
				(typeof expression.value === 'string' || typeof expression.value === 'number')
			) {
				return expression.value;
			}
			if (expression.type === 'TemplateLiteral') {
				return expression.quasis
					.map((quasi, index) => {
						const next = expression.expressions[index];
						return quasi.value.cooked + (next ? getKnownValue(next) : '');
					})
					.join('');
			}
			if (expression.type === 'BinaryExpression' && expression.operator === '+') {
				const left = getKnownValue(expression.left);
				const right = getKnownValue(expression.right);
				if (typeof left === 'number' && typeof right === 'number') {
					return left + right;
				}
				// An unknown value can also be a number, e.g. `offset + index + 1`.
				return [left, right].every((value) => typeof value === 'number' || value === UNKNOWN)
					? UNKNOWN
					: `${left}${right}`;
			}
			if (expression.type === 'Identifier') {
				return getVariableValue(new FindVariableContext(context).findVariable(expression));
			}
			return UNKNOWN;
		}

		/**
		 * Returns the value of a variable. It is `UNKNOWN` if the value can change. The parser also adds a
		 * write reference for `bind:` and for `export let`, which the parent component can change.
		 */
		function getVariableValue(variable: Variable | null): number | string {
			const definition = variable?.defs[0];
			if (
				definition?.type !== 'Variable' ||
				definition.node.id.type !== 'Identifier' ||
				!definition.node.init ||
				variable!.defs.length > 1 ||
				// The parser also adds a write reference for `export const`.
				(definition.parent.kind !== 'const' &&
					variable!.references.some((reference) => reference.isWrite() && !reference.init))
			) {
				return UNKNOWN;
			}
			let value = variableValues.get(definition.node);
			if (value === undefined) {
				// The variable is unknown in its own initial value, e.g. `const a = () => a`.
				variableValues.set(definition.node, UNKNOWN);
				value = getKnownValue(definition.node.init);
				variableValues.set(definition.node, value);
			}
			return value;
		}

		/**
		 * Returns the elements that a selector can match
		 */
		function findMatches(kind: 'class' | 'id' | 'type', value: string): SelectorMatch[] {
			return elements
				.map((element) => ({ element, match: getMatch(element.tokens[kind], value) }))
				.filter(({ match }) => match !== Match.Never);
		}

		/**
		 * Checks whether a selector can be replaced with an ID selector
		 */
		function canUseIdSelector(matches: SelectorMatch[]): boolean {
			return (
				matches.length === 0 ||
				(matches.length === 1 &&
					matches[0].match !== Match.Unknown &&
					elementOccurrenceCount(matches[0].element.node) !== ElementOccurenceCount.ZeroToInf)
			);
		}

		/**
		 * Checks whether a selector can be replaced with a type selector
		 */
		function canUseTypeSelector(matches: SelectorMatch[]): boolean {
			if (matches.length === 0) {
				return true;
			}
			if (matches.some(({ match }) => match !== Match.Always)) {
				return false;
			}
			const [[type]] = matches[0].element.tokens.type;
			const typeMatches = findMatches('type', type);
			return (
				typeMatches.length === matches.length &&
				typeMatches.every(
					({ element, match }) =>
						match === Match.Always && matches.some((other) => other.element === element)
				)
			);
		}

		/**
		 * Checks a class selector
		 */
		function checkClassSelector(node: SelectorClass): void {
			if (style[0] === 'class' || whitelistedClasses.includes(node.value)) {
				return;
			}
			const matches = findMatches('class', node.value);
			for (const styleValue of style) {
				if (styleValue === 'class') {
					return;
				}
				if (styleValue === 'id' && canUseIdSelector(matches)) {
					context.report({
						messageId: 'classShouldBeId',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (styleValue === 'type' && canUseTypeSelector(matches)) {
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
			if (
				elements.some(({ tokens }) =>
					tokens.id.every(([text]) => getTokenMatch(text, node.value) === Match.Unknown)
				)
			) {
				// The ID can come from another place, e.g. `id={id}`.
				return;
			}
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
				if (styleValue === 'type' && canUseTypeSelector(findMatches('id', node.value))) {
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
			for (const styleValue of style) {
				if (styleValue === 'class') {
					context.report({
						messageId: 'typeShouldBeClass',
						loc: styleSelectorNodeLoc(node) as AST.SourceLocation
					});
					return;
				}
				if (
					styleValue === 'id' &&
					canUseIdSelector(findMatches('type', node.value.toLowerCase()))
				) {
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
				for (const attribute of node.startTag.attributes) {
					if (attribute.type === 'SvelteDirective' && attribute.kind === 'Class') {
						whitelistedClasses.push(attribute.key.name.name);
					}
				}
				elements.push({
					node,
					tokens: {
						class: getAttributeTexts(node, 'class').map(getClassTokens),
						id: getAttributeTexts(node, 'id').map((text) => [text]),
						type: [[getTagName(node)]]
					}
				});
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
 * Splits the text of a class attribute
 */
function getClassTokens(text: string): string[] {
	const tokens = text.split(/\s+/u);
	// An unknown part can have spaces, so it can also add any class.
	return text.includes(UNKNOWN) ? [...tokens, UNKNOWN] : tokens;
}

/**
 * Checks whether an at-rule is `@keyframes` (also with a vendor prefix). Keyframe selectors such as `from` or `50%` don't select elements.
 */
function isKeyframesAtRule(name: string): boolean {
	return stripVendorPrefix(name).toLowerCase() === 'keyframes';
}

/**
 * Checks whether a class, ID or tag name with one of the given texts matches a selector
 */
function getMatch(texts: string[][], value: string): Match {
	const matches = texts.map((tokens) =>
		tokens.reduce((match, token) => Math.max(match, getTokenMatch(token, value)), Match.Never)
	);
	return matches.every((match) => match === Match.Always)
		? Match.Always
		: Math.min(Math.max(...matches), Match.Maybe);
}

/**
 * Checks whether a text with unknown parts can be equal to a given value
 */
function getTokenMatch(token: string, value: string): Match {
	if (!token.includes(UNKNOWN)) {
		return token === value ? Match.Always : Match.Never;
	}
	const prefix = token.slice(0, token.indexOf(UNKNOWN));
	const suffix = token.slice(token.lastIndexOf(UNKNOWN) + 1);
	if (!prefix && !suffix) {
		return Match.Unknown;
	}
	return value.length >= prefix.length + suffix.length &&
		value.startsWith(prefix) &&
		value.endsWith(suffix)
		? Match.Maybe
		: Match.Never;
}
