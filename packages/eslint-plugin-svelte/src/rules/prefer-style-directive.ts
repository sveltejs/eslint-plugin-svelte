import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import type {
	SvelteStyleDeclaration,
	SvelteStyleInline,
	SvelteStyleInterpolation,
	SvelteStyleRoot
} from '../utils/css-utils/index.js';
import { parseStyleAttributeValue, SHORTHAND_PROPERTIES } from '../utils/css-utils/index.js';
import type { RuleFixer } from '../types.js';
import { isHTMLElementLike } from '../utils/ast-utils.js';

/** Checks wether the given node is string literal or not  */
function isStringLiteral(node: TSESTree.Expression): node is TSESTree.StringLiteral {
	return node.type === 'Literal' && typeof node.value === 'string';
}

/** Normalize a CSS property name for comparison */
function normalizePropName(name: string): string {
	// Custom properties are case-sensitive.
	return name.startsWith('--') ? name : name.toLowerCase();
}

type StyleNode<E extends SvelteStyleInterpolation> = SvelteStyleRoot<E>['nodes'][number];

/** A part of the style attribute with the names of all the properties that it can set */
type StylePart = {
	node: StyleNode<AST.SvelteMustacheTagText>;
	propNames: string[];
};

/** Checks whether the given property is the other one, or a shorthand of the other one */
function includesProperty(name: string, other: string): boolean {
	return name === other || Boolean(SHORTHAND_PROPERTIES.get(name)?.includes(other));
}

/** Checks whether the given properties set the same value, e.g. `margin` and `margin-top` */
function isOverlappingProperty(a: string, b: string): boolean {
	return (
		includesProperty(a, b) ||
		includesProperty(b, a) ||
		// e.g. `border-top` and `border-width`
		Boolean(SHORTHAND_PROPERTIES.get(a)?.some((name) => includesProperty(b, name)))
	);
}

export default createRule('prefer-style-directive', {
	meta: {
		docs: {
			description: 'require style directives instead of style attribute',
			category: 'Stylistic Issues',
			recommended: false,
			conflictWithPrettier: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			unexpected: 'Can use style directives instead.'
		},
		type: 'suggestion'
	},
	create(context) {
		const sourceCode = context.sourceCode;

		/**
		 * Get the parts of the style attribute with the properties that they can set.
		 * Returns null if the style is not fully known, because then a fix can change it.
		 */
		function getStyleParts(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): StylePart[] | null {
			if (attrNode.parent.attributes.some((attr) => attr.type === 'SvelteSpreadAttribute')) {
				// The spread can have a `style`, which replaces the attribute but not the directives.
				return null;
			}
			for (const value of attrNode.value) {
				if (value.type !== 'SvelteLiteral') continue;
				// The style is parsed from the source text, so it is wrong if there are character references.
				if (sourceCode.getText(value) !== value.value) return null;
				// The server output of Svelte 5 escapes these characters twice if there is a directive,
				// and also splits the style at the `;` of e.g. `&quot;`.
				if (/["&<]/u.test(value.value)) return null;
			}
			const parts: StylePart[] = [];
			for (const node of root.nodes) {
				const propNames = getPropNames(node);
				if (!propNames) return null;
				parts.push({ node, propNames });
			}
			return parts;
		}

		/** Get the names of all the properties that the given node can set, or null if they are unknown */
		function getPropNames<E extends SvelteStyleInterpolation>(node: StyleNode<E>): string[] | null {
			if (node.type === 'comment') return [];
			if (node.type === 'inline') {
				return getExpressionPropNames(
					node,
					node.node.type === 'SvelteMustacheTag' ? node.node.expression : node.node
				);
			}
			if (
				// e.g. `{name}: 1px`, or `{c ? 'color: red;' : ''} width: 1px`
				node.prop.interpolations.length ||
				node.unknownInterpolations.length ||
				// e.g. `width: 1px{c ? '; color: red' : ''}`
				node.value.interpolations.some((interpolation) =>
					/;|!\s*important/iu.test(sourceCode.getText(interpolation))
				)
			) {
				return null;
			}
			return [normalizePropName(node.prop.name)];
		}

		/** Get the names of all the properties that the given expression in an inline node can set */
		function getExpressionPropNames<E extends SvelteStyleInterpolation>(
			inline: SvelteStyleInline<E>,
			expression: TSESTree.Expression
		): string[] | null {
			if (expression.type === 'ConditionalExpression') {
				const consequent = getExpressionPropNames(inline, expression.consequent);
				const alternate = getExpressionPropNames(inline, expression.alternate);
				return consequent && alternate && [...consequent, ...alternate];
			}
			if (expression.type === 'LogicalExpression' && expression.operator === '&&') {
				// The left side is used only when it is falsy, so it is not a style.
				return getExpressionPropNames(inline, expression.right);
			}
			// The style is parsed from the source text, so it is wrong if there are escapes, e.g. `\n`.
			if (isStringLiteral(expression)) {
				if (sourceCode.getText(expression).slice(1, -1) !== expression.value) return null;
			} else if (
				expression.type !== 'TemplateLiteral' ||
				expression.quasis.some((quasi) => quasi.value.raw !== quasi.value.cooked)
			) {
				return null;
			}
			const names: string[] = [];
			for (const node of inline.getInlineStyle(expression)?.nodes ?? [null]) {
				const nodeNames = node && getPropNames(node);
				if (!nodeNames) return null;
				names.push(...nodeNames);
			}
			return names;
		}

		/**
		 * Checks whether the given node can be moved to a style directive without changing the style.
		 * A directive always wins over the style attribute, so the other parts must not set the same property,
		 * and the later parts must not set a shorthand or a longhand of it.
		 */
		function canMove(
			parts: StylePart[] | null,
			node: StylePart['node'],
			propName: string
		): boolean {
			if (!parts) return false;
			const name = normalizePropName(propName);
			const index = parts.findIndex((part) => part.node === node);
			return parts.every(
				(part, partIndex) =>
					partIndex === index ||
					part.propNames.every(
						(other) => other !== name && (partIndex < index || !isOverlappingProperty(name, other))
					)
			);
		}

		/**
		 * Process for `style=" ... "`
		 */
		function processStyleValue(
			node: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		) {
			const parts = getStyleParts(node, root);

			for (const child of root.nodes) {
				if (child.type === 'decl') {
					processDeclaration(node, root, child, parts);
				} else if (child.type === 'inline') {
					processInline(node, root, child, parts);
				}
			}
		}

		/**
		 * Process for declaration
		 */
		function processDeclaration(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>,
			decl: SvelteStyleDeclaration<AST.SvelteMustacheTagText>,
			parts: StylePart[] | null
		) {
			if (decl.important || decl.unknownInterpolations.length || decl.prop.interpolations.length)
				return;
			if (
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' && attr.key.name.name === decl.prop.name
				)
			) {
				// has style directive
				return;
			}
			context.report({
				node: attrNode,
				loc: decl.loc,
				messageId: 'unexpected',
				*fix(fixer) {
					if (!canMove(parts, decl, decl.prop.name)) return;
					// Use the value that PostCSS gives. It has no comments.
					const value = decl.value.value;
					let rest = value;
					for (const interpolation of decl.value.interpolations) {
						const text = sourceCode.getText(interpolation);
						// The interpolation is in a comment, so the fix would remove it.
						if (!rest.includes(text)) return;
						rest = rest.replace(text, '');
					}
					const styleDirective = `style:${decl.prop.name}="${value}"`;
					if (root.nodes.length === 1 && root.nodes[0] === decl) {
						yield fixer.replaceTextRange(attrNode.range, styleDirective);
					} else {
						yield removeStyle(fixer, root, decl);
						if (root.nodes[0] === decl) {
							yield fixer.insertTextBeforeRange(attrNode.range, `${styleDirective} `);
						} else {
							yield fixer.insertTextAfterRange(attrNode.range, ` ${styleDirective}`);
						}
					}
				}
			});
		}

		/**
		 * Process for inline
		 */
		function processInline(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>,
			inline: SvelteStyleInline<AST.SvelteMustacheTagText>,
			parts: StylePart[] | null
		) {
			const node = inline.node.expression;

			if (node.type !== 'ConditionalExpression') {
				return;
			}
			if (!isStringLiteral(node.consequent) || !isStringLiteral(node.alternate)) {
				return;
			}
			if (node.consequent.value && node.alternate.value) {
				// e.g. t ? 'top: 20px' : 'left: 30px'
				return;
			}

			const positive = !node.alternate.value;
			const inlineRoot = inline.getInlineStyle(positive ? node.consequent : node.alternate);
			if (!inlineRoot || inlineRoot.nodes.length !== 1) {
				return;
			}
			const decl = inlineRoot.nodes[0];
			if (decl.type !== 'decl') {
				return;
			}
			if (
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' && attr.key.name.name === decl.prop.name
				)
			) {
				// has style directive
				return;
			}

			context.report({
				node,
				messageId: 'unexpected',
				*fix(fixer) {
					if (!canMove(parts, inline, decl.prop.name)) return;
					let valueText = sourceCode.text.slice(node.test.range[0], node.consequent.range[0]);
					if (positive) {
						valueText +=
							sourceCode.text[node.consequent.range[0]] +
							decl.value.value +
							sourceCode.text[node.consequent.range[1] - 1];
					} else {
						valueText += 'null';
					}
					valueText += sourceCode.text.slice(node.consequent.range[1], node.alternate.range[0]);
					if (positive) {
						valueText += 'null';
					} else {
						valueText +=
							sourceCode.text[node.alternate.range[0]] +
							decl.value.value +
							sourceCode.text[node.alternate.range[1] - 1];
					}
					const styleDirective = `style:${decl.prop.name}${
						decl.important ? '|important' : ''
					}={${valueText}}`;
					if (root.nodes.length === 1 && root.nodes[0] === inline) {
						yield fixer.replaceTextRange(attrNode.range, styleDirective);
					} else {
						yield removeStyle(fixer, root, inline);
						if (root.nodes[0] === inline) {
							yield fixer.insertTextBeforeRange(attrNode.range, `${styleDirective} `);
						} else {
							yield fixer.insertTextAfterRange(attrNode.range, ` ${styleDirective}`);
						}
					}
				}
			});
		}

		/** Remove style */
		function removeStyle(
			fixer: RuleFixer,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>,
			node:
				| SvelteStyleDeclaration<AST.SvelteMustacheTagText>
				| SvelteStyleInline<AST.SvelteMustacheTagText>
		) {
			const index = root.nodes.indexOf(node);
			const after = root.nodes[index + 1];
			if (after) {
				return fixer.removeRange([node.range[0], after.range[0]]);
			}
			const before = root.nodes[index - 1];
			if (before) {
				return fixer.removeRange([before.range[1], node.range[1]]);
			}
			return fixer.removeRange(node.range);
		}

		return {
			'SvelteStartTag > SvelteAttribute'(
				node: AST.SvelteAttribute & {
					parent: AST.SvelteStartTag;
				}
			) {
				if (!isHTMLElementLike(node.parent.parent) || node.key.name !== 'style') {
					return;
				}
				const root = parseStyleAttributeValue(node, context);
				if (root) {
					processStyleValue(node, root);
				}
			}
		};
	}
});
