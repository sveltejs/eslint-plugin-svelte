import { createRule } from '../utils/index.js';
import { getSvelteIgnoreItems, toV5Code } from '../shared/svelte-compile-warns/ignore-comment.js';
import { toRegExp } from '../utils/regexp.js';

type Restriction = { codes: string[]; message?: string };

export default createRule('no-restricted-svelte-ignore', {
	meta: {
		docs: {
			description: 'disallow specific warning codes in `svelte-ignore` comments',
			category: 'Best Practices',
			recommended: false
		},
		schema: {
			type: 'array',
			items: {
				oneOf: [
					{ type: 'string' },
					{
						type: 'object',
						properties: {
							codes: {
								type: 'array',
								items: { type: 'string' },
								minItems: 1,
								uniqueItems: true
							},
							message: { type: 'string', minLength: 1 }
						},
						required: ['codes'],
						additionalProperties: false
					}
				]
			},
			uniqueItems: true
		},
		messages: {
			restricted: 'Ignoring `{{code}}` is not allowed.',
			restrictedWithMessage: '{{message}}'
		},
		type: 'suggestion',
		conditions: [{ svelteFileTypes: ['.svelte', '.svelte.[js|ts]'] }]
	},
	create(context) {
		if (context.options.length === 0) {
			return {};
		}
		const { sourceCode } = context;
		const restrictions = (context.options as (string | Restriction)[])
			.map((option): Restriction => (typeof option === 'string' ? { codes: [option] } : option))
			.map(({ codes, message }) => ({
				message,
				patterns: codes.map((code) => toRegExp(code.startsWith('/') ? code : toV5Code(code)))
			}));
		const isRunesMode = sourceCode.parserServices.svelteParseContext?.runes === true;

		return {
			Program() {
				for (const item of getSvelteIgnoreItems(context)) {
					// In runes mode, the words after the codes are only a description.
					if (item.code == null || (isRunesMode && !item.readInRunesMode)) continue;
					const { code, codeForV5, range } = item;
					const restriction = restrictions.find(({ patterns }) =>
						patterns.some((pattern) => {
							// With the flag `g`, the next test would start after the last match.
							if (pattern instanceof RegExp) pattern.lastIndex = 0;
							return pattern.test(codeForV5);
						})
					);
					if (!restriction) continue;
					context.report({
						loc: {
							start: sourceCode.getLocFromIndex(range[0]),
							end: sourceCode.getLocFromIndex(range[1])
						},
						...(restriction.message
							? { messageId: 'restrictedWithMessage', data: { message: restriction.message } }
							: { messageId: 'restricted', data: { code } })
					});
				}
			}
		};
	}
});
