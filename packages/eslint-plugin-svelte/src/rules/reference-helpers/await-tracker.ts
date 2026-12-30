import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import type { RuleListener } from '../../types.js';

type Call = TSESTree.CallExpression | TSESTree.NewExpression;

/**
 * Tracks the control flow to know which calls may be executed after an `await`
 * of the same function, or of the same script for calls outside of functions.
 */
export function createAwaitTracker(): {
	visitor: RuleListener;
	finish: () => void;
	isAfterAwait: (node: Call) => boolean;
} {
	type Event = 'await' | 'reset' | Call;
	type CodePath = {
		segments: Map<Rule.CodePathSegment, { events: Event[]; previous: Set<Rule.CodePathSegment> }>;
		current: Set<Rule.CodePathSegment>;
	};
	const stack: CodePath[] = [];
	/** The `try` statements that contain an `await`. A rejection continues in their handlers. */
	const triesWithAwait = new Set<TSESTree.TryStatement>();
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
			if (triesWithAwait.has(node.parent)) add('await');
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

	/** Adds an `await`, and marks the `try` statements that handle its rejection. */
	function addAwait(node: TSESTree.Node) {
		if (!stack[stack.length - 1].current.size) return;
		add('await');
		for (const tryStatement of iterateTryStatements(node)) {
			triesWithAwait.add(tryStatement);
		}
	}

	/** Adds a call. */
	function addCall(node: Call) {
		add(node);
		for (const { finalizer } of iterateTryStatements(node, true)) {
			// Unlike `catch`, only the calls in the `finally` block are marked, not the code after it,
			// because the code after it is not executed after a rejection.
			if (finalizer) callsAfterAwait.add(node);
		}
	}

	/**
	 * Iterates the `try` statements in the same function that contain the node outside of `finally`.
	 * With `inFinalizer`, iterates those with an `await` that contain the node in `finally` instead.
	 */
	function* iterateTryStatements(
		node: TSESTree.Node,
		inFinalizer = false
	): Iterable<TSESTree.TryStatement> {
		let child = node;
		for (
			let parent = node.parent;
			parent && !isFunctionBoundary(parent);
			child = parent, parent = parent.parent
		) {
			if (
				parent.type === 'TryStatement' &&
				(parent.finalizer === child) === inFinalizer &&
				(!inFinalizer || triesWithAwait.has(parent))
			) {
				yield parent;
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
