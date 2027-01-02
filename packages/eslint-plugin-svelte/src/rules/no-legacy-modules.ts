import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';

const LEGACY_MODULES = new Map([
	['svelte/store', 'store'],
	['svelte/legacy', 'legacy'],
	['$app/stores', 'appStores']
]);

/** These functions connect stores to runes. */
const ALLOWED_STORE_NAMES = ['fromStore', 'toStore'];

export default createRule('no-legacy-modules', {
	meta: {
		docs: {
			description: 'disallow importing from `svelte/store`, `svelte/legacy` and `$app/stores`',
			category: 'Best Practices',
			recommended: false
		},
		schema: [
			{
				type: 'object',
				properties: {
					ignoreModules: {
						type: 'array',
						items: { enum: [...LEGACY_MODULES.keys()] },
						uniqueItems: true
					}
				},
				additionalProperties: false
			}
		],
		messages: {
			store: 'Use runes, such as `$state` in a `.svelte.js` file, instead of `svelte/store`.',
			legacy:
				'`svelte/legacy` is deprecated. It only exists to help with the migration to Svelte 5.',
			appStores: 'Use `$app/state` instead of `$app/stores`, which was removed in SvelteKit 3.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		const ignoreModules: string[] = context.options[0]?.ignoreModules ?? [];

		/** Reports the module, unless only allowed names are used from it. */
		function check(source: TSESTree.Node | null, names: (string | null)[] | null) {
			if (source?.type !== 'Literal' || typeof source.value !== 'string') return;
			const messageId = LEGACY_MODULES.get(source.value);
			if (
				!messageId ||
				ignoreModules.includes(source.value) ||
				names?.every(
					(name) => messageId === 'store' && name != null && ALLOWED_STORE_NAMES.includes(name)
				)
			) {
				return;
			}
			context.report({ node: source, messageId });
		}

		return {
			ImportDeclaration(node: TSESTree.ImportDeclaration) {
				if (node.importKind === 'type') return;
				check(
					node.source,
					node.specifiers
						.filter(
							(specifier) => specifier.type !== 'ImportSpecifier' || specifier.importKind !== 'type'
						)
						.map((specifier) =>
							specifier.type === 'ImportSpecifier' ? getName(specifier.imported) : null
						)
				);
			},
			ExportNamedDeclaration(node: TSESTree.ExportNamedDeclaration) {
				if (node.exportKind === 'type') return;
				check(
					node.source,
					node.specifiers
						.filter((specifier) => specifier.exportKind !== 'type')
						.map((specifier) => getName(specifier.local))
				);
			},
			ExportAllDeclaration(node: TSESTree.ExportAllDeclaration) {
				if (node.exportKind === 'type') return;
				check(node.source, null);
			},
			ImportExpression(node: TSESTree.ImportExpression) {
				check(node.source, null);
			}
		};
	}
});

function getName(node: TSESTree.Identifier | TSESTree.StringLiteral): string {
	return node.type === 'Identifier' ? node.name : node.value;
}
