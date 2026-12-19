import type { AST } from 'svelte-eslint-parser';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { createRule } from '../utils/index.js';
import { prepareImport } from '../utils/import-fixer.js';
import { getSvelteContext } from '../utils/svelte-context.js';

// `fromAction` was added in Svelte 5.32.0.
const shouldRun = semver.satisfies(SVELTE_VERSION, '>=5.32.0');

export default createRule('prefer-attachments', {
	meta: {
		docs: {
			description: 'require attachments (`{@attach}`) instead of actions (`use:`)',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			unexpected: 'Actions (`use:`) are deprecated. Use an attachment (`{@attach}`) instead.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		if (!shouldRun) {
			return {};
		}
		const { sourceCode } = context;
		const isRunes = getSvelteContext(context)?.runes === true;

		function getArgumentText(node: AST.SvelteActionDirective): string | null {
			if (!node.expression) {
				return '';
			}
			// Outside runes mode, the attachment would be recreated whenever the argument changes.
			if (!isRunes || hasComment(node)) {
				return null;
			}
			const text = sourceCode.getText(node.expression);
			const needsParens = text.startsWith('{') || node.expression.type === 'SequenceExpression';
			return `, () => ${needsParens ? `(${text})` : text}`;
		}

		function hasComment(node: AST.SvelteActionDirective): boolean {
			return sourceCode.ast.comments.some(
				(comment) => comment.range[0] >= node.range[0] && comment.range[1] <= node.range[1]
			);
		}

		return {
			SvelteDirective(node) {
				if (node.kind !== 'Action') {
					return;
				}
				context.report({
					node,
					messageId: 'unexpected',
					*fix(fixer) {
						const argument = getArgumentText(node);
						if (argument == null) {
							return;
						}
						const fromAction = prepareImport(context, {
							source: 'svelte/attachments',
							imported: 'fromAction',
							local: 'fromAction'
						});
						if (!fromAction) {
							return;
						}
						yield* fromAction.fix(fixer);
						const action = sourceCode.getText(node.key.name);
						yield fixer.replaceText(node, `{@attach ${fromAction.local}(${action}${argument})}`);
					}
				});
			}
		};
	}
});
