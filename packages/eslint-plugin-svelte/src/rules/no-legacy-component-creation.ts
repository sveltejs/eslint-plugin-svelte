import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { findVariable } from '../utils/ast-utils.js';
import { getImportedName, prepareImport } from '../utils/import-fixer.js';
import type { RuleContext, SuggestionReportDescriptor } from '../types.js';

/** Options that `mount` also accepts. */
const MOUNT_OPTIONS = ['target', 'anchor', 'props', 'context', 'intro'];

export default createRule('no-legacy-component-creation', {
	meta: {
		docs: {
			description: 'disallow creating components with `new` in favor of `mount` or `hydrate`',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			unexpected:
				'Svelte 5 components are no longer classes. Use `mount` or `hydrate` from `svelte` instead.',
			useMount:
				'Use `mount`. Unlike `new`, it does not run `onMount` right away, and the result has no `$destroy`, `$set` or `$on`.'
		},
		type: 'problem',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		const { sourceCode } = context;

		function getSuggestions(
			node: TSESTree.NewExpression,
			callee: TSESTree.Identifier,
			options: TSESTree.ObjectExpression
		): SuggestionReportDescriptor[] {
			// `(` of the arguments
			const openParen = sourceCode.getTokenAfter(node.typeArguments ?? callee, {
				filter: (token) => token.value === '(',
				includeComments: false
			})!;
			if (
				sourceCode
					.getCommentsInside(node)
					.some((comment) => comment.range[1] <= openParen.range[1]) ||
				!options.properties.every((property) =>
					MOUNT_OPTIONS.includes(getKeyName(property) ?? '')
				) ||
				!isInstanceUnused(context, node)
			) {
				return [];
			}
			const mount = prepareImport(context, {
				source: 'svelte',
				imported: 'mount',
				local: 'mount'
			});
			if (!mount) {
				return [];
			}
			return [
				{
					messageId: 'useMount',
					*fix(fixer) {
						const types = node.typeArguments ? sourceCode.getText(node.typeArguments) : '';
						const space = /\s/u.test(sourceCode.text.charAt(openParen.range[1])) ? '' : ' ';
						yield* mount.fix(fixer);
						yield fixer.replaceTextRange(
							[node.range[0], openParen.range[1]],
							`${mount.local}(${sourceCode.getText(callee)}${types},${space}`
						);
					}
				}
			];
		}

		return {
			NewExpression(node: TSESTree.NewExpression) {
				if (node.arguments.length !== 1) {
					return;
				}
				const callee = skipTypes(node.callee);
				const options = skipTypes(node.arguments[0]);
				if (
					callee.type !== 'Identifier' ||
					options.type !== 'ObjectExpression' ||
					!options.properties.some((property) => getKeyName(property) === 'target') ||
					!isSvelteComponent(context, callee)
				) {
					return;
				}
				context.report({
					node,
					messageId: 'unexpected',
					// The types can be wrong for `mount`.
					suggest:
						callee === node.callee && options === node.arguments[0]
							? getSuggestions(node, callee, options)
							: []
				});
			}
		};
	}
});

/** Skips the TypeScript syntax around an expression, e.g. `as`. */
function skipTypes(node: TSESTree.CallExpressionArgument): TSESTree.CallExpressionArgument {
	return node.type === 'TSAsExpression' ||
		node.type === 'TSTypeAssertion' ||
		node.type === 'TSNonNullExpression' ||
		node.type === 'TSSatisfiesExpression' ||
		node.type === 'TSInstantiationExpression'
		? skipTypes(node.expression)
		: node;
}

function getKeyName(property: TSESTree.ObjectLiteralElement): string | null {
	if (property.type !== 'Property' || property.computed) {
		return null;
	}
	return property.key.type === 'Identifier' ? property.key.name : String(property.key.value);
}

/** Checks whether the given identifier is a default import from a `.svelte` file. */
function isSvelteComponent(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = findVariable(context, node)?.defs[0];
	return (
		definition?.type === 'ImportBinding' &&
		definition.node.type !== 'TSImportEqualsDeclaration' &&
		getImportedName(definition.node) === 'default' &&
		(definition.parent as TSESTree.ImportDeclaration).source.value.endsWith('.svelte')
	);
}

/**
 * Checks whether the created instance is never used in the file, except for `export default`.
 * `mount` returns the exports of the component, without `$set`, `$on` and `$destroy`.
 */
function isInstanceUnused(context: RuleContext, node: TSESTree.NewExpression): boolean {
	const { parent } = node;
	if (parent.type === 'ExpressionStatement' || parent.type === 'ExportDefaultDeclaration') {
		return true;
	}
	if (
		parent.type !== 'VariableDeclarator' ||
		parent.id.type !== 'Identifier' ||
		parent.parent.parent.type === 'ExportNamedDeclaration'
	) {
		return false;
	}
	const variable = findVariable(context, parent.id);
	return Boolean(
		variable?.references.every(
			(reference) =>
				reference.init ||
				(reference.identifier as TSESTree.Identifier).parent.type === 'ExportDefaultDeclaration'
		)
	);
}
