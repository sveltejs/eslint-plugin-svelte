import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, isModuleScript } from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';
import { createAwaitTracker } from './reference-helpers/await-tracker.js';

type AnyNode = TSESTree.Node | AST.SvelteNode;
type Variable = NonNullable<ReturnType<typeof findVariable>>;
type Call = TSESTree.CallExpression | TSESTree.NewExpression;
type FunctionNode =
	| TSESTree.FunctionDeclaration
	| TSESTree.FunctionExpression
	| TSESTree.ArrowFunctionExpression;
type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type Callable = FunctionNode | AST.SvelteSnippetBlock;

/** Calls the value, in a `Path`. */
const CALL = Symbol('call');
/** Creates an instance of the value, in a `Path`. */
const NEW = Symbol('new');
/**
 * What has to be done with a value to run the checked code.
 * e.g. `[CALL]` for `() => getContext()`, and `['a', CALL]` for `{ a: () => getContext() }`.
 */
type Path = readonly (string | typeof CALL | typeof NEW)[];

/** A local function that received the checked function as an argument, and the call that passed it. */
type Frame = { callable: Callable; call: Call; parent: Frame | null; id: string };

const CONTEXT_FUNCTIONS = ['setContext', 'getContext', 'hasContext', 'getAllContexts'];
const LIFECYCLE_FUNCTIONS = ['onMount', 'beforeUpdate', 'afterUpdate', 'onDestroy'];
/** Functions of Svelte that call the callback immediately, and return its result. */
const SYNC_FUNCTIONS = ['untrack', 'flushSync'];
const TASK_FUNCTIONS = new Set([
	'setTimeout',
	'setInterval',
	'setImmediate',
	'queueMicrotask',
	'requestAnimationFrame',
	'requestIdleCallback'
]);
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
/** Runes that return the value of the argument. */
const VALUE_RUNES = new Set(['$state', '$state.raw', '$derived', '$bindable']);
const PROMISE_METHODS = new Set(['then', 'catch', 'finally']);
/** Array methods that call the callback immediately. */
const ITERATION_METHODS = new Set([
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
/** Limits the work for code with many combinations of helper functions. */
const MAX_STEPS = 1000;
/** Limits the depth of objects, e.g. for `object.self = object`. */
const MAX_PATH_LENGTH = 8;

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
				awaitTracker.finish();
				const svelteCalls = new Map([
					...extractCalls(context, 'svelte', [...LIFECYCLE_FUNCTIONS, ...SYNC_FUNCTIONS]),
					...extractCalls(context, 'svelte/events', ['on'])
				]);
				for (const [node, name] of extractCalls(context, 'svelte', CONTEXT_FUNCTIONS)) {
					const checker = createChecker(svelteCalls, name === 'setContext');
					if (checker.isInvalidCall(node, null)) {
						context.report({ node, messageId: 'unexpected', data: { function: name } });
					}
				}
			}
		};

		/**
		 * Creates a checker for one call of a context function.
		 * It follows the functions that contain the call to the places where they are called.
		 * @param isWrite whether the function is `setContext`. It must not be called once the component
		 * is initialized, while the others work wherever Svelte knows the current component,
		 * e.g. in the template or in `$effect`.
		 */
		function createChecker(svelteCalls: Map<Call, string>, isWrite: boolean) {
			const visited = new Map<AnyNode, Set<string>>();
			let steps = 0;
			return { isInvalidCall };

			/** Marks the node as visited. Returns false if there is nothing left to check. */
			function visit(node: AnyNode, path: Path, frame: Frame | null): boolean {
				if (path.length > MAX_PATH_LENGTH) return false;
				const key = `${path.map(String).join('.')}|${frame?.id ?? ''}`;
				const keys = visited.get(node) ?? new Set();
				visited.set(node, keys);
				if (keys.has(key) || ++steps > MAX_STEPS) return false;
				keys.add(key);
				return true;
			}

			/** Checks whether the given call may be executed at an invalid place. */
			function isInvalidCall(call: Call, frame: Frame | null): boolean {
				if (!visit(call, [], frame)) return false;

				const afterAwait = awaitTracker.isAfterAwait(call);
				let child: AnyNode = call;
				let node = call.parent as AnyNode | null;
				for (; node; child = node, node = node.parent as AnyNode | null) {
					if (isFunction(node)) {
						if (node.async && afterAwait) return true;
						return isInvalidFunction(node, [], frame);
					}
					if (node.type === 'PropertyDefinition' && !node.static && child === node.value) {
						// It runs when the class is instantiated.
						return isInvalidClass(node.parent.parent, [NEW], frame);
					}
					if (node.type === 'SvelteScriptElement') {
						if (isModuleScript(node)) return true;
						return afterAwait && isWrite;
					}
					if (
						(node.type === 'SvelteReactiveStatement' ||
							(node.type === 'CallExpression' && getRuneName(node) === '$derived')) &&
						isWrite
					) {
						return true;
					}
				}
				// In the template
				return isWrite;
			}

			/** Checks the result of the given call, or the place of the call if the path is empty. */
			function isInvalidResult(call: Call, path: Path, frame: Frame | null): boolean {
				return path.length ? isInvalidValue(call, path, frame) : isInvalidCall(call, frame);
			}

			/** Checks the return value of the function, or its body if the path is empty. */
			function isInvalidFunction(node: FunctionNode, path: Path, frame: Frame | null): boolean {
				// The body of a generator runs when it is iterated, and async functions return a promise.
				if (node.generator || (node.async && path.length)) return false;
				const current = findFrame(frame, node);
				if (current) {
					// Only the call that passed the checked function is relevant, not other callers.
					return isInvalidResult(current.call, path, current.parent);
				}
				if (node.type === 'FunctionDeclaration') {
					return isInvalidVariable(getDeclaredVariable(node), [CALL, ...path], frame);
				}
				return isInvalidValue(node, [CALL, ...path], frame);
			}

			/** Checks the uses of the class. */
			function isInvalidClass(node: ClassNode, path: Path, frame: Frame | null): boolean {
				if (node.type === 'ClassDeclaration') {
					return isInvalidVariable(getDeclaredVariable(node), path, frame);
				}
				return isInvalidValue(node, path, frame);
			}

			/**
			 * Checks the uses of the variable that has the checked value.
			 * @param origin the assignment that set the property, or the assigned identifier
			 */
			function isInvalidVariable(
				variable: Variable | null,
				path: Path,
				frame: Frame | null,
				origin?: TSESTree.AssignmentExpression | TSESTree.Identifier
			): boolean {
				if (!variable || isReassigned(variable, origin)) return false;
				const references = variable.references
					.map((reference) => reference.identifier as TSESTree.Identifier)
					// Ignore store subscriptions, e.g. `$name`.
					.filter((identifier) => identifier.name === variable.name);
				if (references.some((identifier) => isPropertyOverwritten(identifier, path[0], origin))) {
					return false;
				}
				return references.some((identifier) => isInvalidValue(identifier, path, frame));
			}

			/** Checks the variables in the pattern that receives the checked value. */
			function isInvalidPattern(
				node: TSESTree.Node,
				path: Path,
				frame: Frame | null,
				origin?: TSESTree.AssignmentExpression
			): boolean {
				const [key, ...rest] = path;
				switch (node.type) {
					case 'Identifier':
						return isInvalidVariable(getVariable(node), path, frame, node);
					case 'AssignmentPattern':
						return isInvalidPattern(node.left, path, frame);
					case 'ObjectPattern':
						for (const property of node.properties) {
							if (property.type === 'RestElement') {
								return isInvalidPattern(property.argument, path, frame);
							}
							if (typeof key === 'string' && getPropertyName(property) === key) {
								return isInvalidPattern(property.value, rest, frame);
							}
						}
						return false;
					case 'ArrayPattern':
						return node.elements.some((element, index) => {
							if (typeof key !== 'string' || !element) return false;
							if (element.type === 'RestElement') {
								return (
									Number(key) >= index &&
									isInvalidPattern(element.argument, [String(Number(key) - index), ...rest], frame)
								);
							}
							return key === String(index) && isInvalidPattern(element, rest, frame);
						});
					case 'MemberExpression': {
						const name = getPropertyName(node);
						if (name == null) return false;
						const object = getInnermostExpression(node.object);
						if (object.type === 'Identifier' && resolve(object)?.type === 'ObjectExpression') {
							return isInvalidVariable(getVariable(object), [name, ...path], frame, origin);
						}
						// e.g. `window.onclick = fn`
						return object.type !== 'ThisExpression' && isEventHandler([name, ...path]);
					}
					default:
						return false;
				}
			}

			/** Checks where the value of the given expression is used. */
			function isInvalidValue(
				expression: TSESTree.Expression,
				path: Path,
				frame: Frame | null
			): boolean {
				if (!visit(expression, path, frame)) return false;

				const node = getOutermostExpression(expression);
				const parent = node.parent as AnyNode;
				const [key, ...rest] = path;
				switch (parent.type) {
					case 'CallExpression':
						if (parent.callee === node) {
							return key === CALL && isInvalidResult(parent, rest, frame);
						}
						return isInvalidArgument(parent, node, path, frame);
					case 'NewExpression':
						if (parent.callee === node) {
							return key === NEW && isInvalidResult(parent, rest, frame);
						}
						return isInvalidArgument(parent, node, path, frame);
					case 'MemberExpression': {
						if (parent.object !== node) return false;
						const name = getPropertyName(parent);
						if (name != null && name === key) return isInvalidValue(parent, rest, frame);
						// e.g. `fn.call()`
						const callee = getOutermostExpression(parent);
						const call = callee.parent;
						if (key !== CALL || call?.type !== 'CallExpression' || call.callee !== callee) {
							return false;
						}
						if (name === 'call' || name === 'apply') return isInvalidResult(call, rest, frame);
						return name === 'bind' && isInvalidValue(call, path, frame);
					}
					case 'Property': {
						const object = parent.parent;
						if (object.type !== 'ObjectExpression' || parent.value !== node) return false;
						const name = getPropertyName(parent);
						return (
							parent.kind === 'init' &&
							name != null &&
							!hasPropertyAfter(object, parent, name) &&
							isInvalidValue(object, [name, ...path], frame)
						);
					}
					case 'SpreadElement':
						return (
							parent.parent.type === 'ObjectExpression' &&
							typeof key === 'string' &&
							!hasPropertyAfter(parent.parent, parent, key) &&
							isInvalidValue(parent.parent, path, frame)
						);
					case 'ArrayExpression': {
						const index = parent.elements.indexOf(node);
						return (
							!parent.elements.slice(0, index).some((e) => e?.type === 'SpreadElement') &&
							isInvalidValue(parent, [String(index), ...path], frame)
						);
					}
					case 'MethodDefinition':
					case 'PropertyDefinition': {
						const owner = parent.parent.parent;
						if (parent.value !== node) return false;
						if (parent.type === 'MethodDefinition' && parent.kind !== 'method') {
							return parent.kind === 'constructor' && isInvalidClass(owner, [NEW, ...rest], frame);
						}
						const name = getPropertyName(parent);
						return (
							name != null &&
							isInvalidClass(owner, parent.static ? [name, ...path] : [NEW, name, ...path], frame)
						);
					}
					case 'VariableDeclarator':
						return parent.init === node && isInvalidPattern(parent.id, path, frame);
					case 'AssignmentExpression':
						return (
							parent.right === node &&
							['=', '??=', '||='].includes(parent.operator) &&
							(isInvalidPattern(parent.left, path, frame, parent) ||
								isInvalidValue(parent, path, frame))
						);
					case 'AssignmentPattern':
						return parent.right === node && isInvalidDefault(parent, path, frame);
					case 'ArrowFunctionExpression':
						return parent.body === node && isInvalidFunction(parent, path, frame);
					case 'ReturnStatement': {
						const owner = getFunction(parent);
						return owner != null && isInvalidFunction(owner, path, frame);
					}
					case 'ForOfStatement':
						return (
							parent.right === node &&
							typeof key === 'string' &&
							parent.left.type === 'VariableDeclaration' &&
							isInvalidPattern(parent.left.declarations[0].id, rest, frame)
						);
					case 'SvelteEachBlock':
						return (
							(parent.expression as AnyNode) === node &&
							typeof key === 'string' &&
							parent.context != null &&
							isInvalidPattern(parent.context as TSESTree.Node, rest, frame)
						);
					default:
						return isInvalidTemplateValue(parent, node, path);
				}
			}

			/** Checks the value that is used in an attribute or a directive. */
			function isInvalidTemplateValue(
				parent: AnyNode,
				node: TSESTree.Expression,
				path: Path
			): boolean {
				switch (parent.type) {
					case 'SvelteShorthandAttribute':
						return isEventHandler([parent.key.name, ...path]);
					case 'SvelteSpreadAttribute':
						return isEventHandler(path);
					case 'SvelteMustacheTag':
						return (
							parent.parent.type === 'SvelteAttribute' &&
							isEventHandler([parent.parent.key.name, ...path])
						);
					case 'SvelteDirective':
						return parent.kind === 'EventHandler' && isPath(path, CALL);
					case 'SvelteDirectiveKey':
						// e.g. `use:action`
						if (parent.parent.type !== 'SvelteDirective' || parent.parent.kind !== 'Action') {
							return false;
						}
						return (
							isPath(path, CALL, 'destroy', CALL) ||
							(isWrite && (isPath(path, CALL) || isPath(path, CALL, 'update', CALL)))
						);
					case 'SvelteAttachTag':
						return isPath(path, CALL, CALL) || (isWrite && isPath(path, CALL));
					case 'SvelteFunctionBindingsExpression': {
						if (!isPath(path, CALL) || parent.parent.type !== 'SvelteDirective') return false;
						const isSetter = (parent.expressions as AnyNode[]).indexOf(node) === 1;
						return isWrite || isSetter || isGetterCalledLater(parent.parent);
					}
					default:
						return false;
				}
			}

			/** Checks the value that is used if the target of the pattern is `undefined`. */
			function isInvalidDefault(
				node: TSESTree.AssignmentPattern,
				path: Path,
				frame: Frame | null
			): boolean {
				let root: TSESTree.Node = node;
				while (
					root.parent &&
					['Property', 'ObjectPattern', 'ArrayPattern', 'AssignmentPattern'].includes(
						root.parent.type
					)
				) {
					root = root.parent;
				}
				const owner = root.parent as AnyNode;
				if (!isFunction(owner) && owner.type !== 'SvelteSnippetBlock') {
					return isInvalidPattern(node.left, path, frame);
				}
				// Only the calls without the argument use the default value.
				const index = (owner.params as TSESTree.Node[]).indexOf(root);
				const current = findFrame(frame, owner);
				const calls = current ? [current.call] : getDirectCalls(owner);
				return calls.some(
					(call) =>
						call.arguments.length <= index &&
						call.arguments.every((argument) => argument.type !== 'SpreadElement') &&
						isInvalidPattern(node.left, path, current ? frame : pushFrame(frame, owner, call))
				);
			}

			/** Checks the value that is passed to the given call. */
			function isInvalidArgument(
				call: Call,
				node: TSESTree.Expression,
				path: Path,
				frame: Frame | null
			): boolean {
				const index = call.arguments.indexOf(node);
				if (index < 0) return false;
				if (call.arguments.slice(0, index).some((e) => e.type === 'SpreadElement')) return false;
				const [key, ...rest] = path;
				const isCallback = isPath(path, CALL);

				if (call.type === 'CallExpression') {
					const svelteName = svelteCalls.get(call);
					if (svelteName === 'on') return index === 2 && isCallback;
					if (svelteName != null) {
						if (index !== 0 || key !== CALL) return false;
						if (SYNC_FUNCTIONS.includes(svelteName)) return isInvalidResult(call, rest, frame);
						// `onMount` can return a cleanup function.
						return isCallback || (svelteName === 'onMount' && isPath(path, CALL, CALL));
					}
					const rune = getRuneName(call);
					if (rune != null) return isInvalidRuneArgument(call, rune, path, frame);
				}

				const globalName = resolveGlobalName(call.callee);
				if (globalName != null && TASK_FUNCTIONS.has(globalName)) return index === 0 && isCallback;
				if (globalName === 'addEventListener') return index === 1 && isCallback;
				if (globalName === 'Promise' && call.type === 'NewExpression') {
					return index === 0 && isCallback && isInvalidCall(call, frame);
				}

				const callable = resolveCallable(call);
				if (callable) {
					if (findFrame(frame, callable)) return false;
					const inner = pushFrame(frame, callable, call);
					return (callable.params as TSESTree.Node[]).some((param, i) => {
						if (param.type === 'RestElement') {
							return (
								index >= i && isInvalidPattern(param.argument, [String(index - i), ...path], inner)
							);
						}
						return index === i && isInvalidPattern(param, path, inner);
					});
				}

				if (!isCallback) return false;
				const callee = getInnermostExpression(call.callee);
				const method = callee.type === 'MemberExpression' ? getPropertyName(callee) : null;
				if (method != null) {
					if (PROMISE_METHODS.has(method)) return true;
					if (method === 'addEventListener') return index === 1;
				}
				// Assume that unknown functions call an inline callback immediately.
				return (
					(isFunction(getInnermostExpression(node)) ||
						(method != null && index === 0 && ITERATION_METHODS.has(method))) &&
					isInvalidCall(call, frame)
				);
			}

			/** Checks the value that is passed to the given rune. */
			function isInvalidRuneArgument(
				call: TSESTree.CallExpression,
				rune: string,
				path: Path,
				frame: Frame | null
			): boolean {
				const [key, ...rest] = path;
				if (VALUE_RUNES.has(rune)) return isInvalidValue(call, path, frame);
				if (key !== CALL) return false;
				switch (rune) {
					case '$effect':
					case '$effect.pre':
						// The returned function is the cleanup function.
						return isPath(path, CALL, CALL) || (isWrite && !rest.length);
					case '$effect.root':
						return (isWrite && !rest.length) || isInvalidResult(call, rest, frame);
					case '$derived.by':
						return rest.length ? isInvalidValue(call, rest, frame) : isWrite;
					default:
						return false;
				}
			}
		}

		/**
		 * Finds the variable that the identifier refers to.
		 * `FindVariableContext` finds each identifier only once, but it can be needed again here for
		 * another path. `visit()` and the depth of the resolve functions prevent infinite recursion.
		 */
		function getVariable(node: TSESTree.Identifier): Variable | null {
			return findVariable(context, node);
		}

		/** Gets the variable that the declaration creates. */
		function getDeclaredVariable(
			node: TSESTree.FunctionDeclaration | TSESTree.ClassDeclaration
		): Variable | null {
			const variables = context.sourceCode.scopeManager.getDeclaredVariables(node as never);
			// A class also declares its name in its own scope.
			return (variables.find((v) => (v.scope.block as AnyNode) !== node) as Variable) ?? null;
		}

		/** Gets the calls that call the given function by its name, or immediately. */
		function getDirectCalls(node: Callable): Call[] {
			let variable: Variable | null = null;
			if (node.type === 'FunctionDeclaration') {
				variable = getDeclaredVariable(node);
			} else if (node.type === 'SvelteSnippetBlock') {
				variable = getVariable(node.id);
			} else {
				const outer = getOutermostExpression(node);
				const parent = outer.parent;
				if (parent?.type === 'CallExpression' && parent.callee === outer) return [parent];
				if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier') {
					variable = getVariable(parent.id);
				}
			}
			if (!variable || isReassigned(variable)) return [];
			return variable.references.flatMap((reference) => {
				const callee = getOutermostExpression(reference.identifier as TSESTree.Identifier);
				const parent = callee.parent;
				return parent?.type === 'CallExpression' && parent.callee === callee ? [parent] : [];
			});
		}

		/** Finds the local function that the given call executes. */
		function resolveCallable(call: Call): Callable | null {
			const callee = resolve(call.callee);
			if (!callee) return null;
			if (call.type === 'NewExpression') {
				if (callee.type !== 'ClassDeclaration' && callee.type !== 'ClassExpression') return null;
				const constructor = callee.body.body.find(
					(member) => member.type === 'MethodDefinition' && member.kind === 'constructor'
				);
				return constructor?.type === 'MethodDefinition' &&
					constructor.value.type === 'FunctionExpression'
					? constructor.value
					: null;
			}
			return isFunction(callee) || callee.type === 'SvelteSnippetBlock' ? callee : null;
		}

		/** Resolves the expression to the function, the class or the object that it always refers to. */
		function resolve(expression: TSESTree.Expression, depth = 0): AnyNode | null {
			if (depth > 10) return null;
			const node = getInnermostExpression(expression);
			if (node.type === 'Identifier') {
				const variable = getVariable(node);
				const def = variable?.defs[0];
				if (!variable || !def || isReassigned(variable)) return null;
				if (def.type === 'FunctionName' || def.type === 'ClassName') return def.node as AnyNode;
				if (def.type !== 'Variable' || def.node.id.type !== 'Identifier' || !def.node.init) {
					return null;
				}
				return resolve(def.node.init, depth + 1);
			}
			if (node.type === 'MemberExpression') {
				const object = resolve(node.object, depth + 1);
				const name = getPropertyName(node);
				if (object?.type !== 'ObjectExpression' || name == null) return null;
				const property = object.properties
					.filter((e) => e.type === 'Property' && getPropertyName(e) === name)
					.at(-1);
				return property?.type === 'Property' && property.kind === 'init'
					? resolve(property.value as TSESTree.Expression, depth + 1)
					: null;
			}
			if (node.type === 'CallExpression') {
				const [argument] = node.arguments;
				return argument &&
					argument.type !== 'SpreadElement' &&
					VALUE_RUNES.has(getRuneName(node) ?? '')
					? resolve(argument, depth + 1)
					: null;
			}
			return isFunction(node) || node.type === 'ClassExpression' || node.type === 'ObjectExpression'
				? node
				: null;
		}

		/**
		 * Gets the name of the global variable that the expression always refers to.
		 * e.g. `setTimeout` for `window.setTimeout`, and for `later` of `const later = setTimeout`
		 */
		function resolveGlobalName(expression: TSESTree.Expression, depth = 0): string | null {
			if (depth > 10) return null;
			const node = getInnermostExpression(expression);
			if (node.type === 'MemberExpression') {
				return isGlobalObject(node.object, depth) ? getPropertyName(node) : null;
			}
			if (node.type === 'CallExpression') {
				// e.g. `setTimeout.bind(window)`
				const callee = getInnermostExpression(node.callee);
				return callee.type === 'MemberExpression' && getPropertyName(callee) === 'bind'
					? resolveGlobalName(callee.object, depth + 1)
					: null;
			}
			if (node.type !== 'Identifier') return null;
			const variable = getVariable(node);
			const def = variable?.defs[0];
			if (!variable || !def) return node.name;
			if (def.type !== 'Variable' || !def.node.init || isReassigned(variable)) return null;
			const { id, init } = def.node;
			if (id.type === 'Identifier') return resolveGlobalName(init, depth + 1);
			if (id.type !== 'ObjectPattern' || !isGlobalObject(init, depth)) return null;
			const property = id.properties.find((e) => e.type === 'Property' && e.value === def.name);
			return property?.type === 'Property' ? getPropertyName(property) : null;
		}

		/** Checks whether the expression refers to the global object, e.g. `window`. */
		function isGlobalObject(expression: TSESTree.Expression, depth: number): boolean {
			return GLOBAL_OBJECTS.has(resolveGlobalName(expression, depth + 1) ?? '');
		}

		/** Gets the name of the called rune, e.g. `$derived.by`. */
		function getRuneName(call: TSESTree.CallExpression): string | null {
			const { callee } = call;
			const object = callee.type === 'MemberExpression' ? callee.object : callee;
			if (
				object.type !== 'Identifier' ||
				!object.name.startsWith('$') ||
				getVariable(object)?.defs.length
			) {
				return null;
			}
			return callee.type === 'MemberExpression'
				? `${object.name}.${getPropertyName(callee)}`
				: object.name;
		}
	}
});

/** Extracts the calls of the functions imported from the given module, with their names. */
function extractCalls(context: RuleContext, source: string, names: string[]): Map<Call, string> {
	const referenceTracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
	const calls = new Map<Call, string>();
	for (const { node, path } of referenceTracker.iterateEsmReferences({
		[source]: {
			[ReferenceTracker.ESM]: true,
			...Object.fromEntries(names.map((name) => [name, { [ReferenceTracker.CALL]: true }]))
		}
	})) {
		calls.set(node as TSESTree.CallExpression, path[path.length - 1]);
	}
	return calls;
}

/**
 * Checks whether the variable gets a value elsewhere than in its declaration.
 * It is unknown which value such a variable has.
 * @param assigned the assigned identifier to ignore, if it is the only one that sets the variable
 */
function isReassigned(variable: Variable, assigned?: TSESTree.Node): boolean {
	const writes = variable.references.filter(
		(reference) =>
			reference.isWrite() &&
			!variable.identifiers.includes(reference.identifier as never) &&
			// The parser adds a virtual write to props, because the parent can set them.
			(reference.identifier.parent as AnyNode).type !== 'SvelteScriptElement'
	);
	if (writes.length === 1 && writes[0].identifier === assigned) {
		const def = variable.defs[0];
		return def?.type === 'Variable' && def.node.init != null;
	}
	return writes.length > 0;
}

/** Checks whether the property of the object in the variable is set by another assignment. */
function isPropertyOverwritten(
	identifier: TSESTree.Identifier,
	key: Path[number],
	origin: TSESTree.Node | undefined
): boolean {
	const { parent } = identifier;
	return (
		parent.type === 'MemberExpression' &&
		parent.object === identifier &&
		parent.parent.type === 'AssignmentExpression' &&
		parent.parent.left === parent &&
		parent.parent !== origin &&
		getPropertyName(parent) === key
	);
}

/** Checks whether the object sets the property again after the given one. */
function hasPropertyAfter(
	object: TSESTree.ObjectExpression,
	property: TSESTree.ObjectLiteralElement,
	name: string
): boolean {
	return object.properties
		.slice(object.properties.indexOf(property) + 1)
		.some((e) => e.type === 'Property' && getPropertyName(e) === name);
}

/** Finds the call that passed the checked function to the given function. */
function findFrame(frame: Frame | null, callable: Callable): Frame | null {
	for (let current = frame; current; current = current.parent) {
		if (current.callable === callable) return current;
	}
	return null;
}

function pushFrame(parent: Frame | null, callable: Callable, call: Call): Frame {
	return { callable, call, parent, id: `${parent?.id ?? ''}/${call.range[0]}-${call.range[1]}` };
}

function isPath(path: Path, ...expected: Path): boolean {
	return path.length === expected.length && path.every((key, index) => key === expected[index]);
}

/** Checks whether the path of attributes calls an event handler, e.g. `onclick`. */
function isEventHandler(path: Path): boolean {
	const [name] = path;
	return typeof name === 'string' && /^on[a-z]/iu.test(name) && isPath(path.slice(1), CALL);
}

/**
 * Checks whether Svelte also calls the getter of the function binding when no component is active.
 * It reads `value` after input events, and `this` when the element is removed.
 */
function isGetterCalledLater(node: AST.SvelteDirective): boolean {
	const name = node.key.name.type === 'SvelteName' ? node.key.name.name : null;
	const element = node.parent.parent;
	const isComponent = element.type === 'SvelteElement' && element.kind === 'component';
	return name === 'this' || (name === 'value' && !isComponent);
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

/** Checks whether the parent evaluates to the value of the given child. */
function isPassThrough(parent: AnyNode, child: TSESTree.Expression): parent is TSESTree.Expression {
	switch (parent.type) {
		case 'TSAsExpression':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion':
		case 'TSInstantiationExpression':
		case 'ChainExpression':
			return true;
		case 'ConditionalExpression':
			return parent.test !== child;
		case 'LogicalExpression':
			return parent.right === child || parent.operator !== '&&';
		case 'SequenceExpression':
			return parent.expressions[parent.expressions.length - 1] === child;
		default:
			return false;
	}
}

/** Gets the outermost expression that evaluates to the given expression. */
function getOutermostExpression(node: TSESTree.Expression): TSESTree.Expression {
	let current = node;
	while (current.parent && isPassThrough(current.parent, current)) {
		current = current.parent;
	}
	return current;
}

/** Removes the type assertions around the given expression. */
function getInnermostExpression(node: TSESTree.Expression): TSESTree.Expression {
	let current = node;
	while (
		current.type === 'TSAsExpression' ||
		current.type === 'TSNonNullExpression' ||
		current.type === 'TSSatisfiesExpression' ||
		current.type === 'TSTypeAssertion' ||
		current.type === 'ChainExpression'
	) {
		current = current.expression;
	}
	return current;
}
