import { createRule } from '../utils/index.js';
import type { AST } from 'svelte-eslint-parser';
import type { SvelteStyleDeclaration } from '../utils/css-utils/index.js';
import { parseStyleAttributeValue } from '../utils/css-utils/index.js';

export default createRule('require-optimized-style-attribute', {
	meta: {
		docs: {
			description: 'require style attributes that can be optimized',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			shorthand: 'It cannot be optimized because style attribute is specified using shorthand.',
			comment: 'It cannot be optimized because contains comments.',
			interpolationKey:
				'It cannot be optimized because property of style declaration contain interpolation.',
			complex: 'It cannot be optimized because too complex.'
		},
		type: 'suggestion'
	},
	create(context) {
		const sourceCode = context.sourceCode;

		/**
		 * Checks whether a comment in the declaration breaks the optimizer of Svelte.
		 * It does not know comments: it needs a `:` just after the property name, and `;`, quotes and
		 * `url(` in a comment also work as if they were a part of the value.
		 * https://github.com/sveltejs/svelte/blob/svelte%404.2.20/packages/svelte/src/compiler/compile/render_dom/wrappers/Element/StyleAttribute.js
		 */
		function hasUnsafeComment(
			node: AST.SvelteAttribute,
			decl: SvelteStyleDeclaration<AST.SvelteMustacheTagText>
		): boolean {
			const [, propEnd] = decl.prop.range;
			// An interpolation can't end the declaration.
			const declText = node.value
				.filter((value) => value.type === 'SvelteLiteral')
				.map(({ range }) =>
					sourceCode.text.slice(
						Math.max(range[0], propEnd),
						Math.max(Math.min(range[1], decl.range[1]), propEnd)
					)
				)
				.join('')
				.replace(/;$/u, '');
			if (!declText.includes('/*')) return false;
			if (!declText.startsWith(':')) return true;

			let inUrl = false;
			let quote: string | null = null;
			for (let index = 0; index < declText.length; index++) {
				const char = declText[index];
				if (char === '\\') {
					index++;
				} else if (quote) {
					if (char === quote) quote = null;
				} else if (char === '"' || char === "'") {
					quote = char;
				} else if (inUrl) {
					if (char === ')') inUrl = false;
				} else if (declText.startsWith('url(', index)) {
					inUrl = true;
				} else if (char === ';') {
					return true;
				}
			}
			// The next declaration would become a part of this one.
			return (
				(inUrl || Boolean(quote)) &&
				Boolean(sourceCode.text.slice(decl.range[1], node.value.at(-1)!.range[1]).trim())
			);
		}

		return {
			SvelteShorthandAttribute(node) {
				if (node.key.name !== 'style') {
					return;
				}

				context.report({
					node,
					messageId: 'shorthand'
				});
			},
			SvelteAttribute(node) {
				if (node.key.name !== 'style' || !node.value?.length) {
					return;
				}
				const root = parseStyleAttributeValue(node, context);
				if (!root) {
					context.report({
						node,
						messageId: 'complex'
					});
					return;
				}

				for (const child of root.nodes) {
					if (child.type === 'decl') {
						if (child.unknownInterpolations.length || hasUnsafeComment(node, child)) {
							context.report({
								node,
								loc: child.loc,
								messageId: 'complex'
							});
						} else if (child.prop.interpolations.length) {
							context.report({
								node,
								loc: child.prop.loc,
								messageId: 'interpolationKey'
							});
						}
					} else if (child.type === 'comment') {
						context.report({
							node,
							loc: child.loc,
							messageId: 'comment'
						});
					} else {
						context.report({
							node,
							loc: child.loc,
							messageId: 'complex'
						});
					}
				}
			}
		};
	}
});
