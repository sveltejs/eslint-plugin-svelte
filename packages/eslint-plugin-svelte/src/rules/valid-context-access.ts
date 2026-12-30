import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker, getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findAttribute, findVariable, getStaticAttributeValue } from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';

type AnyNode = TSESTree.Node | AST.SvelteNode;
type Call = TSESTree.CallExpression | TSESTree.NewExpression;
type FunctionNode =
	| TSESTree.FunctionDeclaration
	| TSESTree.FunctionExpression
	| TSESTree.ArrowFunctionExpression;

const CONTEXT_FUNCTIONS = ['setContext', 'getContext', 'hasContext', 'getAllContexts'];
const LIFECYCLE_FUNCTIONS = ['onMount', 'beforeUpdate', 'afterUpdate', 'onDestroy'];
const TASK_FUNCTIONS = new Set([
	'setTimeout',
	'setInterval',
	'setImmediate',
	'queueMicrotask',
	'requestAnimationFrame',
	'requestIdleCallback'
]);
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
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
				const lifecycleCalls = new Set(
					extractCalls(context, 'svelte', LIFECYCLE_FUNCTIONS).map(({ node }) => node)
				);
				const eventsOnCalls = new Set(
					extractCalls(context, 'svelte/events', ['on']).map(({ node }) => node)
				);
				for (const { node, name } of extractCalls(context, 'svelte', CONTEXT_FUNCTIONS)) {
					const checker = createChecker(lifecycleCalls, eventsOnCalls, name === 'setContext');
					if (checker.isInvalidCall(node)) {
						context.report({ node, messageId: 'unexpected', data: { function: name } });
					}
				}
			}
		};

		/**
		 * Creates a checker for one call of a context function.
		 * @param isWrite whether the function is `setContext`. It must not be called once the component
		 * is initialized, while the others work wherever Svelte knows the current component,
		 * e.g. in the template or in `$effect`.
		 */
		function createChecker(lifecycleCalls: Set<Call>, eventsOnCalls: Set<Call>, isWrite: boolean) {
			const visited = new Set<AnyNode>();
			return { isInvalidCall };

			/** Checks whether the given call may be executed at an invalid place. */
			function isInvalidCall(call: Call): boolean {
				if (visited.has(call)) return false;
				visited.add(call);

				const afterAwait = awaitTracker.isAfterAwait(call);
				let child: AnyNode = call;
				let node = call.parent as AnyNode | null;
				for (; node; child = node, node = node.parent as AnyNode | null) {
					if (isFunction(node)) {
						if (node.async && afterAwait) return true;
						// The body of a generator runs when it is iterated, so it is unknown when it runs.
						return !node.generator && isInvalidFunction(node);
					}
					if (node.type === 'PropertyDefinition' && !node.static && child === node.value) {
						// It runs when the class is instantiated.
						return false;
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

			/** Checks whether the given function may be called at an invalid place. */
			function isInvalidFunction(node: FunctionNode): boolean {
				if (node.type === 'FunctionDeclaration') {
					return node.id != null && isInvalidVariable(node.id);
				}
				return isInvalidValue(node, true);
			}

			/** Checks whether the function in the given variable may be called at an invalid place. */
			function isInvalidVariable(id: TSESTree.Identifier): boolean {
				const variable = findVariable(context, id);
				if (!variable) return false;
				const writes = variable.references.filter((reference) => reference.isWrite());
				const functions = variable.defs.filter((def) => def.type === 'FunctionName');
				if (writes.length + functions.length > 1) {
					// It is unknown which function is called.
					return false;
				}
				return variable.references.some((reference) => {
					const identifier = reference.identifier as TSESTree.Identifier;
					return (
						reference.isRead() &&
						// Ignore store subscriptions, e.g. `$name`.
						identifier.name === variable.name &&
						isInvalidValue(identifier, false)
					);
				});
			}

			/**
			 * Checks where the function that the given expression evaluates to is called.
			 * @param inline whether the expression is a function expression, i.e. not a reference
			 */
			function isInvalidValue(expression: TSESTree.Expression, inline: boolean): boolean {
				if (visited.has(expression)) return false;
				visited.add(expression);

				const node = getOutermostExpression(expression);
				const parent = node.parent as AnyNode;
				switch (parent.type) {
					case 'CallExpression':
					case 'NewExpression':
						if (parent.callee === (node as AnyNode)) {
							return parent.type === 'CallExpression' && isInvalidCall(parent);
						}
						return isInvalidCallback(parent, node, inline);
					case 'MemberExpression': {
						// e.g. `fn.call()`
						const callee = getOutermostExpression(parent);
						const call = callee.parent;
						if (
							parent.object !== node ||
							call?.type !== 'CallExpression' ||
							call.callee !== callee
						) {
							return false;
						}
						const name = getPropertyName(parent);
						if (name === 'call' || name === 'apply') return isInvalidCall(call);
						return name === 'bind' && isInvalidValue(call, false);
					}
					case 'VariableDeclarator':
						return parent.id.type === 'Identifier' && isInvalidVariable(parent.id);
					case 'AssignmentExpression':
						return (
							parent.right === node &&
							parent.operator === '=' &&
							parent.left.type === 'Identifier' &&
							isInvalidVariable(parent.left)
						);
					case 'SvelteShorthandAttribute':
						return isEventAttributeName(parent.key.name);
					case 'SvelteDirectiveKey':
						// e.g. `use:action`
						return (
							parent.parent.type === 'SvelteDirective' && parent.parent.kind === 'Action' && isWrite
						);
					case 'SvelteAttachTag':
						return isWrite;
					case 'SvelteMustacheTag':
						if (parent.parent.type === 'SvelteAttribute') {
							return isEventAttributeName(parent.parent.key.name);
						}
						return false;
					case 'SvelteDirective':
						return parent.kind === 'EventHandler';
					default:
						return false;
				}
			}

			/** Checks whether the callback that is passed to the given call is called at an invalid place. */
			function isInvalidCallback(call: Call, node: TSESTree.Expression, inline: boolean): boolean {
				const index = call.arguments.indexOf(node);
				if (index < 0) return false;
				if (call.type === 'NewExpression') {
					const isPromise = isGlobalIdentifier(call.callee, 'Promise');
					return (inline || (isPromise && index === 0)) && isInvalidCall(call);
				}
				if (lifecycleCalls.has(call) || isTaskCall(call)) {
					return index === 0;
				}
				if (eventsOnCalls.has(call)) {
					return index === 2;
				}
				const rune = getRuneName(call);
				if (rune === '$effect' || rune === '$effect.pre' || rune === '$derived.by') {
					return isWrite;
				}
				if (rune === '$derived') {
					// `$derived(fn)` does not call the function.
					return false;
				}
				const callee = getInnermostExpression(call.callee);
				const method = callee.type === 'MemberExpression' ? getPropertyName(callee) : null;
				if (method != null) {
					if (PROMISE_METHODS.has(method)) return true;
					if (method === 'addEventListener') return index === 1;
				}
				// Assume that unknown functions call an inline callback immediately.
				return (
					(inline || (method != null && index === 0 && ITERATION_METHODS.has(method))) &&
					isInvalidCall(call)
				);
			}
		}

		/** Checks whether the call schedules its callback, e.g. `setTimeout()`. */
		function isTaskCall(call: TSESTree.CallExpression): boolean {
			const callee = getInnermostExpression(call.callee);
			if (callee.type === 'Identifier') {
				return TASK_FUNCTIONS.has(callee.name) && isGlobalIdentifier(callee, callee.name);
			}
			if (callee.type !== 'MemberExpression') return false;
			const object = getInnermostExpression(callee.object);
			return (
				object.type === 'Identifier' &&
				GLOBAL_OBJECTS.has(object.name) &&
				isGlobalIdentifier(object, object.name) &&
				TASK_FUNCTIONS.has(getPropertyName(callee) ?? '')
			);
		}

		/** Gets the name of the called rune, e.g. `$derived.by`. */
		function getRuneName(call: TSESTree.CallExpression): string | null {
			const { callee } = call;
			if (callee.type === 'Identifier') {
				return callee.name.startsWith('$') && isGlobalIdentifier(callee, callee.name)
					? callee.name
					: null;
			}
			if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier') return null;
			const { object } = callee;
			return object.name.startsWith('$') && isGlobalIdentifier(object, object.name)
				? `${object.name}.${getPropertyName(callee)}`
				: null;
		}

		/** Checks whether the node refers to the global variable of the given name. */
		function isGlobalIdentifier(node: TSESTree.Expression, name: string): boolean {
			return (
				node.type === 'Identifier' &&
				node.name === name &&
				!findVariable(context, node)?.defs.length
			);
		}
	}
});

/** Extracts the calls of the functions imported from the given module. */
function extractCalls(
	context: RuleContext,
	source: string,
	names: string[]
): { node: TSESTree.CallExpression; name: string }[] {
	const referenceTracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
	const calls = new Map<TSESTree.CallExpression, string>();
	for (const { node, path } of referenceTracker.iterateEsmReferences({
		[source]: {
			[ReferenceTracker.ESM]: true,
			...Object.fromEntries(names.map((name) => [name, { [ReferenceTracker.CALL]: true }]))
		}
	})) {
		calls.set(node as TSESTree.CallExpression, path[path.length - 1]);
	}
	return Array.from(calls, ([node, name]) => ({ node, name }));
}

/**
 * Tracks the control flow to know which calls may be executed after an `await`
 * of the same function, or of the same script for calls outside of functions.
 */
function createAwaitTracker() {
	type Event = 'await' | 'reset' | Call;
	type CodePath = {
		segments: Map<Rule.CodePathSegment, { events: Event[]; previous: Set<Rule.CodePathSegment> }>;
		current: Set<Rule.CodePathSegment>;
	};
	const stack: CodePath[] = [];
	const callsAfterAwait = new Set<Call>();

	const visitor = {
		onCodePathStart() {
			stack.push({ segments: new Map(), current: new Set() });
		},
		onCodePathEnd() {
			analyze(stack.pop()!);
		},
		onCodePathSegmentStart(segment: Rule.CodePathSegment) {
			const codePath = stack[stack.length - 1];
			codePath.segments.set(segment, { events: [], previous: new Set(segment.prevSegments) });
			codePath.current.add(segment);
		},
		onCodePathSegmentEnd(segment: Rule.CodePathSegment) {
			stack[stack.length - 1].current.delete(segment);
		},
		onCodePathSegmentLoop(from: Rule.CodePathSegment, to: Rule.CodePathSegment) {
			stack[stack.length - 1].segments.get(to)?.previous.add(from);
		},
		SvelteScriptElement() {
			add('reset');
		},
		'SvelteScriptElement:exit'() {
			add('reset');
		},
		'AwaitExpression:exit'() {
			add('await');
		},
		'ForOfStatement[await=true] > .body'() {
			add('await');
		},
		'ForOfStatement[await=true]:exit'() {
			add('await');
		},
		// The arguments are evaluated before the call.
		'CallExpression:exit'(node: TSESTree.CallExpression) {
			add(node);
		},
		'NewExpression:exit'(node: TSESTree.NewExpression) {
			add(node);
		}
	};
	return {
		visitor,
		/** Analyzes the program itself. Its code path ends only after `Program:exit`. */
		finish: () => analyze(stack[0]),
		isAfterAwait: (node: Call) => callsAfterAwait.has(node)
	};

	/** Adds the event to the current segments */
	function add(event: Event) {
		const codePath = stack[stack.length - 1];
		for (const segment of codePath.current) {
			codePath.segments.get(segment)!.events.push(event);
		}
	}

	/** Collects the calls that some path reaches after an `await`. */
	function analyze({ segments }: CodePath) {
		const awaited = new Set<Rule.CodePathSegment>();
		let changed = true;
		while (changed) {
			changed = false;
			for (const [segment, { events, previous }] of segments) {
				let afterAwait = [...previous].some((prev) => awaited.has(prev));
				for (const event of events) {
					if (event === 'await') {
						afterAwait = true;
					} else if (event === 'reset') {
						afterAwait = false;
					} else if (afterAwait) {
						callsAfterAwait.add(event);
					}
				}
				if (afterAwait && !awaited.has(segment)) {
					awaited.add(segment);
					changed = true;
				}
			}
		}
	}
}

function isFunction(node: AnyNode): node is FunctionNode {
	return (
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression' ||
		node.type === 'ArrowFunctionExpression'
	);
}

function isModuleScript(node: AST.SvelteScriptElement): boolean {
	const contextAttribute = findAttribute(node, 'context');
	return (
		findAttribute(node, 'module') != null ||
		(contextAttribute != null && getStaticAttributeValue(contextAttribute) === 'module')
	);
}

function isEventAttributeName(name: string): boolean {
	return /^on[a-z]/iu.test(name);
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
