import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { Rule } from 'eslint';
import type { AST } from 'svelte-eslint-parser';
import { getFunctionHeadLocation, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, getParent } from '../utils/ast-utils.js';
import type { TS, TypeScript } from '../utils/ts-utils/index.js';
import {
	getCallSignaturesOfType,
	getTypeScriptTools,
	isVoidType
} from '../utils/ts-utils/index.js';
import { createStoreChecker, extractStoreReferences } from './reference-helpers/svelte-store.js';

type FunctionInfo = {
	upper: FunctionInfo | null;
	/** Whether the function is an updater passed to a store's `update`. */
	isUpdater: boolean;
	currentSegments: Set<Rule.CodePathSegment>;
};

export default createRule('require-store-update-return', {
	meta: {
		docs: {
			description: 'require store `update` callbacks to return a value',
			category: 'Possible Errors',
			recommended: false
		},
		schema: [],
		messages: {
			missingReturn:
				'Expected the store `update` callback to return a value. Otherwise, the store is set to `undefined`.',
			missingReturnValue: 'Expected the store `update` callback to return a value.'
		},
		type: 'problem'
	},
	create(context) {
		const sourceCode = context.sourceCode;
		const tools = getTypeScriptTools(context);
		const isStore = createStoreChecker(context);
		/** Variables of the `update` function destructured from `writable()` */
		const updateVariables = new Set<Variable>();
		let functionInfo: FunctionInfo | null = null;

		/**
		 * Checks whether the given expression is the `update` function of a store.
		 */
		function isUpdateFunction(callee: TSESTree.Expression): boolean {
			if (callee.type === 'Identifier') {
				if (callee.name.startsWith('$')) {
					return false;
				}
				const variable = findVariable(context, callee);
				return variable != null && updateVariables.has(variable);
			}
			return (
				callee.type === 'MemberExpression' &&
				getPropertyName(callee) === 'update' &&
				callee.object.type !== 'Super' &&
				isStore(callee.object)
			);
		}

		/**
		 * Checks whether the given `update` function requires its updater to return a value.
		 * With type information, this is only the case when the updater type is callable and does not
		 * allow returning `void`, so `Writable<void>` and custom `update` methods that take a mutating
		 * callback are skipped.
		 */
		function requiresReturnValue(callee: TSESTree.Expression): boolean {
			if (!tools) {
				return true;
			}
			const tsNode = tools.service.esTreeNodeToTSNodeMap.get(callee);
			if (!tsNode) {
				return false;
			}
			const checker = tools.service.program.getTypeChecker();
			const updaterSignatures = getCallSignaturesOfType(checker.getTypeAtLocation(tsNode)).flatMap(
				(signature) => {
					const updater = signature.parameters[0];
					return updater
						? getCallSignaturesOfType(
								checker.getApparentType(checker.getTypeOfSymbolAtLocation(updater, tsNode))
							)
						: [];
				}
			);
			return (
				updaterSignatures.length > 0 &&
				updaterSignatures.every(
					(signature) => !maybeVoidType(checker.getReturnTypeOfSignature(signature), tools.ts)
				)
			);
		}

		/**
		 * Checks whether the given function is passed to a store's `update` as the updater.
		 */
		function isUpdater(node: TSESTree.Node): boolean {
			if (
				(node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') ||
				node.async ||
				node.generator
			) {
				return false;
			}
			const parent = getParent(node);
			return (
				parent?.type === 'CallExpression' &&
				parent.arguments[0] === node &&
				isUpdateFunction(parent.callee) &&
				requiresReturnValue(parent.callee)
			);
		}

		/**
		 * Reports the given updater if the end of its body is reachable.
		 */
		function checkLastSegment(
			node: TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression
		) {
			if (
				!functionInfo?.isUpdater ||
				node.body.type !== 'BlockStatement' ||
				![...functionInfo.currentSegments].some((segment) => segment.reachable)
			) {
				return;
			}
			context.report({
				node,
				loc: getFunctionHeadLocation(node, sourceCode as never),
				messageId: 'missingReturn'
			});
		}

		return {
			Program() {
				for (const { node } of extractStoreReferences(context, ['writable'])) {
					const parent = getParent(node);
					if (parent?.type !== 'VariableDeclarator' || parent.id.type !== 'ObjectPattern') {
						continue;
					}
					for (const property of parent.id.properties) {
						if (
							property.type === 'Property' &&
							property.value.type === 'Identifier' &&
							getPropertyName(property) === 'update'
						) {
							const variable = findVariable(context, property.value);
							// A reassigned variable may no longer hold the store's `update`.
							if (variable?.references.every((ref) => ref.init || !ref.isWrite())) {
								updateVariables.add(variable);
							}
						}
					}
				}
			},
			onCodePathStart(_codePath: Rule.CodePath, node: TSESTree.Node | AST.SvelteNode) {
				functionInfo = {
					upper: functionInfo,
					isUpdater: isUpdater(node as TSESTree.Node),
					currentSegments: new Set()
				};
			},
			onCodePathEnd() {
				functionInfo = functionInfo?.upper ?? null;
			},
			onCodePathSegmentStart(segment: Rule.CodePathSegment) {
				functionInfo?.currentSegments.add(segment);
			},
			onCodePathSegmentEnd(segment: Rule.CodePathSegment) {
				functionInfo?.currentSegments.delete(segment);
			},
			onUnreachableCodePathSegmentStart(segment: Rule.CodePathSegment) {
				functionInfo?.currentSegments.add(segment);
			},
			onUnreachableCodePathSegmentEnd(segment: Rule.CodePathSegment) {
				functionInfo?.currentSegments.delete(segment);
			},
			ReturnStatement(node: TSESTree.ReturnStatement) {
				if (functionInfo?.isUpdater && !node.argument) {
					context.report({
						node,
						messageId: 'missingReturnValue'
					});
				}
			},
			'ArrowFunctionExpression:exit': checkLastSegment,
			'FunctionExpression:exit': checkLastSegment
		};
	}
});

/**
 * Checks whether the given type is `void` or a union that includes `void`.
 */
function maybeVoidType(type: TS.Type, ts: TypeScript): boolean {
	if (type.isUnion()) {
		return type.types.some((t) => maybeVoidType(t, ts));
	}
	return isVoidType(type, ts);
}
