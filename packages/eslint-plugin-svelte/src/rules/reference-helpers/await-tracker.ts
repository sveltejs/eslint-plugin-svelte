import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import type { AST } from 'svelte-eslint-parser';
import type { RuleListener } from '../../types.js';

const TOP_LEVEL_STATEMENTS = [
	'SvelteScriptElement > *',
	'SvelteScriptElement > VariableDeclaration > *',
	'SvelteScriptElement > ExportNamedDeclaration > VariableDeclaration > *'
].join();

type Call = TSESTree.CallExpression | TSESTree.NewExpression;

/**
 * Tracks the control flow to know which calls may be executed after an `await`
 * of the same function, or of the same script for calls outside of functions.
 */
export function createAwaitTracker(): {
	visitor: RuleListener;
	finish: () => void;
	/**
	 * Whether the call may be executed after an `await` of the same function.
	 * Outside of functions, only an `await` of the same statement counts.
	 */
	isAfterAwait: (node: Call) => boolean;
	/** Whether a top-level statement with an `await` is before the call. */
	isAfterAsyncStatement: (node: Call) => boolean;
} {
	type Event = 'await' | 'reset' | Call;
	type CodePath = {
		segments: Map<Rule.CodePathSegment, { events: Event[]; previous: Set<Rule.CodePathSegment> }>;
		current: Set<Rule.CodePathSegment>;
	};
	const stack: CodePath[] = [];
	/**
	 * The nodes that may be executed after an `await`, although the code path does not tell it:
	 * `finally` blocks after `return await promise`, and patterns, which are visited before the value.
	 */
	const nodesAfterAwait = new Set<TSESTree.Node>();
	/** The `catch` clauses that handle the rejection of an `await`. */
	const handlersAfterAwait = new Set<TSESTree.CatchClause>();
	/** The top-level statements that contain an `await` outside of functions. */
	const asyncStatements = new Set<TSESTree.Node>();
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
		// Svelte runs the top-level statements and declarations separately, if there is an `await`.
		[`:matches(${TOP_LEVEL_STATEMENTS})`]() {
			add('reset');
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
			if (handlersAfterAwait.has(node)) add('await');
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
		isAfterAwait: (node: Call) =>
			callsAfterAwait.has(node) ||
			[...iterateParents(node)].some(([parent]) => nodesAfterAwait.has(parent)),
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

	/** Adds an `await`, and marks the code that runs if it rejects, or if it is returned. */
	function addAwait(node: TSESTree.Node) {
		if (!stack[stack.length - 1].current.size) return;
		add('await');
		let isHandled = false;
		for (const [parent, child] of iterateParents(node)) {
			const target = getTarget(parent, child);
			if (target) nodesAfterAwait.add(target);
			if (parent.type !== 'TryStatement' || child === parent.finalizer) continue;
			// Unlike with `catch`, the code after `finally` is not executed after a rejection.
			if (parent.finalizer) nodesAfterAwait.add(parent.finalizer);
			// If the handler throws again, the code path has an edge to the outer handler.
			if (!isHandled && parent.handler && child === parent.block) {
				handlersAfterAwait.add(parent.handler);
				isHandled = true;
			}
		}
		if (stack.length === 1) {
			for (const [parent, child] of iterateParents(node)) {
				if (isScript(parent) || child.type === 'VariableDeclarator') asyncStatements.add(child);
			}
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

/** Gets the pattern that receives the value of the given child. */
function getTarget(parent: TSESTree.Node, child: TSESTree.Node): TSESTree.Node | null {
	switch (parent.type) {
		case 'VariableDeclarator':
			return child === parent.init ? parent.id : null;
		case 'AssignmentExpression':
			return child === parent.right && parent.left.type !== 'MemberExpression' ? parent.left : null;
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
