import type { TSESTree } from '@typescript-eslint/types';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable } from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';

export default createRule('no-legacy-component-creation', {
	meta: {
		docs: {
			description: 'disallow creating components with `new` in favor of `mount` or `hydrate`',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'Svelte 5 components are no longer classes. Use `mount` or `hydrate` from `svelte` instead.'
		},
		type: 'problem',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		return {
			NewExpression(node: TSESTree.NewExpression) {
				if (node.arguments.length !== 1) return;
				const callee = skipTypes(node.callee);
				const options = skipTypes(node.arguments[0]);
				if (
					callee.type === 'Identifier' &&
					options.type === 'ObjectExpression' &&
					options.properties.some(
						(property) => property.type === 'Property' && getPropertyName(property) === 'target'
					) &&
					isSvelteComponent(context, callee)
				) {
					context.report({ node, messageId: 'unexpected' });
				}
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

/** Checks whether the given identifier is a default import from a `.svelte` file. */
function isSvelteComponent(context: RuleContext, node: TSESTree.Identifier): boolean {
	const definition = findVariable(context, node)?.defs[0];
	if (
		definition?.type !== 'ImportBinding' ||
		definition.parent?.type !== 'ImportDeclaration' ||
		!definition.parent.source.value.endsWith('.svelte')
	) {
		return false;
	}
	const specifier = definition.node as TSESTree.ImportClause;
	return (
		specifier.type === 'ImportDefaultSpecifier' ||
		// `import { default as App } from './App.svelte'`
		(specifier.type === 'ImportSpecifier' &&
			(specifier.imported.type === 'Identifier'
				? specifier.imported.name
				: specifier.imported.value) === 'default')
	);
}
