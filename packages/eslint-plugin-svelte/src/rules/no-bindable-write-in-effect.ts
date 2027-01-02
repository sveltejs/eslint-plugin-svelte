import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';

type FunctionNode =
	| TSESTree.ArrowFunctionExpression
	| TSESTree.FunctionExpression
	| TSESTree.FunctionDeclaration;

/** Array methods that call their callback right away. */
const ARRAY_METHODS = new Set([
	'every',
	'filter',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flatMap',
	'forEach',
	'map',
	'reduce',
	'reduceRight',
	'some'
]);

export default createRule('no-bindable-write-in-effect', {
	meta: {
		docs: {
			description: 'disallow assigning to `$bindable` props in `$effect`',
			category: 'Best Practices',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'Do not assign to the bindable prop `{{name}}` in an effect. It changes the state of the parent from an effect of the child, and can start an endless loop. Assign it in an event handler, or use a function binding.'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['5'],
				svelteFileTypes: ['.svelte'],
				runes: [true, 'undetermined']
			}
		]
	},
	create(context) {
		const { sourceCode } = context;
		const bindables: Variable[] = [];
		const awaits = new Map<FunctionNode, number[]>();

		/** Remembers where the function waits. */
		function addAwait(node: TSESTree.AwaitExpression | TSESTree.ForOfStatement) {
			const fn = getFunction(node);
			if (fn) awaits.set(fn, [...(awaits.get(fn) ?? []), node.range[0]]);
		}

		/** Checks whether the assignment runs while the effect runs, and not later. */
		function isInEffect(identifier: TSESTree.Node): boolean {
			let node: TSESTree.Node = getAssignment(identifier);
			for (let fn = getFunction(node); fn; fn = getFunction(node)) {
				const end = node.range[1];
				if (awaits.get(fn)?.some((start) => start < end)) return false;
				const { parent } = fn;
				if (parent.type !== 'CallExpression') return false;
				if (parent.arguments[0] === fn && isEffect(parent.callee)) return true;
				if (!isCalledRightAway(fn, parent)) return false;
				node = parent;
			}
			return false;
		}

		return {
			AwaitExpression: addAwait,
			'ForOfStatement[await=true]': addAwait,
			VariableDeclarator(node: TSESTree.VariableDeclarator) {
				if (node.id.type !== 'ObjectPattern' || !node.init || !isRuneCall(node.init, '$props')) {
					return;
				}
				const names = new Set(
					node.id.properties.flatMap((property) =>
						property.type === 'Property' &&
						property.value.type === 'AssignmentPattern' &&
						property.value.left.type === 'Identifier' &&
						isRuneCall(property.value.right, '$bindable')
							? [property.value.left.name]
							: []
					)
				);
				bindables.push(
					...sourceCode.getDeclaredVariables(node).filter((variable) => names.has(variable.name))
				);
			},
			'Program:exit'() {
				for (const { name, references } of bindables) {
					// `[value = 1] = array` has two references for the same identifier.
					const identifiers = new Set(
						references
							.filter((reference) => reference.isWrite() && !reference.init)
							.map((reference) => reference.identifier)
					);
					for (const identifier of identifiers) {
						if (!isInEffect(identifier)) continue;
						context.report({ node: identifier, messageId: 'unexpected', data: { name } });
					}
				}
			}
		};
	}
});

function isFunction(node: TSESTree.Node): node is FunctionNode {
	return (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionExpression' ||
		node.type === 'FunctionDeclaration'
	);
}

/** Get the function that contains the node. */
function getFunction(node: TSESTree.Node): FunctionNode | null {
	let parent = node.parent;
	while (parent && !isFunction(parent)) parent = parent.parent;
	return parent ?? null;
}

/** Get the assignment of the written variable. The variable is set at its end. */
function getAssignment(identifier: TSESTree.Node): TSESTree.Node {
	let node: TSESTree.Node | undefined = identifier;
	while (
		node &&
		!isFunction(node) &&
		node.type !== 'AssignmentExpression' &&
		node.type !== 'UpdateExpression'
	) {
		node = node.parent;
	}
	return node && !isFunction(node) ? node : identifier;
}

/** Checks for functions that run at the place where they are written. */
function isCalledRightAway(fn: FunctionNode, call: TSESTree.CallExpression): boolean {
	if (fn.generator) return false;
	if (call.callee === (fn as TSESTree.Node)) return true;
	if (call.arguments[0] !== fn) return false;
	const { callee } = call;
	return callee.type === 'MemberExpression'
		? ARRAY_METHODS.has(getPropertyName(callee) ?? '')
		: callee.type === 'Identifier' && callee.name === 'untrack';
}

/** Checks for `$effect` and `$effect.pre`. */
function isEffect(callee: TSESTree.Expression): boolean {
	return callee.type === 'MemberExpression'
		? callee.object.type === 'Identifier' &&
				callee.object.name === '$effect' &&
				getPropertyName(callee) === 'pre'
		: callee.type === 'Identifier' && callee.name === '$effect';
}

/** Checks for a call of the rune, also with TypeScript syntax around it. */
function isRuneCall(node: TSESTree.Expression, name: string): boolean {
	if (
		node.type === 'TSAsExpression' ||
		node.type === 'TSSatisfiesExpression' ||
		node.type === 'TSNonNullExpression' ||
		node.type === 'TSTypeAssertion'
	) {
		return isRuneCall(node.expression, name);
	}
	return (
		node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === name
	);
}
