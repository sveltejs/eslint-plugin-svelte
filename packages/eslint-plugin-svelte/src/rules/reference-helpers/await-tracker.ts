import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import type { AST } from 'svelte-eslint-parser';
import type { RuleListener } from '../../types.js';

const TOP_LEVEL_STATEMENTS = [
	'SvelteScriptElement > *',
	'SvelteScriptElement > VariableDeclaration > *',
	'SvelteScriptElement > ExportNamedDeclaration > VariableDeclaration > *'
].join();

const TYPE_WRAPPERS = new Set<string>([
	'TSAsExpression',
	'TSNonNullExpression',
	'TSSatisfiesExpression',
	'TSTypeAssertion',
	'TSInstantiationExpression'
]);

type Call = TSESTree.CallExpression | TSESTree.NewExpression;

/**
 * Tracks the control flow to know which calls may be executed after an `await`
 * of the same function, or of the same script for calls outside of functions.
 */
export function createAwaitTracker(): {
	visitor: RuleListener;
	/**
	 * Whether the call may be executed after an `await` of the same function.
	 * Outside of functions, only an `await` of the same statement counts.
	 * @param reactive the `$derived` call or the expression in the template that contains the call.
	 * Svelte restores the component after most `await`s in it.
	 */
	isAfterAwait: (node: Call, reactive: TSESTree.Node | null) => boolean;
	/** Whether a top-level statement with an `await` is before the call. */
	isAfterAsyncStatement: (node: Call) => boolean;
} {
	type Await = { type: 'await'; node: TSESTree.Node };
	type Event = Await | { type: 'reset' } | { type: 'call'; node: Call };
	type Segment = { events: Event[]; previous: Set<Segment> };
	type CodePath = {
		segments: Map<Rule.CodePathSegment, Segment>;
		current: Set<Rule.CodePathSegment>;
	};
	const stack: CodePath[] = [];
	/** The segments that execute the call. */
	const segmentsOfCalls = new Map<Call, Segment[]>();
	/**
	 * The nodes that may be executed after an `await`, although the code path does not tell it:
	 * `finally` blocks after `return await promise`, and patterns, which are visited before the value.
	 */
	const nodesAfterAwait = new Map<TSESTree.Node, TSESTree.Node[]>();
	/** The `catch` clauses that handle the rejection of an `await`. */
	const handlersAfterAwait = new Map<TSESTree.CatchClause, TSESTree.Node>();
	/** The top-level statements and declarations, which Svelte runs separately. */
	const topLevelStatements = new Set<TSESTree.Node>();
	/** The top-level statements that contain an `await` outside of functions. */
	const asyncStatements = new Set<TSESTree.Node>();

	const visitor = {
		onCodePathStart() {
			stack.push({ segments: new Map(), current: new Set() });
		},
		onCodePathEnd() {
			stack.pop();
		},
		onCodePathSegmentStart(segment: Rule.CodePathSegment) {
			const { segments, current } = stack[stack.length - 1];
			const previous = segment.prevSegments.flatMap((prev) => segments.get(prev) ?? []);
			segments.set(segment, { events: [], previous: new Set(previous) });
			current.add(segment);
		},
		onCodePathSegmentEnd(segment: Rule.CodePathSegment) {
			stack[stack.length - 1].current.delete(segment);
		},
		onCodePathSegmentLoop(from: Rule.CodePathSegment, to: Rule.CodePathSegment) {
			const { segments } = stack[stack.length - 1];
			const previous = segments.get(from);
			if (previous) segments.get(to)?.previous.add(previous);
		},
		SvelteScriptElement() {
			add({ type: 'reset' });
		},
		'SvelteScriptElement:exit'() {
			add({ type: 'reset' });
		},
		// Svelte runs the top-level statements and declarations separately, if there is an `await`.
		[`:matches(${TOP_LEVEL_STATEMENTS})`](node: TSESTree.Node) {
			topLevelStatements.add(node);
			add({ type: 'reset' });
		},
		'AwaitExpression:exit'(node: TSESTree.AwaitExpression) {
			addAwait(node);
		},
		'ForOfStatement[await=true] > .body'(node: TSESTree.Statement) {
			addAwait(node);
		},
		'ForOfStatement[await=true]:exit'(node: TSESTree.ForOfStatement) {
			addAwait(node);
		},
		// The code path has no edge from an `await` that rejects to the `catch` clause,
		// if the `try` block does not complete normally, e.g. with `return await promise`.
		CatchClause(node: TSESTree.CatchClause) {
			const awaitNode = handlersAfterAwait.get(node);
			if (awaitNode) add({ type: 'await', node: awaitNode });
		},
		// The arguments are evaluated before the call.
		'CallExpression:exit'(node: TSESTree.CallExpression) {
			addCall(node);
		},
		'NewExpression:exit'(node: TSESTree.NewExpression) {
			addCall(node);
		}
	};
	return {
		visitor,
		isAfterAwait,
		isAfterAsyncStatement: (node: Call) =>
			[...asyncStatements].some(
				(statement) =>
					statement.range[1] <= node.range[0] && getScript(statement) === getScript(node)
			)
	};

	/** Adds the event to the current segments */
	function add(event: Event) {
		const codePath = stack[stack.length - 1];
		for (const segment of codePath.current) {
			codePath.segments.get(segment)!.events.push(event);
		}
	}

	function addCall(node: Call) {
		const { segments, current } = stack[stack.length - 1];
		add({ type: 'call', node });
		segmentsOfCalls.set(
			node,
			[...current].map((segment) => segments.get(segment)!)
		);
	}

	/** Adds an `await`, and marks the code that runs if it rejects, or if it is returned. */
	function addAwait(node: TSESTree.Node) {
		if (!stack[stack.length - 1].current.size) return;
		add({ type: 'await', node });
		let isHandled = false;
		for (const [parent, child] of iterateParents(node)) {
			const target = getTarget(parent, child);
			if (target) markAfterAwait(target, node);
			if (parent.type !== 'TryStatement' || child === parent.finalizer) continue;
			// Unlike with `catch`, the code after `finally` is not executed after a rejection.
			if (parent.finalizer) markAfterAwait(parent.finalizer, node);
			// If the handler throws again, the code path has an edge to the outer handler.
			if (!isHandled && parent.handler && child === parent.block) {
				handlersAfterAwait.set(parent.handler, node);
				isHandled = true;
			}
		}
		if (stack.length === 1) {
			for (const [, child] of iterateParents(node)) {
				if (topLevelStatements.has(child)) asyncStatements.add(child);
			}
		}
	}

	function markAfterAwait(node: TSESTree.Node, awaitNode: TSESTree.Node) {
		nodesAfterAwait.set(node, [...(nodesAfterAwait.get(node) ?? []), awaitNode]);
	}

	/** Follows the code path back from the call, and searches for an `await`. */
	function isAfterAwait(call: Call, reactive: TSESTree.Node | null): boolean {
		function isRelevant(node: TSESTree.Node) {
			if (reactive && contains(reactive, node)) return isLastEvaluated(node, reactive);
			// Svelte runs the expressions in the template separately.
			if (reactive && !getScript(call)) return false;
			return !isEvaluatedBefore(call, node);
		}

		for (const [parent] of iterateParents(call)) {
			if (nodesAfterAwait.get(parent)?.some(isRelevant)) return true;
		}
		const visited = new Set<Segment>();
		const queue = (segmentsOfCalls.get(call) ?? []).map((segment) => ({
			segment,
			end: segment.events.findIndex((event) => event.type === 'call' && event.node === call)
		}));
		for (const { segment, end } of queue) {
			const events = segment.events.slice(0, end).reverse();
			const event = events.find(
				(e) => e.type === 'reset' || (e.type === 'await' && isRelevant(e.node))
			);
			if (event?.type === 'await') return true;
			if (event) continue;
			for (const previous of segment.previous) {
				if (visited.has(previous)) continue;
				visited.add(previous);
				queue.push({ segment: previous, end: previous.events.length });
			}
		}
		return false;
	}
}

/** Iterates the parents in the same function, with their child that contains the node. */
function* iterateParents(node: TSESTree.Node): Iterable<[TSESTree.Node, TSESTree.Node]> {
	let child = node;
	for (
		let parent = node.parent;
		parent && !isFunctionBoundary(parent);
		child = parent, parent = parent.parent
	) {
		yield [parent, child];
	}
}

/**
 * Checks whether the call is in the value of a pattern that contains the `await`.
 * The value is evaluated first, although the pattern is visited first.
 */
function isEvaluatedBefore(call: Call, awaitNode: TSESTree.Node): boolean {
	for (const [parent, child] of iterateParents(call)) {
		const target = getTarget(parent, child);
		if (target && contains(target, awaitNode)) return !isInLoop(parent);
	}
	return false;
}

/**
 * Checks whether the `await` is the last operand in the reactive expression.
 * Svelte does not restore the component after such an `await`, e.g. in `$derived(fn(await value))`.
 * This has the same result as `is_last_evaluated_expression` of the Svelte compiler.
 */
function isLastEvaluated(awaitNode: TSESTree.Node, reactive: TSESTree.Node): boolean {
	let child = awaitNode;
	while (child !== reactive && child.parent) {
		const { parent } = child;
		// The compiler removes the types first.
		if (!TYPE_WRAPPERS.has(parent.type) && !isLastOperand(parent, child)) return false;
		child = parent;
	}
	return true;
}

function isLastOperand(parent: TSESTree.Node, child: TSESTree.Node): boolean {
	switch (parent.type) {
		case 'ArrayExpression':
			return child === parent.elements[parent.elements.length - 1];
		case 'AssignmentExpression':
		case 'BinaryExpression':
		case 'LogicalExpression':
			return child !== parent.left;
		case 'CallExpression':
		case 'NewExpression':
			return child === parent.arguments[parent.arguments.length - 1];
		case 'ConditionalExpression':
			return child !== parent.test;
		case 'ObjectExpression':
			return child === parent.properties[parent.properties.length - 1];
		case 'Property':
			return child !== parent.key;
		case 'SequenceExpression':
		case 'TemplateLiteral':
			return child === parent.expressions[parent.expressions.length - 1];
		default:
			return false;
	}
}

/** Checks whether the node can be executed again in the same function. */
function isInLoop(node: TSESTree.Node): boolean {
	for (const [parent, child] of iterateParents(node)) {
		switch (parent.type) {
			case 'WhileStatement':
			case 'DoWhileStatement':
				return true;
			case 'ForStatement':
				if (child !== parent.init) return true;
				break;
			case 'ForInStatement':
			case 'ForOfStatement':
				if (child !== parent.right) return true;
				break;
			default:
				break;
		}
	}
	return false;
}

function contains(node: TSESTree.Node, descendant: TSESTree.Node): boolean {
	return node.range[0] <= descendant.range[0] && descendant.range[1] <= node.range[1];
}

/** Gets the pattern that receives the value of the given child. */
function getTarget(parent: TSESTree.Node, child: TSESTree.Node): TSESTree.Node | null {
	switch (parent.type) {
		case 'VariableDeclarator':
			return child === parent.init ? parent.id : null;
		case 'AssignmentExpression':
			return child === parent.right && parent.left.type !== 'MemberExpression' ? parent.left : null;
		case 'ForInStatement':
			return child === parent.right ? parent.left : null;
		case 'ForOfStatement':
			return child === parent.right || (parent.await && child === parent.body) ? parent.left : null;
		default:
			return null;
	}
}

function isScript(node: TSESTree.Node): boolean {
	return (node as TSESTree.Node | AST.SvelteNode).type === 'SvelteScriptElement';
}

/** Gets the script that contains the node. */
function getScript(node: TSESTree.Node): TSESTree.Node | undefined {
	let current: TSESTree.Node | undefined = node;
	while (current && !isScript(current)) {
		current = current.parent;
	}
	return current;
}

/** Checks whether the code in the node has its own code path. */
function isFunctionBoundary(node: TSESTree.Node): boolean {
	return (
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression' ||
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'PropertyDefinition' ||
		node.type === 'StaticBlock'
	);
}
