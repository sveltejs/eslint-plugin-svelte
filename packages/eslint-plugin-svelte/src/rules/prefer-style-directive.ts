import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import type {
	SvelteStyleDeclaration,
	SvelteStyleInline,
	SvelteStyleRoot
} from '../utils/css-utils/index.js';
import { parseStyleAttributeValue, SHORTHAND_PROPERTIES } from '../utils/css-utils/index.js';
import type { RuleFixer } from '../types.js';
import { isHTMLElementLike } from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';

/** Checks wether the given node is string literal or not  */
function isStringLiteral(node: TSESTree.Expression): node is TSESTree.StringLiteral {
	return node.type === 'Literal' && typeof node.value === 'string';
}

/** Normalize a CSS property name for comparison */
function normalizePropName(name: string): string {
	// Custom properties are case-sensitive.
	return name.startsWith('--') ? name : name.toLowerCase();
}

/** A property that the element sets with the style attribute or a style directive */
type StyleProperty = {
	name: string;
	/** Whether the value can change */
	dynamic: boolean;
	/** The node in the style attribute, or the style directive */
	node: SvelteStyleRoot<AST.SvelteMustacheTagText>['nodes'][number] | AST.SvelteStyleDirective;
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
		 * Get all the properties that the element sets, in the order of the source code.
		 * Returns null if the fix can change the style: a style directive always wins over the style
		 * attribute, and Svelte rewrites the attribute if the element also has a directive.
		 * So there is a fix only if every declaration can become a directive.
		 */
		function getFixableProperties(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): StyleProperty[] | null {
			if (!isPlainStyle(attrNode, root)) return null;
			const properties: StyleProperty[] = [];
			for (const attr of attrNode.parent.attributes) {
				if (attr === attrNode) {
					for (const node of root.nodes) {
						const property = getProperty(node);
						if (!property) return null;
						properties.push(property);
					}
				} else if (attr.type === 'SvelteStyleDirective') {
					properties.push({
						name: normalizePropName(attr.key.name.name),
						dynamic: attr.shorthand || attr.value.some((value) => value.type !== 'SvelteLiteral'),
						node: attr
					});
				} else if (attr.type === 'SvelteSpreadAttribute') {
					// The spread can have a `style`, which replaces the attribute but not the directives.
					return null;
				}
			}
			for (const [index, property] of properties.entries()) {
				for (const later of properties.slice(index + 1)) {
					if (
						isOverlappingProperty(property.name, later.name) &&
						// If a value is dynamic, an update can set one property without the other.
						(property.name === later.name ||
							property.dynamic ||
							later.dynamic ||
							// The directive wins now, but not after the fix.
							(property.node.type === 'SvelteStyleDirective' &&
								later.node.type !== 'SvelteStyleDirective'))
					) {
						return null;
					}
				}
			}
			return properties;
		}

		/** Checks whether the text of the style attribute has only declarations that are easy to move */
		function isPlainStyle(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): boolean {
			for (const value of attrNode.value) {
				if (
					value.type === 'SvelteLiteral' &&
					// The style is parsed from the source text, so it is wrong if there are character references.
					(sourceCode.getText(value) !== value.value ||
						// The server output of Svelte 5 escapes `"`, `&` and `<` twice if there is a directive.
						// It also removes comments, with the spaces around them.
						/["&<]|\/\*/u.test(value.value))
				) {
					return false;
				}
			}
			// Check the text around the nodes, e.g. `!important` in `{c ? 'color: red' : ''} !important`.
			let start = attrNode.value[0].range[0];
			for (const [index, node] of root.nodes.entries()) {
				const separator = sourceCode.text.slice(start, node.range[0]);
				const previous = root.nodes[index - 1];
				if (
					!/^[\s;]*$/u.test(separator) ||
					(previous?.type === 'inline' &&
						!separator.includes(';') &&
						// e.g. `{c ? 'color: red;' : ''} {d ? 'width: 1px;' : ''}`
						!parseConditionalStyle(previous)?.literal.value.trimEnd().endsWith(';'))
				) {
					return false;
				}
				start = node.range[1];
			}
			return /^[\s;]*$/u.test(
				sourceCode.text.slice(start, attrNode.value[attrNode.value.length - 1].range[1])
			);
		}

		/** Get the property that the given node sets. Returns null if it can't become a directive. */
		function getProperty(
			node: SvelteStyleRoot<AST.SvelteMustacheTagText>['nodes'][number]
		): StyleProperty | null {
			const conditional = node.type === 'inline' ? parseConditionalStyle(node) : null;
			const decl = node.type === 'inline' ? conditional?.decl : node;
			if (
				// The style is parsed from the source text, so it is wrong if there are escapes, e.g. `\n`.
				(conditional &&
					sourceCode.getText(conditional.literal).slice(1, -1) !== conditional.literal.value) ||
				decl?.type !== 'decl' ||
				!/^[\w-]+$/u.test(decl.prop.name) ||
				decl.prop.interpolations.length ||
				decl.unknownInterpolations.length ||
				!decl.value.value ||
				// e.g. `width: {c ? '1px; color: red' : '2px'}`
				/;|\/\*|!\s*important/iu.test(decl.value.value)
			) {
				return null;
			}
			if (decl.important) {
				// Svelte 3 and 4 write `null !important` on the server when the condition is false.
				if (node.type !== 'inline' || getSvelteContext(context)?.svelteVersion === '3/4')
					return null;
			}
			return {
				name: normalizePropName(decl.prop.name),
				dynamic: node.type === 'inline' || decl.value.interpolations.length > 0,
				node
			};
		}

		/** Parse a ternary with one declaration and an empty string, e.g. `c ? 'color: red' : ''` */
		function parseConditionalStyle(inline: SvelteStyleInline<AST.SvelteMustacheTagText>) {
			const node = inline.node.expression;
			if (
				node.type !== 'ConditionalExpression' ||
				!isStringLiteral(node.consequent) ||
				!isStringLiteral(node.alternate) ||
				// e.g. t ? 'top: 20px' : 'left: 30px'
				(node.consequent.value && node.alternate.value)
			) {
				return null;
			}
			const literal = node.alternate.value ? node.alternate : node.consequent;
			const nodes = inline.getInlineStyle(literal)?.nodes;
			if (nodes?.length !== 1 || nodes[0].type !== 'decl') {
				return null;
			}
			return { node, positive: literal === node.consequent, literal, decl: nodes[0] };
		}

		/**
		 * Checks whether the given node can be moved now.
		 * The new directive is next to the attribute, so a later overlapping property has to be moved first.
		 */
		function canMove(
			properties: StyleProperty[] | null,
			node: SvelteStyleRoot<AST.SvelteMustacheTagText>['nodes'][number]
		): boolean {
			if (!properties) return false;
			const index = properties.findIndex((property) => property.node === node);
			return !properties
				.slice(index + 1)
				.some(
					(later) =>
						later.node.type !== 'SvelteStyleDirective' &&
						isOverlappingProperty(properties[index].name, later.name)
				);
		}

		/**
		 * Process for `style=" ... "`
		 */
		function processStyleValue(
			node: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		) {
			const properties = getFixableProperties(node, root);

			for (const child of root.nodes) {
				if (child.type === 'decl') {
					processDeclaration(node, root, child, properties);
				} else if (child.type === 'inline') {
					processInline(node, root, child, properties);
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
			properties: StyleProperty[] | null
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
					if (!canMove(properties, decl)) return;
					const styleDirective = `style:${decl.prop.name}="${decl.value.value}"`;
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
			properties: StyleProperty[] | null
		) {
			const conditional = parseConditionalStyle(inline);
			if (!conditional) {
				return;
			}
			const { node, positive, decl } = conditional;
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
					if (!canMove(properties, inline)) return;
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
