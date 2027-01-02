import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';

const RUNES = new Set([
	'$state',
	'$derived',
	'$effect',
	'$props',
	'$bindable',
	'$inspect',
	'$host'
]);

/** Modules with classes and functions that are reactive without runes, e.g. `SvelteMap`. */
const REACTIVE_MODULES = new Set([
	'svelte/reactivity',
	'svelte/reactivity/window',
	'svelte/motion'
]);

export default createRule('no-svelte-module-without-runes', {
	meta: {
		docs: {
			description: 'disallow `.svelte.js` and `.svelte.ts` files that do not use runes',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'This file does not use runes. Remove `.svelte` from the file name, so that it does not look like it has reactive state.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'], svelteFileTypes: ['.svelte.[js|ts]'] }]
	},
	create(context) {
		const { sourceCode } = context;
		return {
			Program(node) {
				const body = sourceCode.ast.body as unknown as TSESTree.ProgramStatement[];
				if (
					body.length === 0 ||
					body.some(loadsReactiveModule) ||
					sourceCode.scopeManager.scopes.some((scope) =>
						scope.references.some((reference) => RUNES.has(reference.identifier.name))
					)
				) {
					return;
				}
				context.report({ node, loc: { line: 1, column: 0 }, messageId: 'unexpected' });
			}
		};
	}
});

/** Checks whether the statement imports or exports values of a module with reactive classes. */
function loadsReactiveModule(node: TSESTree.ProgramStatement): boolean {
	if (node.type === 'ImportDeclaration') {
		return (
			REACTIVE_MODULES.has(node.source.value) &&
			node.importKind !== 'type' &&
			node.specifiers.some(
				(specifier) => specifier.type !== 'ImportSpecifier' || specifier.importKind !== 'type'
			)
		);
	}
	if (node.type === 'ExportNamedDeclaration') {
		return (
			node.source != null &&
			REACTIVE_MODULES.has(node.source.value) &&
			node.exportKind !== 'type' &&
			node.specifiers.some((specifier) => specifier.exportKind !== 'type')
		);
	}
	return (
		node.type === 'ExportAllDeclaration' &&
		REACTIVE_MODULES.has(node.source.value) &&
		node.exportKind !== 'type'
	);
}
