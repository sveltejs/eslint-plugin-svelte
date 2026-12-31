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
import type { SourceCode } from '../types.js';

/**
 * A value that has the same meaning in a style directive. Others, such as invalid CSS that browsers and
 * parsers repair, or characters that Svelte escapes, have no fix.
 */
const SIMPLE_VALUE = /^(?:[\w #%*+,\-./]|'[\w ,\-.]*'|\([\w #%*+,\-./]*\))+$/u;

/** Checks wether the given node is string literal or not  */
function isStringLiteral(node: TSESTree.Expression): node is TSESTree.StringLiteral {
	return node.type === 'Literal' && typeof node.value === 'string';
}

/**
 * Checks whether a selector in `<style>` may use the `style` attribute. The fix changes the text of the
 * attribute, and Svelte before 5.34.6 removes the CSS rule if there is no `style` attribute.
 * Returns true if the CSS can't be parsed.
 */
function mayUseStyleAttributeSelector(parserServices: SourceCode['parserServices']): boolean {
	const styleContext = parserServices.getStyleContext!();
	if (styleContext.status !== 'success') {
		return styleContext.status !== 'no-style-element';
	}
	let found = false;
	styleContext.sourceAst.walk((node) => {
		if (node.type === 'atrule') {
			// The parameters can have a selector, e.g. `@scope ([style])`.
			found ||= node.params.includes('[');
		} else if (node.type === 'rule') {
			try {
				parserServices.getStyleSelectorAST!(node).walkAttributes((attribute) => {
					found ||= attribute.attribute.toLowerCase() === 'style';
				});
			} catch {
				// The selector is invalid.
				found = true;
			}
		}
		return found ? false : undefined;
	});
	return found;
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
		const styleAttributes: AST.SvelteAttribute[] = [];
		let hasNestedStyleElement = false;

		/**
		 * Get the style directives that replace the whole style attribute. Returns null unless all of
		 * it is static, because an update with a dynamic value works in another way in a directive.
		 */
		function getStyleDirectives(
			attrNode: AST.SvelteAttribute,
			mayHaveStyleSelector: boolean
		): string | null {
			if (
				mayHaveStyleSelector ||
				attrNode.value.some((value) => value.type !== 'SvelteLiteral') ||
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' || attr.type === 'SvelteSpreadAttribute'
				) ||
				// A comment can disable the rule for some of the lines.
				(attrNode.loc.start.line !== attrNode.loc.end.line && hasDisableComment)
			) {
				return null;
			}
			const text = attrNode.value.map((value) => sourceCode.getText(value)).join('');
			// `trim()` also removes spaces that are not spaces in CSS.
			if (/[^\t\n\r\u0020-\u007e]/u.test(text)) return null;
			const declarations = text.trim().replace(/;$/u, '').split(';');
			const directives = new Map<string, string>();
			for (const declaration of declarations) {
				const parts = declaration.split(':');
				if (parts.length !== 2) return null;
				const [name, value] = parts.map((part) => part.trim());
				if (
					!/^-{0,2}[a-z][\w-]*$/iu.test(name) ||
					!SIMPLE_VALUE.test(value) ||
					/\/\*| {2}/u.test(value)
				) {
					return null;
				}
				// Custom properties are case-sensitive.
				directives.set(
					name.startsWith('--') ? name : name.toLowerCase(),
					`style:${name}="${value}"`
				);
			}
			// The directives have the order of the source code, but a property can't be set twice.
			return directives.size === declarations.length ? [...directives.values()].join(' ') : null;
		}

		/**
		 * Process for `style=" ... "`
		 */
		function processStyleValue(
			node: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>,
			mayHaveStyleSelector: boolean
		) {
			const directives = getStyleDirectives(node, mayHaveStyleSelector);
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
				styleAttributes.push(node);
			},
			SvelteElement(node: AST.SvelteElement) {
				if (node.kind === 'html' && node.name.name === 'style') {
					hasNestedStyleElement = true;
				}
			},
			'Program:exit'() {
				if (!styleAttributes.length) return;
				// The parser gives no CSS AST for a `<style>` in another element.
				const mayHaveStyleSelector =
					hasNestedStyleElement || mayUseStyleAttributeSelector(sourceCode.parserServices);
				for (const node of styleAttributes) {
					const root = parseStyleAttributeValue(node, context);
					if (root) {
						processStyleValue(node, root, mayHaveStyleSelector);
					}
				}
			}
		};
	}
});
