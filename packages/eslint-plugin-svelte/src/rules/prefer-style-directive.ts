import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import type {
	SvelteStyleDeclaration,
	SvelteStyleInline,
	SvelteStyleRoot
} from '../utils/css-utils/index.js';
import { parseStyleAttributeValue } from '../utils/css-utils/index.js';
import { isHTMLElementLike } from '../utils/ast-utils.js';

/** Checks wether the given node is string literal or not  */
function isStringLiteral(node: TSESTree.Expression): node is TSESTree.StringLiteral {
	return node.type === 'Literal' && typeof node.value === 'string';
}

/** Checks whether an expression has no side effects, except for getters */
function isPure(node: TSESTree.Node): boolean {
	switch (node.type) {
		case 'Identifier':
		case 'Literal':
			return true;
		case 'MemberExpression':
			return isPure(node.object) && (!node.computed || isPure(node.property));
		case 'TemplateLiteral':
			return node.expressions.every(isPure);
		case 'UnaryExpression':
			return node.operator !== 'delete' && isPure(node.argument);
		case 'BinaryExpression':
		case 'LogicalExpression':
			return isPure(node.left) && isPure(node.right);
		case 'ConditionalExpression':
			return isPure(node.test) && isPure(node.consequent) && isPure(node.alternate);
		default:
			return false;
	}
}

/** Checks whether an expression can be a whole value. Svelte ignores a directive that is `false`. */
function isStyleValue(node: TSESTree.Expression): boolean {
	if (node.type === 'ConditionalExpression') {
		return isStyleValue(node.consequent) && isStyleValue(node.alternate);
	}
	return (
		node.type === 'Identifier' ||
		node.type === 'MemberExpression' ||
		node.type === 'TemplateLiteral' ||
		isStringLiteral(node)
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
		 * Get the style directives that replace the style attribute, in the order of the source code.
		 * Returns null unless it is clear that the style stays the same. A part can't stay in the
		 * attribute, because a directive always wins over it, and Svelte rewrites it.
		 */
		function getStyleDirectives(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): string | null {
			if (
				!isPlainText(attrNode, root) ||
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' || attr.type === 'SvelteSpreadAttribute'
				) ||
				// A comment can disable the rule for some of the lines.
				(attrNode.loc.start.line !== attrNode.loc.end.line &&
					sourceCode.text.includes('eslint-disable'))
			) {
				return null;
			}
			const names = new Set<string>();
			const directives: string[] = [];
			for (const node of root.nodes) {
				const conditional = node.type === 'inline' ? parseConditionalStyle(node) : null;
				const decl = node.type === 'inline' ? conditional?.decl : node;
				if (decl?.type !== 'decl' || !isSimpleDeclaration(decl)) return null;
				if (conditional || decl.value.interpolations.length) {
					if (
						// An update can set one of two overlapping properties without the other.
						root.nodes.length > 1 ||
						// An empty custom property is not the same as a missing one, but Svelte removes it.
						decl.prop.name.startsWith('--') ||
						(conditional && !isPure(conditional.node.test))
					) {
						return null;
					}
				}
				// Custom properties are case-sensitive.
				names.add(decl.prop.name.startsWith('--') ? decl.prop.name : decl.prop.name.toLowerCase());
				directives.push(
					conditional
						? `style:${decl.prop.name}={${getConditionalValue(conditional)}}`
						: `style:${decl.prop.name}="${decl.value.value}"`
				);
			}
			return names.size === directives.length ? directives.join(' ') : null;
		}

		/** Checks whether the text of the style attribute has only declarations without special characters */
		function isPlainText(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): boolean {
			for (const value of attrNode.value) {
				if (
					value.type === 'SvelteLiteral' &&
					// Svelte escapes or removes some characters in another way if there is a directive.
					/["&<\\`]|\/\*/u.test(value.value)
				) {
					return false;
				}
			}
			// The text around the declarations, e.g. `!important` in `{c ? 'color: red' : ''} !important`.
			let rest = '';
			let start = attrNode.value[0].range[0];
			for (const node of root.nodes) {
				rest += sourceCode.text.slice(start, node.range[0]);
				start = node.range[1];
			}
			rest += sourceCode.text.slice(start, attrNode.value[attrNode.value.length - 1].range[1]);
			return /^[\s;]*$/u.test(rest);
		}

		/** Checks whether the value is static, one interpolation, or an interpolation with a unit */
		function isSimpleDeclaration(
			decl:
				| SvelteStyleDeclaration<AST.SvelteMustacheTagText>
				| SvelteStyleDeclaration<TSESTree.Expression>
		): boolean {
			if (
				!/^[\w-]+$/u.test(decl.prop.name) ||
				decl.important ||
				decl.unknownInterpolations.length ||
				!decl.value.value
			) {
				return false;
			}
			const [tag] = decl.value.interpolations;
			if (!tag) {
				return !/[;\\]|\/\*|!\s*important/iu.test(decl.value.value);
			}
			const unit = sourceCode.text.slice(tag.range[1], decl.value.range[1]);
			return (
				tag.type === 'SvelteMustacheTag' &&
				tag.range[0] === decl.value.range[0] &&
				/^(?:%|[a-z]+)?$/iu.test(unit) &&
				isPure(tag.expression) &&
				(unit !== '' || isStyleValue(tag.expression))
			);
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
			return { node, literal, decl: nodes[0] };
		}

		/** Get the value of the new style directive for a ternary */
		function getConditionalValue({
			node,
			literal,
			decl
		}: NonNullable<ReturnType<typeof parseConditionalStyle>>): string {
			const [start, end] = literal.range;
			const value = sourceCode.text[start] + decl.value.value + sourceCode.text[end - 1];
			const [consequent, alternate] =
				literal === node.consequent ? [value, 'null'] : ['null', value];
			// Keep the text around the strings, because it can have parentheses.
			return [
				sourceCode.text.slice(node.range[0], node.consequent.range[0]),
				consequent,
				sourceCode.text.slice(node.consequent.range[1], node.alternate.range[0]),
				alternate,
				sourceCode.text.slice(node.alternate.range[1], node.range[1])
			].join('');
		}

		/**
		 * Process for `style=" ... "`
		 */
		function processStyleValue(
			node: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		) {
			const directives = getStyleDirectives(node, root);

			for (const child of root.nodes) {
				if (child.type === 'decl') {
					processDeclaration(node, child, directives);
				} else if (child.type === 'inline') {
					processInline(node, child, directives);
				}
			}
		}

		/**
		 * Process for declaration
		 */
		function processDeclaration(
			attrNode: AST.SvelteAttribute,
			decl: SvelteStyleDeclaration<AST.SvelteMustacheTagText>,
			directives: string | null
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
				// All the reports have the same fix, and ESLint applies it once.
				fix: directives === null ? null : (fixer) => fixer.replaceText(attrNode, directives)
			});
		}

		/**
		 * Process for inline
		 */
		function processInline(
			attrNode: AST.SvelteAttribute,
			inline: SvelteStyleInline<AST.SvelteMustacheTagText>,
			directives: string | null
		) {
			const conditional = parseConditionalStyle(inline);
			if (!conditional) {
				return;
			}
			const { node, decl } = conditional;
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
				fix: directives === null ? null : (fixer) => fixer.replaceText(attrNode, directives)
			});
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
