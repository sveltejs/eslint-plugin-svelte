import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, iterateIdentifiers } from '../utils/ast-utils.js';

type FunctionNode =
	| TSESTree.ArrowFunctionExpression
	| TSESTree.FunctionExpression
	| TSESTree.FunctionDeclaration;

const REACTIVE_RUNES = new Set([
	'$state',
	'$state.raw',
	'$derived',
	'$derived.by',
	'$props',
	'$bindable'
]);
const PROMISE_METHODS = new Set(['then', 'catch', 'finally']);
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

/** How a function runs when the effect runs. */
type Mode = {
	/** Whether the effect depends on the values that the function reads. */
	isTracked: boolean;
	/** Whether the function runs after the effect waited for something. */
	isLate: boolean;
	/** Whether the caller checked that the result is still needed. */
	isGuarded: boolean;
};

/** A variable and the names of the properties after it. `null` is an unknown name, e.g. `a[b]`. */
type Path = { variable: Variable; names: (string | null)[] };

export default createRule('no-async-race-in-effect', {
	meta: {
		docs: {
			description:
				'disallow setting state after an `await` in `$effect` if an older run can overwrite the result of a newer one',
			category: 'Possible Errors',
			recommended: false
		},
		schema: [],
		messages: {
			unexpected:
				'`{{name}}` is set after waiting for a promise. If the effect runs again in the meantime, the older result can overwrite the newer one. Cancel the older run with `getAbortSignal()` or a teardown function.'
		},
		type: 'problem',
		conditions: [{ svelteVersions: ['5'], runes: [true, 'undetermined'] }]
	},
	create(context) {
		const { visitorKeys } = context.sourceCode;

		return {
			CallExpression(node: TSESTree.CallExpression) {
				if (!isEffect(node.callee)) return;
				const callback = node.arguments[0] && resolveFunction(node.arguments[0]);
				if (!callback) return;
				const write = findRace(callback);
				if (write) {
					context.report({ node: write, messageId: 'unexpected', data: { name: write.name } });
				}
			}
		};

		function getVariable(node: TSESTree.Identifier): Variable | null {
			return findVariable(context, node);
		}

		/** Get the function that the node is or refers to. */
		function resolveFunction(node: TSESTree.Node): FunctionNode | null {
			if (isFunction(node)) return node;
			const variable = node.type === 'Identifier' ? getVariable(node) : null;
			return variable && getFunctionOfVariable(variable);
		}

		/** Get the first state that an older run of the effect can overwrite. */
		function findRace(effect: FunctionNode): TSESTree.Identifier | null {
			if (!effect.async && returnsTeardown(effect)) return null;

			const reads: Path[] = [];
			const writes: TSESTree.Identifier[] = [];
			const written: Path[] = [];
			const visited = new Map<FunctionNode, Mode[]>();
			/** Variables that hold the result of a promise, in addition to the ones set from `await`. */
			const results = new Set<Variable>();
			/** Variables that are set before the effect waits. They keep their value for the next run. */
			const assigned: Path[] = [];
			/** Variables that are checked before the effect waits, and that can stop the effect. */
			const checked: Path[] = [];
			let canAbort = false;

			visitFunction(effect, { isTracked: true, isLate: false, isGuarded: false });

			if (
				canAbort ||
				// The effect does not start a second request, e.g. `if (isLoading) return; isLoading = true;`.
				checked.some((check) => assigned.some((write) => includesPath(write, check))) ||
				// If the effect only depends on what it sets itself, nothing else starts it again.
				reads.every((read) => written.some((write) => isSamePath(read, write)))
			) {
				return null;
			}
			return writes[0] ?? null;

			function visitFunction(fn: FunctionNode, mode: Mode, outerWaits: TSESTree.Node[] = []): void {
				const modes = visited.get(fn) ?? [];
				if (
					modes.some(
						(other) =>
							other.isTracked === mode.isTracked &&
							other.isLate === mode.isLate &&
							other.isGuarded === mode.isGuarded
					)
				) {
					return;
				}
				visited.set(fn, [...modes, mode]);
				const waits = [...outerWaits, ...getWaits(fn)];

				for (const param of fn.params) visit(param);
				visit(fn.body);

				/** Get how the node runs, depending on whether the function waited before it. */
				function getModeAt(node: TSESTree.Node): Mode {
					const hasWaited = waits.some(
						(wait) =>
							wait.range[0] < node.range[1] &&
							// The argument of `await` runs before waiting.
							!isIn(node, wait) &&
							!areInDifferentBranches(wait, node)
					);
					return {
						isTracked: mode.isTracked && !hasWaited,
						isLate: mode.isLate || hasWaited,
						isGuarded: mode.isGuarded && !hasWaited
					};
				}

				function visit(node: TSESTree.Node): void {
					if (isFunction(node)) {
						if (node.parent.type === 'CallExpression') {
							visitCallback(node, node.parent, getModeAt(node), waits);
						}
						return;
					}
					if (node.type === 'Identifier') {
						visitIdentifier(node, getModeAt(node));
						return;
					}
					if (isAbort(node)) canAbort = true;
					if (
						node.type === 'IfStatement' &&
						(exits(node.consequent) || hasCall(node.consequent)) &&
						!getModeAt(node.test).isLate
					) {
						checked.push(...getPaths(node.test));
					}
					if (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression') {
						visitAssignment(node, getModeAt(node), waits);
					} else if (node.type === 'CallExpression') {
						visitCall(node, getModeAt(node), waits);
					} else if (node.type === 'ForOfStatement' && node.await) {
						if (node.left.type === 'VariableDeclaration') {
							addResults(node.left);
						} else {
							getTargets(node.left)
								.filter((target) => getNames(target).length === 0)
								.forEach(addResults);
							// The loop waits before each value, so an earlier check does not help.
							addWrites(node.left, { isTracked: false, isLate: true, isGuarded: false }, true);
						}
					} else if (node.type === 'CatchClause' && node.param && getModeAt(node).isLate) {
						addResults(node.param);
					}
					for (const child of getChildren(node)) visit(child);
				}
			}

			/** Visits the functions of the same file that the call runs. */
			function visitCall(
				node: TSESTree.CallExpression,
				callMode: Mode,
				waits: TSESTree.Node[]
			): void {
				const callee = isFunction(node.callee) ? null : resolveFunction(node.callee);
				const callbacks = node.arguments.filter((argument) => !isFunction(argument));
				if (!callee && !callbacks.some(resolveFunction)) return;
				const mode = {
					...callMode,
					isGuarded: callMode.isGuarded || (callMode.isLate && isGuarded(node, waits))
				};
				if (callee) {
					enterFunction(
						callee,
						callee.params.filter((_, index) => {
							const argument = node.arguments[index];
							return argument && hasResult(argument);
						}),
						mode
					);
					return;
				}
				for (const callback of callbacks) {
					const fn = resolveFunction(callback);
					if (fn) visitCallback(fn, node, mode);
				}
			}

			/** Visits a function that is an argument of the call, or that is called where it is written. */
			function visitCallback(
				fn: FunctionNode,
				{ callee }: TSESTree.CallExpression,
				mode: Mode,
				waits?: TSESTree.Node[]
			): void {
				if (callee === (fn as TSESTree.Node)) {
					visitFunction(fn, mode, waits);
				} else if (callee.type === 'MemberExpression') {
					const name = getPropertyName(callee) ?? '';
					if (PROMISE_METHODS.has(name)) {
						enterFunction(fn, isDynamicImport(callee.object) ? [] : fn.params, {
							isTracked: false,
							isLate: true,
							isGuarded: false
						});
					} else if (ARRAY_METHODS.has(name)) {
						enterFunction(fn, hasResult(callee.object) ? fn.params : [], mode, waits);
					}
				} else if (callee.type === 'Identifier' && callee.name === 'untrack') {
					visitFunction(fn, { ...mode, isTracked: false }, waits);
				}
			}

			function enterFunction(
				fn: FunctionNode,
				resultParams: TSESTree.Node[],
				mode: Mode,
				waits?: TSESTree.Node[]
			): void {
				const { size } = results;
				resultParams.forEach(addResults);
				// An earlier call may have had no result as its argument.
				if (results.size > size) visited.delete(fn);
				visitFunction(fn, mode, waits);
			}

			function visitIdentifier(node: TSESTree.Identifier, mode: Mode): void {
				if (!mode.isTracked) return;
				const variable = getVariable(node);
				if (
					variable &&
					variable.references.some(
						(reference) => reference.identifier === node && reference.isRead()
					) &&
					isReactiveRead(node, variable)
				) {
					for (const names of getReadNames(node)) reads.push({ variable, names });
				}
			}

			function visitAssignment(
				node: TSESTree.AssignmentExpression | TSESTree.UpdateExpression,
				mode: Mode,
				waits: TSESTree.Node[]
			): void {
				const isOverwritten =
					mode.isLate &&
					!mode.isGuarded &&
					node.type === 'AssignmentExpression' &&
					node.operator === '=' &&
					hasResult(node.right) &&
					!(
						node.right.type === 'ConditionalExpression' &&
						!waits.some((wait) => isIn(wait, node.right)) &&
						readsOther(node.right.test)
					) &&
					!isGuarded(node, waits);
				addWrites(
					node.type === 'AssignmentExpression' ? node.left : node.argument,
					mode,
					isOverwritten
				);
			}

			function addWrites(pattern: TSESTree.Node, mode: Mode, isOverwritten: boolean): void {
				for (const target of getTargets(pattern)) {
					const variable = getVariable(target);
					// Older runs have their own variable.
					if (!variable || belongsToRun(variable)) continue;
					const path = { variable, names: getNames(target) };
					if (!mode.isLate) assigned.push(path);
					if (!isReactive(variable)) continue;
					written.push(path);
					if (isOverwritten) writes.push(target);
				}
			}

			/**
			 * Checks whether the node only runs if a condition on something other than the result is met,
			 * such as `if (id !== currentId) return;`.
			 */
			function isGuarded(node: TSESTree.Node, waits: TSESTree.Node[]): boolean {
				let child = node;
				for (let parent = node.parent; parent; child = parent, parent = parent.parent) {
					if (isFunction(parent)) {
						if (!isCalledRightAway(parent)) return false;
					} else if (
						(parent.type === 'IfStatement' ||
							parent.type === 'WhileStatement' ||
							parent.type === 'ConditionalExpression') &&
						parent.test !== child
					) {
						if (isGuard(parent.test)) return true;
					} else if (parent.type === 'LogicalExpression' && parent.right === child) {
						if (isGuard(parent.left)) return true;
					} else if (parent.type === 'BlockStatement') {
						const statements = parent.body.slice(
							0,
							parent.body.indexOf(child as TSESTree.Statement)
						);
						if (
							statements.some(
								(statement) =>
									statement.type === 'IfStatement' &&
									exits(statement.consequent) &&
									isGuard(statement.test)
							)
						) {
							return true;
						}
					}
				}
				return false;

				function isGuard(test: TSESTree.Node): boolean {
					return (
						// Waiting again after the check makes it useless.
						!waits.some(
							(wait) =>
								test.range[1] <= wait.range[0] &&
								!isIn(node, wait) &&
								wait.range[0] < node.range[1] &&
								!areInDifferentBranches(wait, node)
						) && readsOther(test)
					);
				}
			}

			/** Checks whether the test reads something other than the result, such as the current id. */
			function readsOther(
				node: TSESTree.Node,
				test = node,
				seen = new Set<TSESTree.Node>()
			): boolean {
				if (node.type !== 'Identifier') {
					return getReadChildren(node).some((child) => readsOther(child, test, seen));
				}
				const variable = getVariable(node);
				const definition = variable?.defs[0];
				if (!definition || isIn(definition.name, test)) return false;
				if (isResult(variable)) {
					// `const isValid = result.ok && id === currentId;`
					const check = getCheck(variable);
					return check != null && readsOther(check);
				}
				const fn = getFunctionOfVariable(variable);
				if (fn) {
					// A function that only reads its parameters does not know the current run.
					if (seen.has(fn)) return false;
					seen.add(fn);
					return readsOther(fn.body, fn, seen);
				}
				return !(
					// A helper such as `isValid(result)` only checks the result.
					(
						definition.type === 'ImportBinding' &&
						node.parent.type === 'CallExpression' &&
						node.parent.callee === node &&
						node.parent.arguments.length > 0
					)
				);
			}

			/** Get the condition that the constant holds. */
			function getCheck(variable: Variable): TSESTree.Expression | null {
				const { node, parent } = variable.defs[0];
				if (
					node.type !== 'VariableDeclarator' ||
					parent?.type !== 'VariableDeclaration' ||
					parent.kind !== 'const' ||
					!node.init ||
					!['BinaryExpression', 'LogicalExpression', 'UnaryExpression'].includes(node.init.type) ||
					hasAwait(node.init)
				) {
					return null;
				}
				return node.init;
			}

			function addResults(pattern: TSESTree.Node): void {
				const target =
					pattern.type === 'VariableDeclaration' ? pattern.declarations[0].id : pattern;
				for (const identifier of iterateIdentifiers(target as TSESTree.DestructuringPattern)) {
					const variable = getVariable(identifier);
					if (variable) results.add(variable);
				}
			}

			/** Checks for variables that each run creates again. Others hold the current values. */
			function belongsToRun(variable: Variable): boolean {
				const [definition] = variable.defs;
				const fn = definition && getFunctionAround(definition.name);
				return fn != null && (fn === effect || !isIn(effect, fn));
			}

			/** Checks whether the value comes from a promise. */
			function hasResult(node: TSESTree.Node, seen = new Set<Variable>()): boolean {
				if (node.type === 'AwaitExpression') return !isDynamicImport(node.argument);
				if (node.type === 'Identifier') {
					const variable = getVariable(node);
					return variable != null && isResult(variable, seen);
				}
				return getReadChildren(node).some((child) => hasResult(child, seen));
			}

			function isResult(variable: Variable, seen = new Set<Variable>()): boolean {
				if (results.has(variable)) return true;
				if (seen.has(variable)) return false;
				seen.add(variable);
				const [definition] = variable.defs;
				return (
					definition?.type === 'Variable' &&
					belongsToRun(variable) &&
					variable.references.some(
						(reference) => reference.writeExpr != null && hasResult(reference.writeExpr, seen)
					)
				);
			}
		}

		/** Get the places where the function itself waits. */
		function getWaits(fn: FunctionNode): TSESTree.Node[] {
			const waits: TSESTree.Node[] = [];
			if (fn.async) visit(fn.body);
			return waits;

			function visit(node: TSESTree.Node): void {
				if (isFunction(node)) return;
				if (node.type === 'AwaitExpression') {
					waits.push(node);
				} else if (node.type === 'ForOfStatement' && node.await) {
					waits.push(node.right);
				}
				for (const child of getChildren(node)) visit(child);
			}
		}

		function getChildren(node: TSESTree.Node): TSESTree.Node[] {
			return (visitorKeys[node.type] ?? []).flatMap((key) => {
				const value = (node as unknown as Record<string, unknown>)[key];
				return (Array.isArray(value) ? value : [value]).filter(
					(child): child is TSESTree.Node =>
						typeof child?.type === 'string' &&
						// Types do not run.
						(!child.type.startsWith('TS') || 'expression' in child)
				);
			});
		}

		function hasAwait(node: TSESTree.Node): boolean {
			return node.type === 'AwaitExpression' || getChildren(node).some(hasAwait);
		}

		function hasCall(node: TSESTree.Node): boolean {
			return node.type === 'CallExpression' || getChildren(node).some(hasCall);
		}

		/** Get what the node reads. */
		function getPaths(node: TSESTree.Node): Path[] {
			if (node.type === 'Identifier') {
				const variable = getVariable(node);
				return variable ? [{ variable, names: getNames(node) }] : [];
			}
			return getReadChildren(node).flatMap(getPaths);
		}

		/** Get the children without the names of properties. */
		function getReadChildren(node: TSESTree.Node): TSESTree.Node[] {
			return getChildren(node).filter(
				(child) =>
					!(
						(node.type === 'MemberExpression' && !node.computed && child === node.property) ||
						(node.type === 'Property' && !node.computed && child === node.key && !node.shorthand)
					)
			);
		}

		/** Checks whether the function returns something that Svelte can call before the next run. */
		function returnsTeardown(fn: FunctionNode, visited = new Set<FunctionNode>()): boolean {
			if (fn.async || visited.has(fn)) return false;
			visited.add(fn);
			if (fn.body.type !== 'BlockStatement') return isTeardown(fn.body);
			return hasTeardown(fn.body);

			function hasTeardown(node: TSESTree.Node): boolean {
				if (isFunction(node)) return false;
				if (node.type === 'ReturnStatement') {
					return node.argument != null && isTeardown(node.argument);
				}
				return getChildren(node).some(hasTeardown);
			}

			function isTeardown(node: TSESTree.Expression): boolean {
				if (node.type === 'CallExpression') {
					if (isFunction(node.callee)) return returnsTeardown(node.callee, visited);
					if (node.callee.type === 'MemberExpression') {
						return !PROMISE_METHODS.has(getPropertyName(node.callee) ?? '');
					}
					const variable = node.callee.type === 'Identifier' ? getVariable(node.callee) : null;
					const callee = variable && getFunctionOfVariable(variable);
					return callee ? returnsTeardown(callee, visited) : true;
				}
				if (node.type === 'Identifier' && node.name === 'undefined') return false;
				return !['AssignmentExpression', 'Literal', 'UnaryExpression', 'UpdateExpression'].includes(
					node.type
				);
			}
		}

		function isReactive(variable: Variable): boolean {
			const [definition] = variable.defs;
			return (
				definition?.type === 'Variable' &&
				definition.node.type === 'VariableDeclarator' &&
				REACTIVE_RUNES.has(getRuneName(definition.node.init) ?? '')
			);
		}

		/** Checks whether the effect runs again when the value that is read changes. */
		function isReactiveRead(node: TSESTree.Identifier, variable: Variable): boolean {
			const isMember =
				(node.parent.type === 'MemberExpression' && node.parent.object === node) ||
				getPattern(node) != null;
			if (isMember && isWritten(node.parent)) return false;
			if (isImport(variable, '$app/state', 'page')) return isMember;
			if (!isReactive(variable)) return false;
			const definition = variable.defs[0];
			return (
				isMember ||
				definition.parent?.type !== 'VariableDeclaration' ||
				definition.parent.kind !== 'const' ||
				// A constant `$state` object never changes itself, only its properties do.
				!getRuneName((definition.node as TSESTree.VariableDeclarator).init)?.startsWith('$state')
			);
		}
	}
});

function isFunction(node: TSESTree.Node): node is FunctionNode {
	return (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionExpression' ||
		node.type === 'FunctionDeclaration'
	);
}

function getFunctionAround(node: TSESTree.Node): FunctionNode | null {
	let { parent } = node;
	while (parent && !(isFunction(parent) && !isCalledRightAway(parent))) parent = parent.parent;
	return parent ?? null;
}

/** Checks for functions that run at the place where they are written. */
function isCalledRightAway(fn: FunctionNode): boolean {
	const { parent } = fn;
	if (parent.type !== 'CallExpression') return false;
	const { callee } = parent;
	if (callee === (fn as TSESTree.Node)) return true;
	return callee.type === 'MemberExpression'
		? ARRAY_METHODS.has(getPropertyName(callee) ?? '')
		: callee.type === 'Identifier' && callee.name === 'untrack';
}

/** Checks for `getAbortSignal` and for calls of `abort()`. */
function isAbort(node: TSESTree.Node): boolean {
	return (
		node.type === 'CallExpression' &&
		['getAbortSignal', 'abort'].includes(getLastName(node.callee) ?? '')
	);
}

/** Get `c` of `a.b.c`. */
function getLastName(callee: TSESTree.Expression): string | null {
	return callee.type === 'MemberExpression'
		? getPropertyName(callee)
		: callee.type === 'Identifier'
			? callee.name
			: null;
}

/** A dynamic import always has the same result. */
function isDynamicImport(node: TSESTree.Node): boolean {
	return node.type === 'ImportExpression';
}

/** Checks for `$effect` and `$effect.pre`. */
function isEffect(callee: TSESTree.Expression): boolean {
	const name = getCalleeName(callee);
	return name === '$effect' || name === '$effect.pre';
}

/** Get the name of the called rune, e.g. `$state.raw`. */
function getRuneName(node: TSESTree.Expression | null): string | null {
	if (
		node?.type === 'TSAsExpression' ||
		node?.type === 'TSSatisfiesExpression' ||
		node?.type === 'TSNonNullExpression' ||
		node?.type === 'TSTypeAssertion'
	) {
		return getRuneName(node.expression);
	}
	return node?.type === 'CallExpression' ? getCalleeName(node.callee) : null;
}

function getCalleeName(callee: TSESTree.Expression): string | null {
	if (callee.type === 'Identifier') return callee.name;
	return callee.type === 'MemberExpression' && callee.object.type === 'Identifier'
		? `${callee.object.name}.${getPropertyName(callee)}`
		: null;
}

/** Get the function if the variable always holds the same one. */
function getFunctionOfVariable(variable: Variable): FunctionNode | null {
	const [definition] = variable.defs;
	if (variable.defs.length !== 1) return null;
	if (definition.node.type === 'FunctionDeclaration') return definition.node;
	return definition.node.type === 'VariableDeclarator' &&
		definition.parent?.type === 'VariableDeclaration' &&
		definition.parent.kind === 'const' &&
		definition.node.id.type === 'Identifier' &&
		definition.node.init &&
		isFunction(definition.node.init)
		? definition.node.init
		: null;
}

function isImport(variable: Variable, source: string, name: string): boolean {
	const [definition] = variable.defs;
	return (
		definition?.type === 'ImportBinding' &&
		definition.parent?.type === 'ImportDeclaration' &&
		definition.parent.source.value === source &&
		definition.node.type === 'ImportSpecifier' &&
		definition.node.imported.type === 'Identifier' &&
		definition.node.imported.name === name
	);
}

/** Get `{ a }` of `const { a } = node`. */
function getPattern(node: TSESTree.Node): TSESTree.ObjectPattern | TSESTree.ArrayPattern | null {
	const { parent } = node;
	const pattern =
		parent?.type === 'VariableDeclarator' && parent.init === node
			? parent.id
			: parent?.type === 'AssignmentExpression' && parent.right === node
				? parent.left
				: null;
	return pattern?.type === 'ObjectPattern' || pattern?.type === 'ArrayPattern' ? pattern : null;
}

/** Get `a.b.c` of `a`. */
function getWholeMember(node: TSESTree.Node): TSESTree.Node {
	const { parent } = node;
	return parent &&
		((parent.type === 'MemberExpression' && parent.object === node) ||
			parent.type === 'ChainExpression' ||
			parent.type === 'TSNonNullExpression')
		? getWholeMember(parent)
		: node;
}

/** Get `b` and `c` of `a.b.c`. */
function getNames(identifier: TSESTree.Identifier): (string | null)[] {
	const names: (string | null)[] = [];
	let node = getWholeMember(identifier);
	while (node !== identifier) {
		if (node.type === 'MemberExpression') {
			names.unshift(getPropertyName(node));
			node = node.object;
		} else {
			node = (node as TSESTree.ChainExpression | TSESTree.TSNonNullExpression).expression;
		}
	}
	return names;
}

/** Get the names of each property that is read from the variable. */
function getReadNames(identifier: TSESTree.Identifier): (string | null)[][] {
	const names = getNames(identifier);
	const pattern = getPattern(getWholeMember(identifier));
	return pattern ? getPatternNames(pattern).map((other) => [...names, ...other]) : [names];
}

function getPatternNames(pattern: TSESTree.Node): (string | null)[][] {
	if (pattern.type === 'AssignmentPattern') return getPatternNames(pattern.left);
	if (pattern.type !== 'ObjectPattern') return [[]];
	return pattern.properties.flatMap((property) =>
		property.type === 'Property'
			? getPatternNames(property.value).map((names) => [getPropertyName(property), ...names])
			: [[]]
	);
}

/** Checks whether a write to one path changes the other one. */
function isSamePath(a: Path, b: Path): boolean {
	return (
		a.variable === b.variable &&
		a.names.every(
			(name, index) =>
				index >= b.names.length || name == null || b.names[index] == null || name === b.names[index]
		)
	);
}

/** Checks whether the second path is the first one or a part of it. */
function includesPath(a: Path, b: Path): boolean {
	return (
		a.variable === b.variable &&
		a.names.length <= b.names.length &&
		a.names.every((name, index) => name === b.names[index])
	);
}

/** Get the variables that the assignment changes, e.g. `a` of `a.b = value`. */
function getTargets(node: TSESTree.Node): TSESTree.Identifier[] {
	if (node.type === 'ObjectPattern' || node.type === 'ArrayPattern') {
		return [...iterateIdentifiers(node)];
	}
	if (node.type === 'MemberExpression') {
		// `cache[id] = value` sets another property in each run.
		return node.computed && node.property.type !== 'Literal' ? [] : getTargets(node.object);
	}
	if (node.type === 'TSAsExpression' || node.type === 'TSNonNullExpression') {
		return getTargets(node.expression);
	}
	return node.type === 'Identifier' ? [node] : [];
}

/** Checks for `a.b = value`, which does not read `a.b`. */
function isWritten(node: TSESTree.Node): boolean {
	return (
		node.parent?.type === 'AssignmentExpression' &&
		node.parent.left === node &&
		node.parent.operator === '='
	);
}

/** Checks whether the statement always leaves the code around it. */
function exits(statement: TSESTree.Statement): boolean {
	const last = statement.type === 'BlockStatement' ? statement.body.at(-1) : statement;
	return (
		last != null &&
		['ReturnStatement', 'ThrowStatement', 'ContinueStatement', 'BreakStatement'].includes(last.type)
	);
}

/** Checks for nodes of which only one runs, e.g. in `if` and `else`. */
function areInDifferentBranches(a: TSESTree.Node, b: TSESTree.Node): boolean {
	let child = a;
	for (let parent = a.parent; parent; child = parent, parent = parent.parent) {
		if (!isIn(b, parent)) continue;
		return (
			(parent.type === 'IfStatement' || parent.type === 'ConditionalExpression') &&
			parent.test !== child &&
			!isIn(b, parent.test) &&
			!isIn(b, child)
		);
	}
	return false;
}

function isIn(node: TSESTree.Node, container: TSESTree.Node): boolean {
	return container.range[0] <= node.range[0] && node.range[1] <= container.range[1];
}
