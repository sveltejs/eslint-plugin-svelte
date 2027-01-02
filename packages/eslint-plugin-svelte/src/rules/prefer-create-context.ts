import type { TSESTree } from '@typescript-eslint/types';
import { ReferenceTracker } from '@eslint-community/eslint-utils';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { createRule } from '../utils/index.js';

// `createContext` was added in Svelte 5.40.0.
const shouldRun = semver.satisfies(SVELTE_VERSION, '>=5.40.0');

export default createRule('prefer-create-context', {
	meta: {
		docs: {
			description: 'require `createContext` instead of `setContext` and `getContext`',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'Use `createContext` instead of `{{name}}`. It is type-safe and does not need a key.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		if (!shouldRun) {
			return {};
		}
		return {
			Program() {
				const tracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
				for (const { node, path } of tracker.iterateEsmReferences({
					svelte: {
						[ReferenceTracker.ESM]: true,
						getContext: { [ReferenceTracker.CALL]: true },
						setContext: { [ReferenceTracker.CALL]: true }
					}
				})) {
					context.report({
						node: (node as TSESTree.CallExpression).callee,
						messageId: 'unexpected',
						data: { name: path[path.length - 1] }
					});
				}
			}
		};
	}
});
