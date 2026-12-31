import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, isModuleScript } from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';
import { createAwaitTracker } from './reference-helpers/await-tracker.js';

type AnyNode = TSESTree.Node | AST.SvelteNode;
type Call = TSESTree.CallExpression | TSESTree.NewExpression;
type FunctionNode =
	| TSESTree.FunctionDeclaration
	| TSESTree.FunctionExpression
	| TSESTree.ArrowFunctionExpression;

const CONTEXT_FUNCTIONS = ['setContext', 'getContext', 'hasContext', 'getAllContexts'];

/**
 * The functions that call a callback after the initialization, and the indexes of the callbacks.
 * Methods start with a dot, and functions of Svelte with the module name.
 */
const LATER_CALLBACKS = new Map([
	['svelte:onMount', [0]],
	['svelte:afterUpdate', [0]],
	['svelte:onDestroy', [0]],
	['svelte/events:on', [2]],
	['setTimeout', [0]],
	['setInterval', [0]],
	['setImmediate', [0]],
	['queueMicrotask', [0]],
	['requestAnimationFrame', [0]],
	['requestIdleCallback', [0]],
	['addEventListener', [1]],
	['.addEventListener', [1]],
	['.then', [0, 1]],
	['.catch', [0]],
	['.finally', [0]]
]);

/** The functions that call the function which their callback returns after the initialization. */
const CLEANUP_CALLBACKS = new Set(['svelte:onMount', '$effect', '$effect.pre']);

/** The functions that call the first argument immediately. */
const IMMEDIATE_CALLBACKS = new Set([
	'svelte:flushSync',
	'svelte:untrack',
	'new Promise',
	'.every',
	'.filter',
	'.find',
	'.findIndex',
	'.findLast',
	'.findLastIndex',
	'.flatMap',
	'.forEach',
	'.map',
	'.reduce',
	'.reduceRight',
	'.some',
	'.sort',
	'.toSorted'
]);

/** Prevents a stack overflow for very long chains of functions. */
const MAX_STEPS = 1000;

const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
const ELEMENTS_WITH_EVENTS = new Set([
	'svelte:body',
	'svelte:document',
	'svelte:element',
	'svelte:window'
]);

export default createRule('valid-context-access', {
	meta: {
		docs: {
			description: 'require context functions to be called during component initialization',
			category: 'Possible Errors',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected: 'Do not call {{function}} except during component initialization.'
		},
		type: 'problem',
		conditions: [{ svelteFileTypes: ['.svelte'] }]
	},
	create(context) {
		if (!context.sourceCode.parserServices.isSvelte) {
			return {};
		}

		const awaitTracker = createAwaitTracker();

		return {
			...awaitTracker.visitor,
			'Program:exit'() {
				const svelteCalls = new Map([
					...extractCalls(context, 'svelte', [
						'onMount',
						'afterUpdate',
						'onDestroy',
						'flushSync',
						'untrack'
					]),
					...extractCalls(context, 'svelte/events', ['on'])
				]);
				for (const [node, name] of extractCalls(context, 'svelte', CONTEXT_FUNCTIONS)) {
					if (isInvalid(node, svelteCalls, name === 'svelte:setContext')) {
						const data = { function: name.replace('svelte:', '') };
						context.report({ node, messageId: 'unexpected', data });
					}
				}
			}
		};

		/**
		 * Checks whether the call of a context function may run after the initialization.
		 * It only follows functions to the places that certainly call them.
		 * @param isWrite whether the function is `setContext`. The others also work in `$effect`.
		 */
		function isInvalid(
			contextCall: Call,
			svelteCalls: Map<Call, string>,
			isWrite: boolean
		): boolean {
			const visited = new Set<AnyNode>();
			return isInvalidCall(contextCall);

			/** Marks the node as visited. Returns false if there is nothing left to check. */
			function visit(node: AnyNode): boolean {
				if (visited.has(node) || visited.size >= MAX_STEPS) return false;
				visited.add(node);
				return true;
			}

			/** Checks the place where the call is executed. */
			function isInvalidCall(call: Call): boolean {
				if (!visit(call)) return false;

				/** The `$derived` call or the expression in the template that contains the call. */
				let reactive: TSESTree.Node | null = null;
				let child: AnyNode = call;
				let node = call.parent as AnyNode | null;
				for (; node; child = node, node = node.parent as AnyNode | null) {
					if (isFunction(node)) {
						if (node.async && awaitTracker.isAfterAwait(call, reactive)) return true;
						// Default values of parameters are not always evaluated.
						return child === node.body && !node.generator && isInvalidFunction(node);
					}
					switch (node.type) {
						case 'PropertyDefinition':
						case 'StaticBlock':
							return false;
						case 'SvelteConstTag':
							// Svelte restores the component after every `await` in it.
							return false;
						case 'CallExpression':
							if (getName(node) === '$derived') reactive = node;
							break;
						case 'SvelteScriptElement':
							// Svelte restores the component for the next statement, but it is too late for `setContext`.
							return (
								isModuleScript(node) ||
								awaitTracker.isAfterAwait(call, reactive) ||
								(isWrite && awaitTracker.isAfterAsyncStatement(call))
							);
						default:
							if (node.type.startsWith('Svelte') && !child.type.startsWith('Svelte')) {
								reactive = child as TSESTree.Node;
							}
							break;
					}
				}
				return awaitTracker.isAfterAwait(call, reactive);
			}

			/** Checks the places where the function is used. */
			function isInvalidFunction(node: FunctionNode): boolean {
				return node.type === 'FunctionDeclaration' ? isInvalidVariable(node) : isInvalidValue(node);
			}

			/** Checks the references to the declared function. */
			function isInvalidVariable(
				node: TSESTree.FunctionDeclaration | TSESTree.VariableDeclarator
			): boolean {
				const [variable] = context.sourceCode.scopeManager.getDeclaredVariables(node as never);
				if (!variable || variable.references.some((e) => e.isWrite() && !e.init)) return false;
				return variable.references.some(
					({ identifier }) =>
						// Ignore store subscriptions, e.g. `$name`.
						identifier.name === variable.name && isInvalidValue(identifier as TSESTree.Identifier)
				);
			}

			/** Checks the place where the expression with the function is used. */
			function isInvalidValue(expression: TSESTree.Expression): boolean {
				if (!visit(expression)) return false;

				const node = getOutermostExpression(expression);
				const parent = node.parent as AnyNode;
				switch (parent.type) {
					case 'CallExpression':
					case 'NewExpression':
						if (parent.callee !== node) return isInvalidArgument(parent, node);
						return parent.type === 'CallExpression' && isInvalidCall(parent);
					case 'VariableDeclarator':
						return (
							parent.init === node && parent.id.type === 'Identifier' && isInvalidVariable(parent)
						);
					case 'ArrowFunctionExpression':
						return parent.body === node && isCleanupCallback(parent);
					case 'ReturnStatement':
						return isCleanupCallback(getFunction(parent));
					default:
						return isEventHandler(parent);
				}
			}

			function isInvalidArgument(call: Call, node: TSESTree.Expression): boolean {
				const index = call.arguments.indexOf(node);
				if (call.arguments.slice(0, index).some((e) => e.type === 'SpreadElement')) return false;
				const name = getName(call);
				if (LATER_CALLBACKS.get(name)?.includes(index)) return true;
				if (index !== 0) return false;
				if (name === '$effect') return isWrite;
				return IMMEDIATE_CALLBACKS.has(name) && isInvalidCall(call);
			}

			/** Checks whether the function that the given function returns is called as a cleanup. */
			function isCleanupCallback(callback: FunctionNode | null): boolean {
				if (!callback || callback.type === 'FunctionDeclaration') return false;
				if (callback.async || callback.generator) return false;
				const node = getOutermostExpression(callback);
				const { parent } = node;
				return (
					parent?.type === 'CallExpression' &&
					parent.arguments[0] === node &&
					CLEANUP_CALLBACKS.has(getName(parent))
				);
			}

			/** Gets the name of the called function, as in the lists of known functions. */
			function getName(call: Call): string {
				const callee = getInnermostExpression(call.callee);
				const svelteName = svelteCalls.get(call);
				if (svelteName) return svelteName;
				if (callee.type === 'Identifier') {
					if (!isGlobal(callee)) return '';
					return call.type === 'NewExpression' ? `new ${callee.name}` : callee.name;
				}
				if (callee.type !== 'MemberExpression' || call.type === 'NewExpression') return '';
				const property = getPropertyName(callee) ?? '';
				const object = getInnermostExpression(callee.object);
				if (object.type === 'Identifier' && isGlobal(object)) {
					if (GLOBAL_OBJECTS.has(object.name)) return property;
					if (object.name === '$effect') return `$effect.${property}`;
				}
				return isOwnObject(object) ? '' : `.${property}`;
			}
		}

		/** Checks whether the object has methods of this file or of a package, e.g. another `then`. */
		function isOwnObject(node: TSESTree.Expression): boolean {
			const def = node.type === 'Identifier' ? findVariable(context, node)?.defs[0] : null;
			const init = def?.type === 'Variable' && def.node.id === def.name ? def.node.init : null;
			const value = getInnermostExpression(init ?? node);
			return (
				value.type === 'ThisExpression' ||
				value.type === 'ObjectExpression' ||
				(value.type === 'NewExpression' &&
					!(value.callee.type === 'Identifier' && isGlobal(value.callee)))
			);
		}

		function isGlobal(node: TSESTree.Identifier): boolean {
			return !findVariable(context, node)?.defs.length;
		}
	}
});

/** Extracts the calls of the functions of the module, with names such as `svelte:onMount`. */
function extractCalls(context: RuleContext, source: string, names: string[]): Map<Call, string> {
	const referenceTracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
	const calls = new Map<Call, string>();
	for (const { node, path } of referenceTracker.iterateEsmReferences({
		[source]: {
			[ReferenceTracker.ESM]: true,
			...Object.fromEntries(names.map((name) => [name, { [ReferenceTracker.CALL]: true }]))
		}
	})) {
		calls.set(node as TSESTree.CallExpression, `${source}:${path[path.length - 1]}`);
	}
	return calls;
}

/** Checks whether the node is an event handler of an element. */
function isEventHandler(node: AnyNode): boolean {
	if (node.type === 'SvelteDirective') {
		return node.kind === 'EventHandler' && hasEvents(node.parent);
	}
	const attribute = node.type === 'SvelteMustacheTag' ? node.parent : node;
	if (attribute.type !== 'SvelteAttribute' && attribute.type !== 'SvelteShorthandAttribute') {
		return false;
	}
	const { attributes } = attribute.parent;
	return (
		/^on./u.test(attribute.key.name) &&
		hasEvents(attribute.parent) &&
		// A spread attribute can replace the event handler.
		!attributes.slice(attributes.indexOf(attribute)).some((e) => e.type === 'SvelteSpreadAttribute')
	);
}

/** Checks whether the tag is of an element. A component can call its props at any time. */
function hasEvents({ parent }: AST.SvelteStartTag): boolean {
	return (
		parent.type === 'SvelteElement' &&
		(parent.kind === 'html' ||
			(parent.kind === 'special' && ELEMENTS_WITH_EVENTS.has(parent.name.name)))
	);
}

/** Gets the function that contains the given statement. */
function getFunction(node: TSESTree.ReturnStatement): FunctionNode | null {
	let current: AnyNode | null = node;
	while (current && !isFunction(current)) {
		current = current.parent as AnyNode | null;
	}
	return current;
}

function isFunction(node: AnyNode): node is FunctionNode {
	return (
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression' ||
		node.type === 'ArrowFunctionExpression'
	);
}

/** Gets the outermost expression that can have the value of the given expression. */
function getOutermostExpression(node: TSESTree.Expression): TSESTree.Expression {
	const { parent } = node;
	switch (parent?.type) {
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion':
		case 'TSInstantiationExpression':
		case 'ChainExpression':
			return getOutermostExpression(parent);
		case 'ConditionalExpression':
			return parent.test === node ? node : getOutermostExpression(parent);
		case 'LogicalExpression':
			return parent.left === node && parent.operator === '&&'
				? node
				: getOutermostExpression(parent);
		default:
			return node;
	}
}

/** Removes the type assertions around the given expression. */
function getInnermostExpression(node: TSESTree.Expression): TSESTree.Expression {
	switch (node.type) {
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion':
		case 'TSInstantiationExpression':
		case 'ChainExpression':
			return getInnermostExpression(node.expression);
		default:
			return node;
	}
}
