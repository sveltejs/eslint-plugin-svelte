import { createRule } from '../utils/index.js';
import { getSvelteIgnoreComments } from '../shared/svelte-compile-warns/ignore-comment.js';

export default createRule('require-svelte-ignore-description', {
	meta: {
		docs: {
			description: 'require a description in `svelte-ignore` comments',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			missingDescription:
				'Explain why the warning is ignored. Write the reason in parentheses after the last code, e.g. `svelte-ignore code (reason)`.'
		},
		type: 'suggestion',
		conditions: [{ svelteFileTypes: ['.svelte', '.svelte.[js|ts]'] }]
	},
	create(context) {
		return {
			Program() {
				for (const { token, codeList } of getSvelteIgnoreComments(context)) {
					if (codeList.trim() && !hasDescription(codeList)) {
						context.report({ node: token, messageId: 'missingDescription' });
					}
				}
			}
		};
	}
});

/** Checks for text in parentheses after a code. */
function hasDescription(codeList: string): boolean {
	return [...codeList.matchAll(/\(([^)]*)\)/gu)].some(
		(match) => match[1].trim() && codeList.slice(0, match.index).trim()
	);
}
