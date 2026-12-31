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
		const hasDisableComment = sourceCode.text.includes('eslint-disable');
		// Svelte before 5.34.6 removes the CSS rule if there is no `style` attribute.
		// Selectors of `<style>` in `<svg>` or `<svelte:head>` can also depend on the text of the attribute.
		const hasStyleSelector = /\[[^\]]*style/iu.test(
			sourceCode.text.split('<style').slice(1).join()
		);

		/**
		 * Get the style directives that replace the whole style attribute. Returns null unless all of
		 * it is static, because an update with a dynamic value works in another way in a directive.
		 */
		function getStyleDirectives(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): string | null {
			if (
				attrNode.value.some(
					(value) =>
						value.type !== 'SvelteLiteral' ||
						// `!important`, comments, and characters that Svelte escapes in another way in a directive
						/[!"&<\\`]|\/\*/u.test(sourceCode.getText(value))
				) ||
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' || attr.type === 'SvelteSpreadAttribute'
				) ||
				// A comment can disable the rule for some of the lines.
				(attrNode.loc.start.line !== attrNode.loc.end.line && hasDisableComment) ||
				hasStyleSelector
			) {
				return null;
			}
			const directives = new Map<string, string>();
			for (const node of root.nodes) {
				if (node.type !== 'decl') return null;
				const prop = node.prop.name;
				const value = node.value.value;
				// The parser repairs invalid CSS, e.g. `_color: red` or `--a: 1px color: red`.
				const text = sourceCode.text.slice(...node.range).replace(/;$/u, '');
				const colon = text.indexOf(':');
				if (
					!/^[\w-]+$/u.test(prop) ||
					!value ||
					value.includes(';') ||
					text.slice(0, colon).trim() !== prop ||
					text.slice(colon + 1).trim() !== value
				) {
					return null;
				}
				// Custom properties are case-sensitive.
				directives.set(
					prop.startsWith('--') ? prop : prop.toLowerCase(),
					`style:${prop}="${value}"`
				);
			}
			// The directives have the order of the source code, but a property can't be set twice.
			return directives.size === root.nodes.length ? [...directives.values()].join(' ') : null;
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
					processInline(node, child);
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
			inline: SvelteStyleInline<AST.SvelteMustacheTagText>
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
				messageId: 'unexpected'
			});
		}

		return {
			'SvelteStartTag > SvelteAttribute'(
				node: AST.SvelteAttribute & {
					parent: AST.SvelteStartTag;
				}
			) {
				const element = node.parent.parent;
				if (
					!isHTMLElementLike(element) ||
					node.key.name !== 'style' ||
					// `style` of `<slot>` is a prop.
					(element.kind === 'html' && element.name.name === 'slot')
				) {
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
