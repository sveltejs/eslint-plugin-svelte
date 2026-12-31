import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { FindVariableContext, findVariable, isModuleScript } from '../utils/ast-utils.js';
import { createAwaitTracker } from './reference-helpers/await-tracker.js';

type Variable = NonNullable<ReturnType<typeof findVariable>>;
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

/** The functions that call a callback immediately, and the index of the callback. */
const IMMEDIATE_CALLBACKS = new Map([
	['svelte:flushSync', 0],
	['svelte:untrack', 0],
	['new Promise', 0],
	['Array.from', 1],
	...[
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
	].map((name) => [name, 0] as const)
]);

/** The known functions that are methods of a global object. */
const GLOBAL_METHODS = new Set(['$effect.pre', 'Array.from']);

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
					...extractCalls('svelte', [
						'onMount',
						'afterUpdate',
						'onDestroy',
						'flushSync',
						'untrack'
					]),
					...extractCalls('svelte/events', ['on'])
				]);
				for (const [node, name] of extractCalls('svelte', CONTEXT_FUNCTIONS)) {
					if (isInvalid(node, svelteCalls, name === 'svelte:setContext')) {
						const data = { function: name.replace('svelte:', '') };
						context.report({ node, messageId: 'unexpected', data });
					}
				}
			}
		};

		/** Extracts the calls of the functions of the module, with names such as `svelte:onMount`. */
		function extractCalls(source: string, names: string[]): Map<Call, string> {
			const { globalScope } = context.sourceCode.scopeManager;
			const calls = new Map<Call, string>();
			for (const { node, path } of new ReferenceTracker(globalScope!).iterateEsmReferences({
				[source]: {
					[ReferenceTracker.ESM]: true,
					...Object.fromEntries(names.map((name) => [name, { [ReferenceTracker.CALL]: true }]))
				}
			})) {
				const call = node as TSESTree.CallExpression;
				if (isAlwaysImported(call.callee, new FindVariableContext(context))) {
					calls.set(call, `${source}:${path[path.length - 1]}`);
				}
			}
			return calls;
		}

		/**
		 * Checks whether the expression always has an imported value.
		 * `ReferenceTracker` also follows default values and variables that are assigned again.
		 */
		function isAlwaysImported(
			expression: TSESTree.Expression,
			variableContext: FindVariableContext
		): boolean {
			const node = getInnermostExpression(expression);
			if (node.type === 'MemberExpression') return isAlwaysImported(node.object, variableContext);
			const variable = node.type === 'Identifier' ? variableContext.findVariable(node) : null;
			if (variable?.defs.length !== 1 || isReassigned(variable)) return false;
			const [def] = variable.defs;
			if (def.type === 'ImportBinding') return true;
			if (def.type !== 'Variable' || !def.node.init) return false;
			for (let id: TSESTree.Node = def.name; id !== def.node; id = id.parent!) {
				if (id.type === 'AssignmentPattern') return false;
			}
			return isAlwaysImported(def.node.init, variableContext);
		}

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
			const visitedCallbacks = new Set<AnyNode>();
			return isInvalidCall(contextCall);

			/** Marks the node as visited. Returns false if there is nothing left to check. */
			function visit(node: AnyNode, nodes = visited): boolean {
				if (nodes.has(node) || nodes.size >= MAX_STEPS) return false;
				nodes.add(node);
				return true;
			}

			/** Checks the place where the call is executed. */
			function isInvalidCall(call: Call): boolean {
				if (!visit(call)) return false;

				let child: AnyNode = call;
				let node = call.parent as AnyNode | null;
				for (; node; child = node, node = node.parent as AnyNode | null) {
					if (isFunction(node)) {
						if (node.async && awaitTracker.isAfterAwait(call)) return true;
						// Default values of parameters are not always evaluated.
						return child === node.body && !node.generator && isInvalidFunction(node);
					}
					switch (node.type) {
						case 'PropertyDefinition':
						case 'StaticBlock':
							return false;
						case 'CallExpression':
							// Svelte can restore the component after an `await` in it.
							if (getName(node) === '$derived') return false;
							break;
						case 'SvelteScriptElement':
							// Svelte restores the component for the next statement, but it is too late for `setContext`.
							return (
								isModuleScript(node) ||
								awaitTracker.isAfterAwait(call) ||
								(isWrite && awaitTracker.isAfterAsyncStatement(call))
							);
						default:
							break;
					}
				}
				// In the template
				return false;
			}

			/**
			 * Checks the places where the function is used.
			 * @param isReturned whether the checked function is not this one, but the one that it returns
			 */
			function isInvalidFunction(node: FunctionNode, isReturned = false): boolean {
				return node.type === 'FunctionDeclaration'
					? isInvalidVariable(node, isReturned)
					: isInvalidValue(node, isReturned);
			}

			/** Checks the references to the declared function. */
			function isInvalidVariable(
				node: TSESTree.FunctionDeclaration | TSESTree.VariableDeclarator,
				isReturned: boolean
			): boolean {
				const [variable] = context.sourceCode.scopeManager.getDeclaredVariables(node as never);
				if (!variable || isReassigned(variable)) return false;
				return variable.references.some(
					({ identifier }) =>
						// Ignore store subscriptions, e.g. `$name`.
						identifier.name === variable.name &&
						isInvalidValue(identifier as TSESTree.Identifier, isReturned)
				);
			}

			/** Checks the place where the expression with the function is used. */
			function isInvalidValue(expression: TSESTree.Expression, isReturned: boolean): boolean {
				if (!visit(expression, isReturned ? visitedCallbacks : visited)) return false;

				const node = getOutermostExpression(expression);
				const parent = node.parent as AnyNode;
				switch (parent.type) {
					case 'CallExpression':
					case 'NewExpression':
						if (parent.callee !== node) return isInvalidArgument(parent, node, isReturned);
						return !isReturned && parent.type === 'CallExpression' && isInvalidCall(parent);
					case 'VariableDeclarator':
						return (
							parent.init === node &&
							parent.id.type === 'Identifier' &&
							isInvalidVariable(parent, isReturned)
						);
					case 'ArrowFunctionExpression':
						return !isReturned && parent.body === node && isInvalidCleanup(parent);
					case 'ReturnStatement':
						return !isReturned && isInvalidCleanup(getFunction(parent));
					default:
						return !isReturned && isEventHandler(parent);
				}
			}

			function isInvalidArgument(
				call: Call,
				node: TSESTree.Expression,
				isReturned: boolean
			): boolean {
				const index = call.arguments.indexOf(node);
				if (call.arguments.slice(0, index).some((e) => e.type === 'SpreadElement')) return false;
				const name = getName(call);
				if (isReturned) return index === 0 && CLEANUP_CALLBACKS.has(name);
				if (LATER_CALLBACKS.get(name)?.includes(index)) return true;
				if (name === '$effect') return isWrite && index === 0;
				return IMMEDIATE_CALLBACKS.get(name) === index && isInvalidCall(call);
			}

			/** Checks whether the function that the callback returns is called as a cleanup. */
			function isInvalidCleanup(callback: FunctionNode | null): boolean {
				return (
					callback != null &&
					!callback.async &&
					!callback.generator &&
					isInvalidFunction(callback, true)
				);
			}

			/** Gets the name of the called function, as in the lists of known functions. */
			function getName(call: Call): string {
				const svelteName = svelteCalls.get(call);
				if (svelteName) return svelteName;
				const globalName = getGlobalName(call.callee);
				if (call.type === 'NewExpression') return `new ${globalName}`;
				if (globalName && (!globalName.includes('.') || GLOBAL_METHODS.has(globalName))) {
					return globalName;
				}
				const callee = getInnermostExpression(call.callee);
				return callee.type === 'MemberExpression' && !isOwnObject(callee.object)
					? `.${getPropertyName(callee)}`
					: '';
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
				(value.type === 'NewExpression' && getGlobalName(value.callee) == null)
			);
		}

		/** Gets the name of the global value, e.g. `Promise` for `window.Promise`. */
		function getGlobalName(expression: TSESTree.Expression): string | null {
			const names: string[] = [];
			let node = getInnermostExpression(expression);
			while (node.type === 'MemberExpression') {
				const name = getPropertyName(node);
				if (name == null) return null;
				names.unshift(name);
				node = getInnermostExpression(node.object);
			}
			if (node.type !== 'Identifier' || findVariable(context, node)?.defs.length) return null;
			names.unshift(node.name);
			while (names.length > 1 && GLOBAL_OBJECTS.has(names[0])) names.shift();
			return names.join('.');
		}
	}
});

/** Checks whether the variable can have another value than in its declaration. */
function isReassigned(variable: Variable): boolean {
	return variable.references.some(
		(reference) =>
			reference.isWrite() &&
			!reference.init &&
			// The parser adds a virtual write to every exported variable.
			(!(reference as { sveltePropReference?: boolean }).sveltePropReference || isProp(variable))
	);
}

/** Checks whether the parent component can set the exported variable. */
function isProp(variable: Variable): boolean {
	const [def] = variable.defs;
	if (def?.type !== 'Variable' || def.parent.kind === 'const') return false;
	let node: AnyNode | null = def.node;
	while (node && node.type !== 'SvelteScriptElement') {
		node = node.parent as AnyNode | null;
	}
	return node != null && !isModuleScript(node);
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
