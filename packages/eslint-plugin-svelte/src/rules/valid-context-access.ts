import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, isModuleScript } from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';
import { createAwaitTracker } from './reference-helpers/await-tracker.js';
import type { Key, Step } from './reference-helpers/callback-calls.js';
import {
	CALL,
	KNOWN_FUNCTIONS,
	METHODS,
	NEW,
	SOME,
	isElementKey,
	isPath,
	limitElement,
	matchesKey,
	moveElement
} from './reference-helpers/callback-calls.js';

type AnyNode = TSESTree.Node | AST.SvelteNode;
type Variable = NonNullable<ReturnType<typeof findVariable>>;
type Call = TSESTree.CallExpression | TSESTree.NewExpression;
type FunctionNode =
	| TSESTree.FunctionDeclaration
	| TSESTree.FunctionExpression
	| TSESTree.ArrowFunctionExpression;
type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type Callable = FunctionNode | AST.SvelteSnippetBlock;

/**
 * What has to be done with a value to run the checked code.
 * e.g. `[CALL]` for `() => getContext()`, and `['a', CALL]` for `{ a: () => getContext() }`.
 */
type Path = readonly (Key | DefaultUse)[];

/** Calls the function in a way that uses the default value of a parameter. */
type DefaultUse = {
	callable: Callable;
	/** The pattern with the default value. */
	pattern: TSESTree.AssignmentPattern;
	/** How to run the checked code with the default value. Null if evaluating it runs the code. */
	path: Path | null;
	toString: () => string;
};

/** A local function that received the checked function as an argument, and the call that passed it. */
type Frame = { callable: Callable; call: Call; parent: Frame | null; id: string };

/**
 * The node that creates a value, and the remaining path from it to the resolved value.
 * The node is an identifier if the value of the variable is unknown.
 * `bound` has the arguments that are already bound to the function, e.g. with `fn.bind(null, 1)`.
 */
type Resolved = { node: AnyNode; path: Key[]; bound: Call['arguments'] };
/** The function that a call executes, now or when the bound function is called, and its arguments. */
type Invocation = { callee: TSESTree.Expression; args: Call['arguments']; isBind: boolean };
/** The resolved value is `undefined`. */
const MISSING = 'missing';

const CONTEXT_FUNCTIONS = ['setContext', 'getContext', 'hasContext', 'getAllContexts'];
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
/** Limits the work for code with many combinations of helper functions. */
const MAX_STEPS = 1000;
/** Limits the depth of objects, e.g. for `object.self = object`. */
const MAX_PATH_LENGTH = 8;
/** The methods that change the length of an array. */
const LENGTH_MUTATORS = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'length']);
/** Limits the depth of the search for the value of an expression. */
const MAX_RESOLVE_DEPTH = 10;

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
				for (const [node, name] of extractCalls(context, 'svelte', CONTEXT_FUNCTIONS)) {
					const checker = createChecker(name === 'setContext');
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
		function createChecker(isWrite: boolean) {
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

				/** The `$derived` call that contains the call. Svelte restores the component in it. */
				let derived: TSESTree.CallExpression | null = null;
				let child: AnyNode = call;
				let node = call.parent as AnyNode | null;
				for (; node; child = node, node = node.parent as AnyNode | null) {
					if (isFunction(node)) {
						if (node.async && awaitTracker.isAfterAwait(call, derived)) return true;
						return isInvalidFunction(node, CALL, [], frame);
					}
					switch (node.type) {
						case 'AssignmentPattern': {
							const callable = child === node.right ? getCallableOfDefault(node) : null;
							if (callable) return isInvalidDefault(callable, node, null, frame);
							break;
						}
						case 'PropertyDefinition':
							// It runs when the class is instantiated.
							if (!node.static && child === node.value) {
								return isInvalidClass(node.parent.parent, [NEW], frame);
							}
							break;
						case 'SvelteReactiveStatement':
							if (isWrite) return true;
							break;
						case 'CallExpression':
							if (getFunctionName(node.callee) !== '$derived') break;
							if (isWrite) return true;
							derived = node;
							break;
						case 'VariableDeclarator':
							// The default values in the pattern are also derived.
							if (isWrite && child === node.id && isDerived(node.init)) return true;
							break;
						case 'SvelteDirective':
							// The setter of a binding evaluates the expression again, e.g. `bind:value={a[key()]}`.
							if (node.kind === 'Binding' && child.type !== 'SvelteFunctionBindingsExpression') {
								return true;
							}
							break;
						case 'SvelteScriptElement':
							if (isModuleScript(node)) return true;
							// Svelte restores the component for the next statement.
							return (
								awaitTracker.isAfterAwait(call, derived) ||
								(isWrite && awaitTracker.isAfterAsyncStatement(call))
							);
						default:
							break;
					}
				}
				// In the template
				return isWrite;
			}

			/** Checks the given call of the function, and the use of its result if the path is not empty. */
			function isInvalidUse(
				key: Path[number],
				path: Path,
				call: Call,
				frame: Frame | null
			): boolean {
				if (typeof key === 'object') {
					const { callable, pattern } = key;
					if (isDefaultUsed(pattern, callable, call) !== true) return false;
					return key.path
						? isInvalidPattern(pattern.left, key.path, pushFrame(frame, callable, call))
						: isInvalidResult(call, [], frame);
				}
				if (key !== (call.type === 'NewExpression' ? NEW : CALL)) return false;
				return isInvalidResult(call, path, frame);
			}

			/**
			 * Checks the use of the result of the given call. If the path is empty, the call runs the
			 * checked code. If it binds the function, this happens when the bound function is called.
			 */
			function isInvalidResult(call: Call, path: Path, frame: Frame | null): boolean {
				if (getInvocation(call).isBind) return isInvalidValue(call, [CALL, ...path], frame);
				return path.length ? isInvalidValue(call, path, frame) : isInvalidCall(call, frame);
			}

			/**
			 * Checks the calls of the function.
			 * @param key how the function has to be called
			 * @param path how the return value has to be used. Empty if the call runs the checked code.
			 */
			function isInvalidFunction(
				node: Callable,
				key: typeof CALL | DefaultUse,
				path: Path,
				frame: Frame | null
			): boolean {
				if (isFunction(node)) {
					// The body of a generator runs when it is iterated, and async functions return a promise.
					if (node.generator || (node.async && path.length)) return false;
				}
				const current = findFrame(frame, node);
				if (current) {
					// Only the call that passed the checked function is relevant, not other callers.
					return key === CALL
						? isInvalidResult(current.call, path, current.parent)
						: isInvalidUse(key, path, current.call, current.parent);
				}
				if (node.type === 'SvelteSnippetBlock') {
					return isInvalidVariable(getVariable(node.id), [key, ...path], frame);
				}
				if (node.type === 'FunctionDeclaration') {
					return isInvalidVariable(getDeclaredVariable(node), [key, ...path], frame);
				}
				return isInvalidValue(node, [key, ...path], frame);
			}

			/** Checks the calls of the function that use the default value in the pattern. */
			function isInvalidDefault(
				callable: Callable,
				pattern: TSESTree.AssignmentPattern,
				path: Path | null,
				frame: Frame | null
			): boolean {
				const id = `${pattern.range[0]}(${path?.map(String).join('.')})`;
				const use = { callable, pattern, path, toString: () => id };
				return isInvalidFunction(callable, use, [], frame);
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
					case 'TSParameterProperty':
						return isInvalidPattern(node.parameter, path, frame);
					case 'ObjectPattern':
						for (const property of node.properties) {
							if (property.type === 'RestElement') {
								return isInvalidPattern(property.argument, path, frame);
							}
							if (matchesKey(key, getPropertyName(property))) {
								return isInvalidPattern(property.value, rest, frame);
							}
						}
						return false;
					case 'ArrayPattern':
						return node.elements.some((element, index) => {
							if (!element || !isElementKey(key)) return false;
							if (element.type !== 'RestElement') {
								return matchesKey(key, String(index)) && isInvalidPattern(element, rest, frame);
							}
							const elementKey = moveElement(key, -index);
							return (
								elementKey != null &&
								isInvalidPattern(element.argument, [elementKey, ...rest], frame)
							);
						});
					case 'MemberExpression': {
						const name = getPropertyName(node);
						if (name == null) return false;
						const object = getInnermostExpression(node.object);
						if (object.type === 'Identifier' && resolveNode(object)?.type === 'ObjectExpression') {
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
					case 'NewExpression':
						return parent.callee === node
							? isInvalidUse(key, rest, parent, frame)
							: isInvalidArgument(parent, node, path, frame);
					case 'MemberExpression': {
						if (parent.object !== node) return false;
						const name = getPropertyName(parent);
						if (matchesKey(key, name)) return isInvalidValue(parent, rest, frame);
						// e.g. `fn.call()`
						const callee = getOutermostExpression(parent);
						const call = callee.parent;
						if (key !== CALL || call?.type !== 'CallExpression' || call.callee !== callee) {
							return false;
						}
						if (name === 'call' || name === 'apply') return isInvalidUse(key, rest, call, frame);
						return name === 'bind' && isInvalidValue(call, path, frame);
					}
					case 'Property': {
						const object = parent.parent;
						if (object.type !== 'ObjectExpression' || parent.value !== node) return false;
						const name = getPropertyName(parent);
						return (
							parent.kind === 'init' &&
							name != null &&
							!isSetAfter(object.properties, parent, name) &&
							isInvalidValue(object, [name, ...path], frame)
						);
					}
					case 'SpreadElement': {
						const target = parent.parent;
						if (target.type === 'ObjectExpression') {
							return (
								typeof key === 'string' &&
								!isSetAfter(target.properties, parent, key) &&
								isInvalidValue(target, path, frame)
							);
						}
						return (
							target.type === 'ArrayExpression' &&
							isElementKey(key) &&
							isInvalidValue(target, [getSpreadElementKey(target, parent, key), ...rest], frame)
						);
					}
					case 'ArrayExpression':
						return isInvalidValue(parent, [getElementKey(parent, node), ...path], frame);
					case 'MethodDefinition':
					case 'PropertyDefinition': {
						const owner = parent.parent.parent;
						if (parent.value !== node) return false;
						if (parent.type === 'MethodDefinition' && parent.kind !== 'method') {
							return (
								parent.kind === 'constructor' &&
								key != null &&
								isInvalidClass(owner, key === CALL ? [NEW, ...rest] : path, frame)
							);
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
					case 'AssignmentPattern': {
						if (parent.right !== node) return false;
						const callable = getCallableOfDefault(parent);
						if (callable) return isInvalidDefault(callable, parent, path, frame);
						return (
							isDefaultUsed(parent, null, null) !== false &&
							isInvalidPattern(parent.left, path, frame)
						);
					}
					case 'ArrowFunctionExpression':
						return parent.body === node && isInvalidFunction(parent, CALL, path, frame);
					case 'ReturnStatement': {
						const owner = getFunction(parent);
						return owner != null && isInvalidFunction(owner, CALL, path, frame);
					}
					case 'ForOfStatement':
						return (
							parent.right === node &&
							isElementKey(key) &&
							parent.left.type === 'VariableDeclaration' &&
							isInvalidPattern(parent.left.declarations[0].id, rest, frame)
						);
					case 'SvelteEachBlock':
						return (
							(parent.expression as AnyNode) === node &&
							isElementKey(key) &&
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
						return isInvalidAttribute(parent, [parent.key.name, ...path]);
					case 'SvelteSpreadAttribute':
						return isInvalidAttribute(parent, path);
					case 'SvelteMustacheTag':
						return (
							parent.parent.type === 'SvelteAttribute' &&
							isInvalidAttribute(parent.parent, [parent.parent.key.name, ...path])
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

			/** Checks whether the attributes that the path starts with set the checked event handler. */
			function isInvalidAttribute(
				node: AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteSpreadAttribute,
				path: Path
			): boolean {
				return isEventHandler(path) && !isSetAfter(node.parent.attributes, node, path[0] as string);
			}

			/** Checks the value that is passed to the given call. */
			function isInvalidArgument(
				call: Call,
				node: TSESTree.Expression,
				path: Path,
				frame: Frame | null
			): boolean {
				const { callee, args } = getInvocation(call);
				const index = args.indexOf(node);
				if (args.slice(0, index).some((e) => e.type === 'SpreadElement')) return false;
				const known = KNOWN_FUNCTIONS.get(getFunctionName(callee) ?? '');
				// The index is negative for `this`, e.g. in `fn.call(this)`.
				if (known) return index >= 0 && isInvalidStep(known(path as Key[], index), call, frame);

				const callable = resolveCallable(callee, call.type === 'NewExpression');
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

				const method = index >= 0 ? METHODS.get(getMethodName(callee) ?? '') : null;
				const step = method?.(path as Key[], index);
				if (step) return isInvalidStep(step, call, frame);
				// Assume that unknown functions call an inline callback immediately.
				return (
					isPath(path, CALL) &&
					isFunction(getInnermostExpression(node)) &&
					isInvalidCall(call, frame)
				);
			}

			/** Checks what a known function does with the checked value. */
			function isInvalidStep(step: Step | null, call: Call, frame: Frame | null): boolean {
				switch (step) {
					case null:
						return false;
					case 'later':
						return true;
					case 'active':
						return isWrite || isInvalidResult(call, [], frame);
					case 'now':
						return isInvalidResult(call, [], frame);
					default:
						return isInvalidResult(call, step, frame);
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

		/** Finds the function that the call executes, also if it uses `fn.call()` or `fn.bind()`. */
		function getInvocation(call: Call, depth = 0): Invocation {
			const method = getFunctionMethod(call, depth);
			const callee = method?.object ?? call.callee;
			// Keep a spread element, because it can have more arguments than `this`.
			const hasThis = method != null && call.arguments[0]?.type !== 'SpreadElement';
			const args = hasThis ? call.arguments.slice(1) : call.arguments;
			const resolved = resolve(callee, [], depth);
			const bound = resolved && resolved !== MISSING ? resolved.bound : [];
			return {
				callee,
				args: [...bound, ...args],
				isBind: method != null && getPropertyName(method) === 'bind'
			};
		}

		/** Gets the callee if it is `call` or `bind` of a function, and not a local function. */
		function getFunctionMethod(call: Call, depth: number): TSESTree.MemberExpression | null {
			const callee = getInnermostExpression(call.callee);
			return call.type === 'CallExpression' &&
				callee.type === 'MemberExpression' &&
				['call', 'bind'].includes(getPropertyName(callee) ?? '') &&
				!resolveCallable(callee, false, depth)
				? callee
				: null;
		}

		/** Finds the local function that is executed if the value is called. */
		function resolveCallable(
			expression: TSESTree.Expression,
			isNew: boolean,
			depth = 0
		): Callable | null {
			const callee = resolveNode(expression, depth);
			if (!callee) return null;
			if (isNew) {
				const constructor = isClass(callee)
					? callee.body.body.find((e) => e.type === 'MethodDefinition' && e.kind === 'constructor')
					: null;
				const value = constructor?.type === 'MethodDefinition' ? constructor.value : null;
				return value?.type === 'FunctionExpression' ? value : null;
			}
			return isFunction(callee) || callee.type === 'SvelteSnippetBlock' ? callee : null;
		}

		/**
		 * Gets the name of the global function, the rune or the imported function that the expression
		 * always refers to. e.g. `setTimeout` for `window.setTimeout`, and for `later` of
		 * `const later = setTimeout`, and `svelte:onMount` for `import { onMount } from 'svelte'`
		 */
		function getFunctionName(expression: TSESTree.Expression, depth = 0): string | null {
			const resolved = resolve(expression, [], depth);
			if (!resolved || resolved === MISSING || resolved.node.type !== 'Identifier') return null;
			const names = resolved.path.map(String);
			const def = getVariable(resolved.node)?.defs[0];
			if (def) {
				if (def.type !== 'ImportBinding' || def.parent.type !== 'ImportDeclaration') return null;
				if (def.node.type === 'ImportSpecifier') {
					const { imported } = def.node;
					names.unshift(imported.type === 'Identifier' ? imported.name : String(imported.value));
				}
				return `${def.parent.source.value}:${names.join('.')}`;
			}
			names.unshift(resolved.node.name);
			while (names.length > 1 && GLOBAL_OBJECTS.has(names[0])) names.shift();
			return names.join('.');
		}

		/** Gets the name of the method that the expression refers to, e.g. `then` for `promise.then`. */
		function getMethodName(expression: TSESTree.Expression): string | null {
			const node = getInnermostExpression(expression);
			if (node.type === 'MemberExpression') return getPropertyName(node);
			const resolved = resolve(node);
			const name =
				resolved && resolved !== MISSING ? resolved.path[resolved.path.length - 1] : null;
			return typeof name === 'string' ? name : null;
		}

		function isDerived(node: TSESTree.Expression | null): boolean {
			return node?.type === 'CallExpression' && getFunctionName(node.callee) === '$derived';
		}

		/** Checks whether the expression is a rune that returns its argument. */
		function isTransparentRune(expression: TSESTree.Expression, depth: number): boolean {
			const callee = getInnermostExpression(expression);
			return (
				callee.type !== 'CallExpression' &&
				['$state', '$state.raw', '$derived'].includes(getFunctionName(callee, depth) ?? '')
			);
		}

		/** Resolves the expression to the node that creates its value. */
		function resolveNode(expression: TSESTree.Expression, depth = 0): AnyNode | null {
			const resolved = resolve(expression, [], depth);
			return resolved && resolved !== MISSING && !resolved.path.length ? resolved.node : null;
		}

		/**
		 * Resolves the value at the path of the expression, in the opposite direction of the checker.
		 * Returns null if it is unknown.
		 */
		function resolve(
			expression: TSESTree.Expression,
			path: Key[] = [],
			depth = 0
		): Resolved | typeof MISSING | null {
			if (depth > MAX_RESOLVE_DEPTH) return null;
			const node = getInnermostExpression(expression);
			const [key, ...rest] = path;
			switch (node.type) {
				case 'Identifier': {
					const variable = getVariable(node);
					const def = variable?.defs[0];
					const unknown = { node, path, bound: [] };
					if (!variable || !def) return node.name === 'undefined' ? MISSING : unknown;
					if (variable.name !== node.name || isPropertyAssigned(variable, key)) return null;
					if (isReassigned(variable)) return unknown;
					if (def.type === 'FunctionName') return resolveResult(def.node, path, depth);
					if (def.type === 'ClassName') return resolveMember(def.node, path, depth);
					if (def.type !== 'Variable' || !def.node.init) return unknown;
					const keys = getPatternPath(def.node.id, def.name);
					return keys ? resolve(def.node.init, [...keys, ...path], depth + 1) : unknown;
				}
				case 'MemberExpression': {
					const name = getPropertyName(node);
					return name == null ? null : resolve(node.object, [name, ...path], depth + 1);
				}
				case 'NewExpression':
					return resolve(node.callee, [NEW, ...path], depth + 1);
				case 'CallExpression': {
					const method = getFunctionMethod(node, depth + 1);
					if (method && getPropertyName(method) === 'bind') {
						const resolved = resolve(method.object, path, depth + 1);
						return resolved && resolved !== MISSING && !path.length
							? { ...resolved, bound: getInvocation(node, depth + 1).args }
							: resolved;
					}
					const [argument] = node.arguments;
					return argument &&
						argument.type !== 'SpreadElement' &&
						!method &&
						isTransparentRune(node.callee, depth + 1)
						? resolve(argument, path, depth + 1)
						: resolve(method?.object ?? node.callee, [CALL, ...path], depth + 1);
				}
				case 'ObjectExpression':
					if (typeof key !== 'string') return key ? null : { node, path, bound: [] };
					for (const property of [...node.properties].reverse()) {
						if (property.type === 'SpreadElement') {
							const value = resolve(property.argument, path, depth + 1);
							if (value !== MISSING) return value;
							continue;
						}
						const name = getPropertyName(property);
						if (name == null) return null;
						if (name !== key) continue;
						return property.kind === 'init'
							? resolve(property.value as TSESTree.Expression, rest, depth + 1)
							: null;
					}
					return MISSING;
				case 'ArrayExpression': {
					if (typeof key !== 'string') return key ? null : { node, path, bound: [] };
					if (!isElementKey(key)) return null;
					const elements = node.elements.slice(0, Number(key) + 1);
					if (elements.some((element) => element?.type === 'SpreadElement')) return null;
					const element = elements[Number(key)] as TSESTree.Expression | null | undefined;
					return element ? resolve(element, rest, depth + 1) : MISSING;
				}
				case 'ClassExpression':
					return resolveMember(node, path, depth);
				case 'FunctionExpression':
				case 'ArrowFunctionExpression':
					return resolveResult(node, path, depth);
				case 'Literal':
				case 'TemplateLiteral':
					return { node, path, bound: [] };
				default:
					return null;
			}
		}

		/** Resolves the value at the path of the function, or of its result if the path calls it. */
		function resolveResult(node: AnyNode, path: Key[], depth: number): ReturnType<typeof resolve> {
			const result = path[0] === CALL && isFunction(node) ? getReturnedExpression(node) : null;
			return result ? resolve(result, path.slice(1), depth + 1) : { node, path, bound: [] };
		}

		/** Checks whether the value at the path is `undefined`. Returns null if it is unknown. */
		function isMissing(expression: TSESTree.Expression, path: Key[]): boolean | null {
			const resolved = resolve(expression, path);
			if (!resolved || resolved === MISSING) return resolved && true;
			return resolved.path.length || resolved.node.type === 'Identifier' ? null : false;
		}

		/** Resolves the value at the path of the class. */
		function resolveMember(node: ClassNode, path: Key[], depth: number): Resolved | null {
			const isStatic = path[0] !== NEW;
			const [key, ...rest] = isStatic ? path : path.slice(1);
			if (key == null) return { node, path, bound: [] };
			const member = node.body.body.find(
				(e) =>
					(e.type === 'MethodDefinition' || e.type === 'PropertyDefinition') &&
					e.static === isStatic &&
					getPropertyName(e) === key
			);
			if (member?.type === 'MethodDefinition' && member.kind !== 'method') return null;
			if (member?.type !== 'MethodDefinition' && member?.type !== 'PropertyDefinition') return null;
			const value =
				member.value && member.value.type !== 'TSEmptyBodyFunctionExpression'
					? resolve(member.value, rest, depth + 1)
					: null;
			return value === MISSING ? null : value;
		}

		/**
		 * Checks whether the default value in the pattern is used. Returns null if it is unknown.
		 * @param callable the function with the pattern in the parameters, and the call of it
		 */
		function isDefaultUsed(
			pattern: TSESTree.AssignmentPattern,
			callable: Callable | null,
			call: Call | null
		): boolean | null {
			const chain = getPatternChain(pattern);
			const [root] = chain;
			let value: TSESTree.Expression | null;
			if (callable && call) {
				const index = (callable.params as TSESTree.Node[]).indexOf(root);
				const { args, isBind } = getInvocation(call);
				if (index < 0 || args.slice(0, index + 1).some((e) => e.type === 'SpreadElement')) {
					return null;
				}
				// The other arguments are passed when the bound function is called.
				if (isBind && index >= args.length) return null;
				value = (args[index] as TSESTree.Expression | undefined) ?? null;
			} else {
				if (root.parent?.type !== 'VariableDeclarator') return null;
				value = root.parent.init;
			}
			let keys: string[] = [];
			for (const [index, node] of chain.entries()) {
				if (node.type === 'AssignmentPattern') {
					const isUsed = value ? isMissing(value, keys) : keys.length ? null : true;
					if (isUsed == null || node === pattern) return isUsed;
					if (isUsed) {
						value = node.right;
						keys = [];
					}
				} else if (node.type === 'ObjectPattern' || node.type === 'ArrayPattern') {
					const key = getPatternKey(node, chain[index + 1]);
					if (key == null) return null;
					keys.push(key);
				}
			}
			return null;
		}

		/** Checks whether an item after the given one sets the property or the attribute again. */
		function isSetAfter(items: readonly AnyNode[], item: AnyNode, name: string): boolean {
			return items.slice(items.indexOf(item) + 1).some((e) => {
				switch (e.type) {
					case 'Property':
						return getPropertyName(e) === name;
					case 'SvelteAttribute':
					case 'SvelteShorthandAttribute':
						return e.key.name === name;
					case 'SpreadElement':
					case 'SvelteSpreadAttribute':
						return hasProperty(e.argument, name);
					default:
						return false;
				}
			});
		}

		/** Checks whether the object always has the property, even if the value is `undefined`. */
		function hasProperty(expression: TSESTree.Expression, name: string, depth = 0): boolean {
			if (depth > MAX_RESOLVE_DEPTH) return false;
			const node = getInnermostExpression(expression);
			const variable = node.type === 'Identifier' ? getVariable(node) : null;
			if (variable && isPropertyAssigned(variable, name)) return true;
			const resolved = resolve(node);
			if (!resolved || resolved === MISSING) return false;
			if (isClass(resolved.node) && isPath(resolved.path, NEW)) {
				return resolved.node.body.body.some(
					(e) => e.type === 'PropertyDefinition' && !e.static && getPropertyName(e) === name
				);
			}
			return (
				resolved.node.type === 'ObjectExpression' &&
				resolved.node.properties.some((property) =>
					property.type === 'SpreadElement'
						? hasProperty(property.argument, name, depth + 1)
						: getPropertyName(property) === name
				)
			);
		}

		/** Gets the key of an element that is in an array which is spread in another array. */
		function getSpreadElementKey(
			array: TSESTree.ArrayExpression,
			element: TSESTree.SpreadElement,
			key: string
		): string {
			const isLast = array.elements[array.elements.length - 1] === element;
			const isEndKnown = isLast || !key.endsWith('Infinity');
			const length = isEndKnown ? Infinity : getLength(element.argument);
			return length == null ? SOME : getElementKey(array, element, limitElement(key, length));
		}

		/**
		 * Gets the key of the element in the array.
		 * @param key the key in the array that is spread by the element
		 */
		function getElementKey(
			array: TSESTree.ArrayExpression,
			element: TSESTree.Expression | TSESTree.SpreadElement,
			key = '0'
		): string {
			const offset = getLengthOfElements(array.elements.slice(0, array.elements.indexOf(element)));
			return (offset != null && moveElement(key, offset)) || SOME;
		}

		function getLengthOfElements(
			elements: TSESTree.ArrayExpression['elements'],
			depth = 0
		): number | null {
			let length = 0;
			for (const element of elements) {
				const added = element?.type === 'SpreadElement' ? getLength(element.argument, depth) : 1;
				if (added == null) return null;
				length += added;
			}
			return length;
		}

		/** Gets the length of the array. Returns null if it is unknown, or if it can change. */
		function getLength(expression: TSESTree.Expression, depth = 0): number | null {
			if (depth > MAX_RESOLVE_DEPTH) return null;
			const node = getInnermostExpression(expression);
			switch (node.type) {
				case 'ArrayExpression':
					return getLengthOfElements(node.elements, depth + 1);
				case 'Identifier': {
					const variable = getVariable(node);
					const def = variable?.defs[0];
					if (def?.type !== 'Variable' || def.node.id !== def.name || !def.node.init) return null;
					return !isReassigned(variable!) && variable!.references.every(keepsLength)
						? getLength(def.node.init, depth + 1)
						: null;
				}
				case 'CallExpression': {
					const callee = getInnermostExpression(node.callee);
					if (getFunctionName(callee) === 'Array.from') {
						const [items] = node.arguments;
						return items && items.type !== 'SpreadElement' ? getLength(items, depth + 1) : null;
					}
					return callee.type === 'MemberExpression' && getPropertyName(callee) === 'map'
						? getLength(callee.object, depth + 1)
						: null;
				}
				default:
					return null;
			}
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

/** Checks whether an assignment sets the property of the object in the variable. */
function isPropertyAssigned(variable: Variable, key: Path[number]): boolean {
	return variable.references.some((reference) =>
		isPropertyOverwritten(reference.identifier as TSESTree.Identifier, key)
	);
}

/** Checks whether the reference cannot change the length of the array in the variable. */
function keepsLength({ identifier }: Variable['references'][number]): boolean {
	const parent = identifier.parent as AnyNode;
	switch (parent.type) {
		case 'SpreadElement':
		case 'SvelteEachBlock':
			return true;
		case 'VariableDeclarator':
			return parent.id === identifier;
		case 'ForOfStatement':
			return parent.right === identifier;
		case 'MemberExpression': {
			const name = getPropertyName(parent);
			const isRead = !['AssignmentExpression', 'UpdateExpression'].includes(parent.parent.type);
			return isRead && name != null && !LENGTH_MUTATORS.has(name);
		}
		default:
			return false;
	}
}

/** Checks whether the property of the object in the variable is set by another assignment. */
function isPropertyOverwritten(
	identifier: TSESTree.Identifier,
	key: Path[number],
	origin?: TSESTree.Node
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

const PATTERN_PARENTS = new Set<string>([
	'Property',
	'ObjectPattern',
	'ArrayPattern',
	'AssignmentPattern',
	'TSParameterProperty'
]);

/** Gets the patterns and properties from the root pattern to the given node. */
function getPatternChain(node: TSESTree.Node): TSESTree.Node[] {
	const chain = [node];
	while (chain[0].parent && PATTERN_PARENTS.has(chain[0].parent.type)) {
		chain.unshift(chain[0].parent);
	}
	return chain;
}

/** Gets the key of the given property or element of the pattern. */
function getPatternKey(
	pattern: TSESTree.ObjectPattern | TSESTree.ArrayPattern,
	child: TSESTree.Node
): string | null {
	if (pattern.type === 'ArrayPattern') return String(pattern.elements.indexOf(child as never));
	return child.type === 'Property' ? getPropertyName(child) : null;
}

/** Gets the path of the value that the identifier receives. Returns null if it can be a default. */
function getPatternPath(root: TSESTree.Node, id: TSESTree.Node): string[] | null {
	const chain = getPatternChain(id);
	if (chain[0] !== root) return null;
	const keys: string[] = [];
	for (const [index, node] of chain.entries()) {
		if (node.type === 'AssignmentPattern') return null;
		if (node.type !== 'ObjectPattern' && node.type !== 'ArrayPattern') continue;
		const key = getPatternKey(node, chain[index + 1]);
		if (key == null) return null;
		keys.push(key);
	}
	return keys;
}

/** Gets the function that has the default value in its parameters. */
function getCallableOfDefault(node: TSESTree.AssignmentPattern): Callable | null {
	const parent = getPatternChain(node)[0].parent as AnyNode;
	return isFunction(parent) || parent.type === 'SvelteSnippetBlock' ? parent : null;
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
	return (
		name === 'this' ||
		(name === 'value' &&
			element.type === 'SvelteElement' &&
			element.kind === 'html' &&
			['input', 'textarea'].includes(element.name.name))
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

/** Gets the expression that the function always returns. Returns null if it is unknown. */
function getReturnedExpression(node: FunctionNode): TSESTree.Expression | null {
	if (node.async || node.generator || !node.body) return null;
	if (node.body.type !== 'BlockStatement') return node.body;
	const last = node.body.body[node.body.body.length - 1];
	// Other statements that can contain a `return` statement make the result ambiguous.
	const isSimple = node.body.body
		.slice(0, -1)
		.every((e) => /Declaration$|^ExpressionStatement$/u.test(e.type));
	return isSimple && last?.type === 'ReturnStatement' ? last.argument : null;
}

function isClass(node: AnyNode): node is ClassNode {
	return node.type === 'ClassDeclaration' || node.type === 'ClassExpression';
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
