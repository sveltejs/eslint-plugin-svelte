import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { createRule } from '../utils/index.js';
import { prepareImport } from '../utils/import-fixer.js';
import { findVariable } from '../utils/ast-utils.js';
import { getSvelteCompileWarnings } from '../shared/svelte-compile-warns/index.js';
import type { RuleContext } from '../types.js';

// `fromAction` was added in Svelte 5.32.0.
const shouldRun = semver.satisfies(SVELTE_VERSION, '>=5.32.0');

export default createRule('prefer-attachments', {
	meta: {
		docs: {
			description: 'require attachments (`{@attach}`) instead of actions (`use:`)',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			unexpected: 'Actions (`use:`) are deprecated. Use an attachment (`{@attach}`) instead.',
			useFromAction:
				'Wrap the action with `fromAction`. Check that the element still works, because attachments run in a different order.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		if (!shouldRun) {
			return {};
		}
		const { sourceCode } = context;

		function getArgumentText(node: AST.SvelteActionDirective): string | null {
			if (!node.expression) {
				return '';
			}
			// Outside runes mode, the attachment would be recreated whenever the argument changes.
			if (
				hasComment(node) ||
				hasAwait(node.expression) ||
				// The parser also reads the store subscription `$state` as a rune, so ask the compiler.
				getSvelteCompileWarnings(context).runes !== true
			) {
				return null;
			}
			const text = sourceCode.getText(node.expression);
			const needsParens = text.startsWith('{') || node.expression.type === 'SequenceExpression';
			return `, () => ${needsParens ? `(${text})` : text}`;
		}

		function hasComment(node: AST.SvelteActionDirective): boolean {
			// The parser does not collect the comments next to the parentheses, e.g. `{/* c */ (a)}`.
			const before = sourceCode.text.slice(node.key.range[1], node.expression!.range[0]);
			const after = sourceCode.text.slice(node.expression!.range[1], node.range[1]);
			return (
				!/^[\s"'(={]*$/u.test(before) ||
				!/^[\s"')}]*$/u.test(after) ||
				sourceCode.ast.comments.some(
					(comment) => comment.range[0] >= node.range[0] && comment.range[1] <= node.range[1]
				)
			);
		}

		/** The argument is moved into a function that is not async. */
		function hasAwait(node: TSESTree.Node): boolean {
			if (node.type === 'AwaitExpression') {
				return true;
			}
			if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
				return false;
			}
			return (sourceCode.visitorKeys[node.type] ?? []).some((key) =>
				[(node as never)[key] as TSESTree.Node | TSESTree.Node[] | null]
					.flat()
					.some((child) => child != null && hasAwait(child))
			);
		}

		function getFix(
			node: AST.SvelteActionDirective
		): ((fixer: Rule.RuleFixer) => IterableIterator<Rule.Fix>) | null {
			if (
				!isKnownAction(context, node.key.name) ||
				// `use:` and `bind:` add their listeners in source order, but an attachment runs after `bind:`.
				node.parent.attributes.some(
					(attr) =>
						attr.type === 'SvelteDirective' &&
						attr.kind === 'Binding' &&
						attr.key.name.name !== 'this'
				)
			) {
				return null;
			}
			const argument = getArgumentText(node);
			const fromAction = prepareImport(context, {
				source: 'svelte/attachments',
				imported: 'fromAction',
				local: 'fromAction'
			});
			if (argument == null || !fromAction) {
				return null;
			}
			return function* (fixer) {
				yield* fromAction.fix(fixer);
				const action = sourceCode.getText(node.key.name);
				yield fixer.replaceTextRange(
					node.range,
					`{@attach ${fromAction.local}(${action}${argument})}`
				);
			};
		}

		return {
			SvelteDirective(node) {
				if (node.kind !== 'Action') {
					return;
				}
				const fix = getFix(node);
				context.report({
					node,
					messageId: 'unexpected',
					suggest: fix ? [{ messageId: 'useFromAction', fix }] : []
				});
			}
		};
	}
});

/**
 * Checks whether the action is a function that is never replaced and does not need `this`.
 * Unlike `use:`, `fromAction` throws if the action is nullish, runs it again if it changes,
 * and calls `object.action` without `this`.
 */
function isKnownAction(
	context: RuleContext,
	node: AST.SvelteActionDirective['key']['name']
): boolean {
	if (node.type === 'Identifier') {
		// The value of a store can change.
		if (node.name.startsWith('$')) {
			return false;
		}
		const definitions = findVariable(context, node)?.defs ?? [];
		if (definitions.length !== 1) {
			return false;
		}
		const [definition] = definitions;
		return (
			definition.type === 'ImportBinding' ||
			definition.type === 'FunctionName' ||
			(definition.type === 'Variable' &&
				definition.parent.kind === 'const' &&
				(definition.node.init?.type === 'ArrowFunctionExpression' ||
					definition.node.init?.type === 'FunctionExpression'))
		);
	}
	return (
		node.type === 'MemberExpression' &&
		node.object.type === 'Identifier' &&
		findVariable(context, node.object)?.defs[0]?.node.type === 'ImportNamespaceSpecifier'
	);
}
