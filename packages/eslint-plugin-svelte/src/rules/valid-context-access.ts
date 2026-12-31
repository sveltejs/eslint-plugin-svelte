import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { isModuleScript } from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import type { RuleContext } from '../types.js';
import { createAwaitTracker } from './reference-helpers/await-tracker.js';
import type { Key, Step } from './reference-helpers/callback-calls.js';
import {
	ATTACH,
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
import type {
	AnyNode,
	Call,
	Callable,
	ClassNode,
	Frame,
	FunctionNode,
	Variable
} from './reference-helpers/value-resolver.js';
import {
	createValueResolver,
	findFrame,
	getInnermostExpression,
	getPatternChain,
	getStaticMember,
	isFunction,
	isPropertyAssigned,
	isReassigned,
	pushFrame
} from './reference-helpers/value-resolver.js';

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

const CONTEXT_FUNCTIONS = ['setContext', 'getContext', 'hasContext', 'getAllContexts'];
/** The runes that evaluate the default values of a destructuring pattern in a derived. */
const DERIVED_PATTERN_RUNES = new Set<string | null>(['$derived', '$derived.by', '$props']);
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
		const resolver = createValueResolver(context);
		// Svelte 4 evaluates the parameters of transitions and animations at another time.
		const isSvelte5 = getSvelteContext(context)?.svelteVersion === '5';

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

				/** The `$derived` call or the expression in the template that contains the call. */
				let reactive: TSESTree.Node | null = null;
				let child: AnyNode = call;
				let node = call.parent as AnyNode | null;
				for (; node; child = node, node = node.parent as AnyNode | null) {
					if (isFunction(node)) {
						if (node.async && awaitTracker.isAfterAwait(call, reactive)) return true;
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
							if (resolver.getFunctionName(node.callee, frame) !== '$derived') break;
							if (isWrite) return true;
							reactive = node;
							break;
						case 'VariableDeclarator':
							if (
								isWrite &&
								child === node.id &&
								node.init?.type === 'CallExpression' &&
								DERIVED_PATTERN_RUNES.has(resolver.getFunctionName(node.init.callee, frame))
							) {
								return true;
							}
							break;
						case 'SvelteConstTag':
							// Svelte restores the component after every `await` in it.
							return isWrite;
						case 'SvelteDirective':
							// The setter of a binding evaluates the expression again, e.g. `bind:value={a[key()]}`.
							if (node.kind === 'Binding' && child.type !== 'SvelteFunctionBindingsExpression') {
								return true;
							}
							if (isEvaluatedLater(node)) return true;
							reactive ??= child as TSESTree.Node;
							break;
						case 'SvelteScriptElement':
							if (isModuleScript(node)) return true;
							// Svelte restores the component for the next statement.
							return (
								awaitTracker.isAfterAwait(call, reactive) ||
								(isWrite && awaitTracker.isAfterAsyncStatement(call))
							);
						default:
							if (node.type.startsWith('Svelte') && !child.type.startsWith('Svelte')) {
								reactive ??= child as TSESTree.Node;
							}
							break;
					}
				}
				// In the template
				return isWrite || awaitTracker.isAfterAwait(call, reactive);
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
					if (resolver.isDefaultUsed(pattern, { callable, call }, frame) !== true) return false;
					if (!key.path) return isInvalidResult(call, [], frame);
					const inner = pushFrame(frame, callable, call);
					return inner != null && isInvalidPattern(pattern.left, key.path, inner);
				}
				if (key !== (call.type === 'NewExpression' ? NEW : CALL)) return false;
				return isInvalidResult(call, path, frame);
			}

			/**
			 * Checks the use of the result of the given call. If the path is empty, the call runs the
			 * checked code. If it binds the function, this happens when the bound function is called.
			 */
			function isInvalidResult(call: Call, path: Path, frame: Frame | null): boolean {
				if (resolver.getInvocation(call, frame).isBind)
					return isInvalidValue(call, [CALL, ...path], frame);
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
					return isInvalidVariable(resolver.getVariable(node.id), [key, ...path], frame);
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
				if (path[0] === 'subscribe' && isAutoSubscribed(variable)) {
					// Svelte subscribes during initialization, and unsubscribes when the component is destroyed.
					if (isPath(path, 'subscribe', CALL)) return false;
					if (isPath(path, 'subscribe', CALL, CALL)) return true;
				}
				if (isPropertyAssigned(variable, path, origin)) return false;
				const references = variable.references
					.map((reference) => reference.identifier as TSESTree.Identifier)
					// Ignore store subscriptions, e.g. `$name`.
					.filter((identifier) => identifier.name === variable.name);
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
						return isInvalidVariable(resolver.getVariable(node), path, frame, node);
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
						const name = resolver.getKey(node, frame);
						if (name == null) return false;
						const member = getStaticMember(node.object);
						if (resolver.isLocalObject(node.object, frame)) {
							return (
								member != null &&
								isInvalidVariable(
									resolver.getVariable(member.root),
									[...member.keys, name, ...path],
									frame,
									origin
								)
							);
						}
						// e.g. `window.onclick = fn`
						const object = getInnermostExpression(node.object);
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
						const name = resolver.getKey(parent, frame);
						return (
							parent.kind === 'init' &&
							name != null &&
							!isSetAfter(object.properties, parent, name, frame) &&
							isInvalidValue(object, [name, ...path], frame)
						);
					}
					case 'SpreadElement': {
						const target = parent.parent;
						if (target.type === 'ObjectExpression') {
							return (
								(typeof key === 'string' || key === ATTACH) &&
								!isSetAfter(target.properties, parent, key, frame) &&
								isInvalidValue(target, path, frame)
							);
						}
						if (target.type !== 'ArrayExpression') {
							return isInvalidArgument(target, node, path, frame);
						}
						return (
							isElementKey(key) &&
							isInvalidValue(
								target,
								[getSpreadElementKey(target, parent, key, frame), ...rest],
								frame
							)
						);
					}
					case 'ArrayExpression':
						return isInvalidValue(
							parent,
							[getElementKey(parent, node, '0', frame), ...path],
							frame
						);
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
							resolver.isDefaultUsed(parent, null, frame) !== false &&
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
						if (parent.parent.type !== 'SvelteDirective') return false;
						if (parent.parent.kind === 'Transition' || parent.parent.kind === 'Animation') {
							return isInvalidTransition(parent.parent, path);
						}
						// e.g. `use:action`
						return (
							parent.parent.kind === 'Action' &&
							(isPath(path, CALL, 'destroy', CALL) ||
								(isWrite && (isPath(path, CALL) || isPath(path, CALL, 'update', CALL))))
						);
					case 'SvelteAttachTag':
						return isInvalidAttachment(path);
					case 'SvelteFunctionBindingsExpression': {
						if (!isPath(path, CALL) || parent.parent.type !== 'SvelteDirective') return false;
						const isSetter = (parent.expressions as AnyNode[]).indexOf(node) === 1;
						return isWrite || isSetter || isGetterCalledLater(parent.parent);
					}
					default:
						return false;
				}
			}

			/** Checks the function of a transition or an animation. */
			function isInvalidTransition(node: AST.SvelteDirective, path: Path): boolean {
				if (isPath(path, CALL)) return isWrite || isEvaluatedLater(node);
				// The transition can return a function that runs later.
				if (isPath(path, CALL, CALL)) return node.kind === 'Transition';
				return (
					isSvelte5 && ['css', 'easing', 'tick'].some((name) => isPath(path, CALL, name, CALL))
				);
			}

			/** Checks the function that is attached to an element. */
			function isInvalidAttachment(path: Path): boolean {
				return isPath(path, CALL, CALL) || (isWrite && isPath(path, CALL));
			}

			/** Checks whether the attributes that the path starts with set the checked event handler. */
			function isInvalidAttribute(
				node: AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteSpreadAttribute,
				path: Path
			): boolean {
				if (path[0] === ATTACH) return isInvalidAttachment(path.slice(1));
				return (
					isEventHandler(path) && !isSetAfter(node.parent.attributes, node, path[0] as string, null)
				);
			}

			/**
			 * Checks the value that is passed to the given call.
			 * @param node the argument, or the array that is spread in the arguments
			 */
			function isInvalidArgument(
				call: Call,
				node: TSESTree.Expression,
				path: Path,
				frame: Frame | null
			): boolean {
				const { callee, args } = resolver.getInvocation(call, frame);
				const position = args.findIndex(
					(e) => e === node || (e.type === 'SpreadElement' && e.argument === node)
				);
				const offset = resolver.getLengthOfElements(args.slice(0, Math.max(0, position)), frame);
				if (offset == null) return false;
				if (args[position]?.type === 'SpreadElement') {
					const [key, ...rest] = path;
					return (
						typeof key === 'string' &&
						/^\d+$/u.test(key) &&
						isInvalidArgumentAt(call, callee, offset + Number(key), rest, frame) === true
					);
				}
				// The index is negative for `this`, e.g. in `fn.call(this)`.
				const result = isInvalidArgumentAt(
					call,
					callee,
					position < 0 ? -1 : offset,
					path,
					frame,
					node
				);
				return (
					result ??
					// Assume that unknown functions call an inline callback immediately.
					(isPath(path, CALL) &&
						isFunction(getInnermostExpression(node)) &&
						isInvalidCall(call, frame))
				);
			}

			/** Checks the value at the index of the arguments. Returns null if the function is unknown. */
			function isInvalidArgumentAt(
				call: Call,
				callee: TSESTree.Expression,
				index: number,
				path: Path,
				frame: Frame | null,
				node?: TSESTree.Expression
			): boolean | null {
				const known = KNOWN_FUNCTIONS.get(resolver.getFunctionName(callee, frame) ?? '');
				if (known) {
					const value = node && resolver.resolveNode(node, frame);
					const arity = value && isFunction(value) ? value.params.length : null;
					return index >= 0 && isInvalidStep(known(path as Key[], index, arity), call, frame);
				}

				const callable = resolver.resolveCallable(callee, call.type === 'NewExpression', frame);
				if (callable) {
					if (findFrame(frame, callable)) return false;
					const inner = pushFrame(frame, callable, call);
					if (!inner) return false;
					return (callable.params as TSESTree.Node[]).some((param, i) => {
						if (param.type === 'RestElement') {
							return (
								index >= i && isInvalidPattern(param.argument, [String(index - i), ...path], inner)
							);
						}
						return index === i && isInvalidPattern(param, path, inner);
					});
				}

				const method = index >= 0 ? METHODS.get(resolver.getMethodName(callee, frame) ?? '') : null;
				const step = method?.(path as Key[], index);
				return step ? isInvalidStep(step, call, frame) : null;
			}

			/** Checks what a known function does with the checked value. */
			function isInvalidStep(step: Step | null, call: Call, frame: Frame | null): boolean {
				switch (step) {
					case null:
						return false;
					case 'later':
						return true;
					case 'effect':
						return isWrite;
					case 'active':
						return isWrite || isInvalidResult(call, [], frame);
					case 'now':
						return isInvalidResult(call, [], frame);
					default:
						return isInvalidResult(call, step, frame);
				}
			}
		}

		/** Gets the variable that the declaration creates. */
		function getDeclaredVariable(
			node: TSESTree.FunctionDeclaration | TSESTree.ClassDeclaration
		): Variable | null {
			const variables = context.sourceCode.scopeManager.getDeclaredVariables(node as never);
			// A class also declares its name in its own scope.
			return (variables.find((v) => (v.scope.block as AnyNode) !== node) as Variable) ?? null;
		}

		/** Checks whether an item after the given one sets the property or the attribute again. */
		function isSetAfter(
			items: readonly AnyNode[],
			item: AnyNode,
			name: string | symbol,
			frame: Frame | null
		): boolean {
			// Every attachment has its own key.
			if (typeof name === 'symbol') return false;
			return items.slice(items.indexOf(item) + 1).some((e) => {
				switch (e.type) {
					case 'Property':
						return getPropertyName(e) === name;
					case 'SvelteAttribute':
					case 'SvelteShorthandAttribute':
						return e.key.name === name;
					case 'SpreadElement':
					case 'SvelteSpreadAttribute':
						return resolver.hasProperty(e.argument, name, frame);
					default:
						return false;
				}
			});
		}

		/** Gets the key of an element that is in an array which is spread in another array. */
		function getSpreadElementKey(
			array: TSESTree.ArrayExpression,
			element: TSESTree.SpreadElement,
			key: string,
			frame: Frame | null
		): string {
			const isLast = array.elements[array.elements.length - 1] === element;
			const isEndKnown = isLast || !key.endsWith('Infinity');
			const length = isEndKnown ? Infinity : resolver.getLengthOfElements([element], frame);
			return length == null
				? SOME
				: getElementKey(array, element, limitElement(key, length), frame);
		}

		/**
		 * Gets the key of the element in the array.
		 * @param key the key in the array that is spread by the element
		 */
		function getElementKey(
			array: TSESTree.ArrayExpression,
			element: TSESTree.Expression | TSESTree.SpreadElement,
			key: string,
			frame: Frame | null
		): string {
			const offset = resolver.getLengthOfElements(
				array.elements.slice(0, array.elements.indexOf(element)),
				frame
			);
			return (offset != null && moveElement(key, offset)) || SOME;
		}

		/** Checks whether Svelte evaluates the parameters after the initialization of the component. */
		function isEvaluatedLater(node: AST.SvelteDirective): boolean {
			return isSvelte5 && (node.kind === 'Animation' || (node.kind === 'Transition' && node.outro));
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

/** Gets the function that has the default value in its parameters. */
function getCallableOfDefault(node: TSESTree.AssignmentPattern): Callable | null {
	const parent = getPatternChain(node)[0].parent as AnyNode;
	return isFunction(parent) || parent.type === 'SvelteSnippetBlock' ? parent : null;
}

/** Checks whether the component uses the store in the variable with `$name`. */
function isAutoSubscribed(variable: Variable): boolean {
	return variable.references.some(({ identifier }) => identifier.name === `$${variable.name}`);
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
