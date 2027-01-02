import { createRule } from '../utils/index.js';
import type { AST } from 'svelte-eslint-parser';

export default createRule('html-closing-bracket-spacing', {
	meta: {
		docs: {
			description: "require or disallow a space before tag's closing brackets",
			category: 'Stylistic Issues',
			conflictWithPrettier: true,
			recommended: false
		},
		schema: [
			{
				type: 'object',
				properties: {
					startTag: {
						enum: ['always', 'never', 'ignore']
					},
					endTag: {
						enum: ['always', 'never', 'ignore']
					},
					selfClosingTag: {
						enum: ['always', 'never', 'ignore']
					}
				},
				additionalProperties: false
			}
		],
		messages: {
			expectedSpace: "Expected space before '>', but not found.",
			unexpectedSpace: "Expected no space before '>', but found."
		},
		fixable: 'whitespace',
		type: 'layout'
	},
	create(ctx) {
		const options = {
			startTag: 'never',
			endTag: 'never',
			selfClosingTag: 'always',
			...ctx.options[0]
		};
		const src = ctx.sourceCode;

		/**
		 * Report
		 */
		function report(node: AST.SvelteStartTag | AST.SvelteEndTag, start: number, spaces: string) {
			const shouldHave = !spaces;
			const end = node.range[1];
			const loc = {
				start: src.getLocFromIndex(start),
				end: src.getLocFromIndex(end)
			};

			ctx.report({
				loc,
				messageId: shouldHave ? 'expectedSpace' : 'unexpectedSpace',
				*fix(fixer) {
					if (shouldHave) {
						yield fixer.insertTextBeforeRange([start, end], ' ');
					} else {
						yield fixer.removeRange([start, start + spaces.length]);
					}
				}
			});
		}

		return {
			'SvelteStartTag, SvelteEndTag'(node: AST.SvelteStartTag | AST.SvelteEndTag) {
				const tagType =
					node.type === 'SvelteEndTag'
						? 'endTag'
						: node.selfClosing
							? 'selfClosingTag'
							: 'startTag';

				if (options[tagType] === 'ignore') return;

				// Look back from the end, because the tag can be long.
				const { text } = src;
				let bracketStart = node.range[1] - 1;
				if (text[bracketStart] !== '>') return;
				if (text[bracketStart - 1] === '/') bracketStart--;
				let start = bracketStart;
				while (/\s/u.test(text[start - 1])) start--;

				const spaces = text.slice(start, bracketStart);
				if (spaces.includes('\n')) return;

				if (options[tagType] === 'always' ? !spaces : spaces) {
					report(node, start, spaces);
				}
			}
		};
	}
});
