import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { getPropertyName } from '@eslint-community/eslint-utils';
import type { RuleContext } from '../../types.js';
import { findVariable } from '../../utils/ast-utils.js';
import type { Key } from './callback-calls.js';
import { ATTACH, CALL, KNOWN_FUNCTIONS, NEW, isElementKey, isPath } from './callback-calls.js';

export type AnyNode = TSESTree.Node | AST.SvelteNode;
export type Variable = NonNullable<ReturnType<typeof findVariable>>;
export type Call = TSESTree.CallExpression | TSESTree.NewExpression;
export type FunctionNode =
	| TSESTree.FunctionDeclaration
	| TSESTree.FunctionExpression
	| TSESTree.ArrowFunctionExpression;
export type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
export type Callable = FunctionNode | AST.SvelteSnippetBlock;

/** A local function that received the checked function as an argument, and the call that passed it. */
export type Frame = {
	callable: Callable;
	call: Call;
	parent: Frame | null;
	/** The number of parents. */
	depth: number;
	id: string;
};

/**
 * The node that creates a value, and the remaining path from it to the resolved value.
 * The node is an identifier if the value of the variable is unknown.
 */
type Resolved = {
	node: AnyNode;
	path: Key[];
	/** The calls to use for the parameters in the node. */
	frame: Frame | null;
	/** The arguments that are already bound to the function, e.g. with `fn.bind(null, 1)`. */
	bound: Call['arguments'];
};
/** The resolved value is `undefined`. */
const MISSING = 'missing';
type Resolution = Resolved | typeof MISSING | null;

/** The function that a call executes, now or when the bound function is called, and its arguments. */
type Invocation = { callee: TSESTree.Expression; args: Call['arguments']; isBind: boolean };

/** The value at the keys of the expression. The expression is null if the argument is missing. */
type Value = { expression: TSESTree.Expression | null; keys: Key[]; frame: Frame | null };

const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
const TRANSPARENT_RUNES = new Set<string | null>(['$state', '$state.raw', '$derived']);
/** The methods that change the length of an array. */
const LENGTH_MUTATORS = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'length']);
/** Limits the depth of the search for the value of an expression. */
const MAX_RESOLVE_DEPTH = 10;
/** Limits the number of functions that pass the checked function to each other. */
const MAX_FRAME_DEPTH = 10;

type ValueResolver = {
	getVariable: (node: TSESTree.Identifier) => Variable | null;
	/** Finds the function that the call executes, also if it uses `fn.call()` or `fn.bind()`. */
	getInvocation: (call: Call, frame: Frame | null) => Invocation;
	/** Finds the local function that is executed if the value is called. */
	resolveCallable: (
		expression: TSESTree.Expression,
		isNew: boolean,
		frame: Frame | null
	) => Callable | null;
	/** Resolves the expression to the node that creates its value. */
	resolveNode: (expression: TSESTree.Expression, frame: Frame | null) => AnyNode | null;
	/**
	 * Gets the name of the global function, the rune or the imported function that the expression
	 * always refers to. e.g. `setTimeout` for `window.setTimeout`, and for `later` of
	 * `const later = setTimeout`, and `svelte:onMount` for `import { onMount } from 'svelte'`
	 */
	getFunctionName: (expression: TSESTree.Expression, frame: Frame | null) => string | null;
	/** Gets the name of the method that the expression refers to, e.g. `then` for `promise.then`. */
	getMethodName: (expression: TSESTree.Expression, frame: Frame | null) => string | null;
	/** Gets the key of the property. Returns null if it is only known at runtime. */
	getKey: (
		node: TSESTree.Property | TSESTree.MemberExpression,
		frame: Frame | null
	) => string | typeof ATTACH | null;
	/** Checks whether the value is an object, an array or an instance that this file creates. */
	isLocalObject: (expression: TSESTree.Expression, frame: Frame | null) => boolean;
	/**
	 * Checks whether the default value in the pattern is used. Returns null if it is unknown.
	 * @param use the function with the pattern in the parameters, and the call of it
	 */
	isDefaultUsed: (
		pattern: TSESTree.AssignmentPattern,
		use: { callable: Callable; call: Call } | null,
		frame: Frame | null
	) => boolean | null;
	/** Checks whether the object always has the property, even if the value is `undefined`. */
	hasProperty: (expression: TSESTree.Expression, name: string, frame: Frame | null) => boolean;
	/** Gets the length of an array with the elements. Returns null if it is unknown. */
	getLengthOfElements: (
		elements: TSESTree.ArrayExpression['elements'],
		frame: Frame | null
	) => number | null;
};

/**
 * Finds out which value an expression has, if it is always the same.
 * The frames tell which arguments the parameters of the local functions have.
 */
export function createValueResolver(context: RuleContext): ValueResolver {
	const variables = new Map<TSESTree.Identifier, Variable | null>();
	const resolutions = new Map<TSESTree.Node, Map<string, Resolution>>();

	return {
		getVariable,
		getInvocation,
		resolveCallable,
		resolveNode,
		getFunctionName,
		getMethodName,
		getKey,
		isLocalObject,
		isDefaultUsed,
		hasProperty,
		getLengthOfElements
	};

	/**
	 * Finds the variable that the identifier refers to.
	 * `FindVariableContext` finds each identifier only once, but it can be needed again here for
	 * another path. The checker and the depth of the search prevent infinite recursion.
	 */
	function getVariable(node: TSESTree.Identifier): Variable | null {
		let variable = variables.get(node);
		if (variable === undefined) {
			variable = findVariable(context, node);
			variables.set(node, variable);
		}
		return variable;
	}

	/** Resolves the value at the path of the expression. Returns null if it is unknown. */
	function resolve(
		expression: TSESTree.Expression,
		path: Key[],
		frame: Frame | null,
		depth: number
	): Resolution {
		if (depth > 0) return resolveUncached(expression, path, frame, depth);
		const key = `${path.map(String).join('.')}|${frame?.id ?? ''}`;
		const cache = resolutions.get(expression) ?? new Map<string, Resolution>();
		resolutions.set(expression, cache);
		let resolution = cache.get(key);
		if (resolution === undefined) {
			resolution = resolveUncached(expression, path, frame, depth);
			cache.set(key, resolution);
		}
		return resolution;
	}

	function resolveUncached(
		expression: TSESTree.Expression,
		path: Key[],
		frame: Frame | null,
		depth: number
	): Resolution {
		if (depth > MAX_RESOLVE_DEPTH) return null;
		const node = getInnermostExpression(expression);
		const [key, ...rest] = path;
		switch (node.type) {
			case 'Identifier':
				return resolveIdentifier(node, path, frame, depth);
			case 'MemberExpression': {
				const name = getPropertyName(node);
				return name == null ? null : resolve(node.object, [name, ...path], frame, depth + 1);
			}
			case 'NewExpression':
				return resolve(node.callee, [NEW, ...path], frame, depth + 1);
			case 'CallExpression': {
				const method = getFunctionMethod(node, frame, depth + 1);
				if (method && getPropertyName(method) === 'bind') {
					const resolved = resolve(method.object, path, frame, depth + 1);
					return resolved && resolved !== MISSING && !path.length
						? { ...resolved, bound: getInvocation(node, frame, depth + 1).args }
						: resolved;
				}
				const [argument] = node.arguments;
				const callee = getInnermostExpression(method?.object ?? node.callee);
				return argument &&
					argument.type !== 'SpreadElement' &&
					!method &&
					callee.type !== 'CallExpression' &&
					TRANSPARENT_RUNES.has(getFunctionName(callee, frame, depth + 1))
					? resolve(argument, path, frame, depth + 1)
					: resolve(callee, [CALL, ...path], frame, depth + 1);
			}
			case 'ObjectExpression':
				if (typeof key !== 'string') return key ? null : { node, path, frame, bound: [] };
				for (const property of [...node.properties].reverse()) {
					if (property.type === 'SpreadElement') {
						const value = resolve(property.argument, path, frame, depth + 1);
						if (value !== MISSING) return value;
						continue;
					}
					const name = getKey(property, frame, depth + 1);
					if (name == null) return null;
					if (name !== key) continue;
					return property.kind === 'init'
						? resolve(property.value as TSESTree.Expression, rest, frame, depth + 1)
						: null;
				}
				return MISSING;
			case 'ArrayExpression': {
				if (typeof key !== 'string') return key ? null : { node, path, frame, bound: [] };
				if (!isElementKey(key)) return null;
				const elements = node.elements.slice(0, Number(key) + 1);
				if (elements.some((element) => element?.type === 'SpreadElement')) return null;
				const element = elements[Number(key)] as TSESTree.Expression | null | undefined;
				return element ? resolve(element, rest, frame, depth + 1) : MISSING;
			}
			case 'ClassExpression':
				return resolveMember(node, path, frame, depth);
			case 'FunctionExpression':
			case 'ArrowFunctionExpression':
				return resolveResult(node, path, frame, depth);
			case 'Literal':
			case 'TemplateLiteral':
				return { node, path, frame, bound: [] };
			default:
				return null;
		}
	}

	function resolveIdentifier(
		node: TSESTree.Identifier,
		path: Key[],
		frame: Frame | null,
		depth: number
	): Resolution {
		const variable = getVariable(node);
		const def = variable && getDefinition(variable);
		const unknown = { node, path, frame, bound: [] };
		if (!def) return node.name === 'undefined' ? MISSING : unknown;
		if (variable.name !== node.name || isPropertyAssigned(variable, path)) return null;
		if (isReassigned(variable)) return unknown;
		switch (def.type) {
			case 'FunctionName':
				return resolveResult(def.node, path, frame, depth);
			case 'ClassName':
				return resolveMember(def.node, path, frame, depth);
			case 'Parameter': {
				const use = findFrame(frame, def.node as Callable);
				if (!use) return unknown;
				const value = getRestValue(def.name, path, use, depth + 1);
				if (value) return resolveValue(value, depth);
				return resolvePattern(def.name, use, use.parent, path, depth) ?? unknown;
			}
			case 'Variable':
				return resolvePattern(def.name, null, frame, path, depth) ?? unknown;
			default:
				return unknown;
		}
	}

	/** Resolves the value at the path of the variable that the pattern creates. */
	function resolvePattern(
		id: TSESTree.Node,
		use: { callable: Callable; call: Call } | null,
		frame: Frame | null,
		path: Key[],
		depth: number
	): Resolution {
		const value = getPatternValue(id, use, frame, depth + 1);
		return value && resolveValue({ ...value, keys: [...value.keys, ...path] }, depth);
	}

	function resolveValue({ expression, keys, frame }: Value, depth: number): Resolution {
		if (expression) return resolve(expression, keys, frame, depth + 1);
		return keys.length ? null : MISSING;
	}

	/** Gets the value that the pattern receives. Returns null if it is unknown. */
	function getPatternValue(
		target: TSESTree.Node,
		use: { callable: Callable; call: Call } | null,
		frame: Frame | null,
		depth: number
	): Value | null {
		const chain = getPatternChain(target);
		const [root] = chain;
		let value: Value;
		if (use) {
			const index = (use.callable.params as TSESTree.Node[]).indexOf(root);
			const { args, isBind } = getInvocation(use.call, frame, depth);
			if (index < 0 || args.slice(0, index + 1).some((e) => e.type === 'SpreadElement')) {
				return null;
			}
			// The other arguments are passed when the bound function is called.
			if (isBind && index >= args.length) return null;
			const expression = (args[index] as TSESTree.Expression | undefined) ?? null;
			// The function can be bound at another place, where the parameters have other values.
			const isOwn = (use.call.arguments as unknown[]).includes(expression);
			value = { expression, keys: [], frame: isOwn ? frame : null };
		} else {
			if (root.parent?.type !== 'VariableDeclarator' || !root.parent.init) return null;
			value = { expression: root.parent.init, keys: [], frame };
		}
		for (const [index, node] of chain.entries()) {
			if (node === target) return value;
			if (node.type === 'AssignmentPattern') {
				const isUsed = isMissing(value, depth);
				if (isUsed == null) return null;
				if (isUsed) {
					const inner = use ? pushFrame(frame, use.callable, use.call) : frame;
					value = { expression: node.right, keys: [], frame: inner };
				}
			} else if (node.type === 'ObjectPattern' || node.type === 'ArrayPattern') {
				const key = getPatternKey(node, chain[index + 1]);
				if (key == null) return null;
				value = { ...value, keys: [...value.keys, key] };
			}
		}
		return null;
	}

	/** Gets the argument at the first key of the rest parameter. */
	function getRestValue(
		id: TSESTree.Node,
		[key, ...keys]: Key[],
		{ callable, call, parent }: Frame,
		depth: number
	): Value | null {
		const index = (callable.params as TSESTree.Node[]).findIndex(
			(param) => param.type === 'RestElement' && param.argument === id
		);
		if (index < 0 || typeof key !== 'string' || !/^\d+$/u.test(key)) return null;
		const { args, isBind } = getInvocation(call, parent, depth);
		const position = index + Number(key);
		if (isBind || args.slice(0, position + 1).some((e) => e.type === 'SpreadElement')) return null;
		const expression = (args[position] as TSESTree.Expression | undefined) ?? null;
		const isOwn = (call.arguments as unknown[]).includes(expression);
		return { expression, keys, frame: isOwn ? parent : null };
	}

	/** Checks whether the value is `undefined`. Returns null if it is unknown. */
	function isMissing(value: Value, depth: number): boolean | null {
		const resolved = resolveValue(value, depth);
		if (!resolved || resolved === MISSING) return resolved && true;
		if (KNOWN_FUNCTIONS.has(getName(resolved) ?? '')) return false;
		return resolved.path.length || resolved.node.type === 'Identifier' ? null : false;
	}

	/** Resolves the value at the path of the function, or of its result if the path calls it. */
	function resolveResult(
		node: AnyNode,
		path: Key[],
		frame: Frame | null,
		depth: number
	): Resolution {
		const result = path[0] === CALL && isFunction(node) ? getReturnedExpression(node) : null;
		return result
			? resolve(result, path.slice(1), frame, depth + 1)
			: { node, path, frame, bound: [] };
	}

	/** Resolves the value at the path of the class. */
	function resolveMember(
		node: ClassNode,
		path: Key[],
		frame: Frame | null,
		depth: number
	): Resolution {
		const isStatic = path[0] !== NEW;
		const [key, ...rest] = isStatic ? path : path.slice(1);
		if (key == null) return { node, path, frame, bound: [] };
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
				? resolve(member.value, rest, frame, depth + 1)
				: null;
		return value === MISSING ? null : value;
	}

	function resolveNode(
		expression: TSESTree.Expression,
		frame: Frame | null,
		depth = 0
	): AnyNode | null {
		const resolved = resolve(expression, [], frame, depth);
		return resolved && resolved !== MISSING && !resolved.path.length ? resolved.node : null;
	}

	function resolveCallable(
		expression: TSESTree.Expression,
		isNew: boolean,
		frame: Frame | null,
		depth = 0
	): Callable | null {
		const callee = resolveNode(expression, frame, depth);
		if (!callee) return null;
		if (isNew) {
			const constructor = isClass(callee)
				? callee.body.body.find(
						(e) =>
							e.type === 'MethodDefinition' &&
							e.kind === 'constructor' &&
							e.value.type === 'FunctionExpression'
					)
				: null;
			return constructor?.type === 'MethodDefinition' ? (constructor.value as FunctionNode) : null;
		}
		return isFunction(callee) || callee.type === 'SvelteSnippetBlock' ? callee : null;
	}

	function getInvocation(call: Call, frame: Frame | null, depth = 0): Invocation {
		const method = getFunctionMethod(call, frame, depth);
		const name = method && getPropertyName(method);
		const callee = method?.object ?? call.callee;
		let args = call.arguments;
		if (name === 'apply') {
			const [, list] = args;
			// `fn.apply(null, list)` passes the same arguments as `fn(...list)`.
			args =
				list && list.type !== 'SpreadElement'
					? [{ type: 'SpreadElement', argument: list } as TSESTree.SpreadElement]
					: args.slice(2);
		} else if (method && args[0]?.type !== 'SpreadElement') {
			// The first argument is `this`. A spread element can have more arguments.
			args = args.slice(1);
		}
		const resolved = resolve(callee, [], frame, depth);
		const bound = resolved && resolved !== MISSING ? resolved.bound : [];
		return { callee, args: [...bound, ...args], isBind: name === 'bind' };
	}

	/** Gets the callee if it is `call`, `apply` or `bind` of a function, and not a local function. */
	function getFunctionMethod(
		call: Call,
		frame: Frame | null,
		depth: number
	): TSESTree.MemberExpression | null {
		const callee = getInnermostExpression(call.callee);
		return call.type === 'CallExpression' &&
			callee.type === 'MemberExpression' &&
			['call', 'apply', 'bind'].includes(getPropertyName(callee) ?? '') &&
			!resolveCallable(callee, false, frame, depth)
			? callee
			: null;
	}

	function getFunctionName(
		expression: TSESTree.Expression,
		frame: Frame | null,
		depth = 0
	): string | null {
		const resolved = resolve(expression, [], frame, depth);
		return resolved && resolved !== MISSING ? getName(resolved) : null;
	}

	/** Gets the name of the global or the imported value. */
	function getName({ node, path }: Resolved): string | null {
		if (node.type !== 'Identifier') return null;
		const names = path.map(String);
		const def = getVariable(node)?.defs[0];
		if (def) {
			if (def.type !== 'ImportBinding' || def.parent.type !== 'ImportDeclaration') return null;
			if (def.node.type === 'ImportSpecifier') {
				const { imported } = def.node;
				names.unshift(imported.type === 'Identifier' ? imported.name : String(imported.value));
			}
			return `${def.parent.source.value}:${names.join('.')}`;
		}
		names.unshift(node.name);
		while (names.length > 1 && GLOBAL_OBJECTS.has(names[0])) names.shift();
		return names.join('.');
	}

	function getMethodName(expression: TSESTree.Expression, frame: Frame | null): string | null {
		const node = getInnermostExpression(expression);
		if (node.type === 'MemberExpression') return getPropertyName(node);
		const resolved = resolve(node, [], frame, 0);
		const name = resolved && resolved !== MISSING ? resolved.path[resolved.path.length - 1] : null;
		return typeof name === 'string' ? name : null;
	}

	function getKey(
		node: TSESTree.Property | TSESTree.MemberExpression,
		frame: Frame | null,
		depth = 0
	): string | typeof ATTACH | null {
		const name = getPropertyName(node);
		if (name != null || !node.computed) return name;
		const expression = node.type === 'Property' ? node.key : node.property;
		return getFunctionName(expression, frame, depth) ===
			`svelte/attachments:createAttachmentKey.${String(CALL)}`
			? ATTACH
			: null;
	}

	function isLocalObject(expression: TSESTree.Expression, frame: Frame | null): boolean {
		const resolved = resolve(expression, [], frame, 0);
		if (resolved === MISSING) return false;
		if (resolved) {
			if (isClass(resolved.node)) return isPath(resolved.path, NEW) && !resolved.node.superClass;
			return (
				!resolved.path.length &&
				(resolved.node.type === 'ObjectExpression' || resolved.node.type === 'ArrayExpression')
			);
		}
		// e.g. `config.actions` after `config.actions = {}`
		const member = getStaticMember(expression);
		if (!member) return false;
		return (getVariable(member.root)?.references ?? []).some(({ identifier }) => {
			const assignment = getAssignment(identifier as TSESTree.Identifier);
			return (
				assignment != null &&
				isPath(assignment.keys, ...member.keys) &&
				['ObjectExpression', 'ArrayExpression'].includes(
					getInnermostExpression(assignment.node.right).type
				)
			);
		});
	}

	function isDefaultUsed(
		pattern: TSESTree.AssignmentPattern,
		use: { callable: Callable; call: Call } | null,
		frame: Frame | null
	): boolean | null {
		const value = getPatternValue(pattern, use, frame, 0);
		return value && isMissing(value, 0);
	}

	function hasProperty(
		expression: TSESTree.Expression,
		name: string,
		frame: Frame | null,
		depth = 0
	): boolean {
		if (depth > MAX_RESOLVE_DEPTH) return false;
		const node = getInnermostExpression(expression);
		if (node.type === 'Identifier') {
			const variable = getVariable(node);
			if (variable && !isReassigned(variable)) {
				if (isPropertyDeleted(variable, name)) return false;
				if (isPropertyAssignedBefore(variable, name, node)) return true;
			}
		}
		const resolved = resolve(node, [], frame, 0);
		if (!resolved || resolved === MISSING) return false;
		if (isClass(resolved.node) && isPath(resolved.path, NEW)) {
			return resolved.node.body.body.some(
				(e) => e.type === 'PropertyDefinition' && !e.static && getPropertyName(e) === name
			);
		}
		return (
			!resolved.path.length &&
			resolved.node.type === 'ObjectExpression' &&
			resolved.node.properties.some((property) =>
				property.type === 'SpreadElement'
					? hasProperty(property.argument, name, resolved.frame, depth + 1)
					: getPropertyName(property) === name
			)
		);
	}

	function getLengthOfElements(
		elements: TSESTree.ArrayExpression['elements'],
		frame: Frame | null,
		depth = 0
	): number | null {
		let length = 0;
		for (const element of elements) {
			const added =
				element?.type === 'SpreadElement' ? getLength(element.argument, frame, depth) : 1;
			if (added == null) return null;
			length += added;
		}
		return length;
	}

	/** Gets the length of the array. Returns null if it is unknown, or if it can change. */
	function getLength(
		expression: TSESTree.Expression,
		frame: Frame | null,
		depth: number
	): number | null {
		if (depth > MAX_RESOLVE_DEPTH) return null;
		const node = getInnermostExpression(expression);
		switch (node.type) {
			case 'ArrayExpression':
				return getLengthOfElements(node.elements, frame, depth + 1);
			case 'Identifier': {
				const variable = getVariable(node);
				const def = variable && getDefinition(variable);
				if (!def || isReassigned(variable) || !variable.references.every(keepsLength)) return null;
				if (def.type === 'Parameter') {
					const use = findFrame(frame, def.node as Callable);
					const index = (use?.callable.params as TSESTree.Node[] | undefined)?.findIndex(
						(param) => param.type === 'RestElement' && param.argument === def.name
					);
					if (!use || index == null || index < 0) return null;
					const { args, isBind } = getInvocation(use.call, use.parent, depth + 1);
					const length = isBind ? null : getLengthOfElements(args, use.parent, depth + 1);
					return length == null ? null : Math.max(0, length - index);
				}
				return def.type === 'Variable' && def.node.id === def.name && def.node.init
					? getLength(def.node.init, frame, depth + 1)
					: null;
			}
			case 'CallExpression': {
				const callee = getInnermostExpression(node.callee);
				if (getFunctionName(callee, frame, depth + 1) === 'Array.from') {
					const [items] = node.arguments;
					return items && items.type !== 'SpreadElement'
						? getLength(items, frame, depth + 1)
						: null;
				}
				return callee.type === 'MemberExpression' && getPropertyName(callee) === 'map'
					? getLength(callee.object, frame, depth + 1)
					: null;
			}
			default:
				return null;
		}
	}
}

/** Gets the definition with the value of the variable. TypeScript also has overload signatures. */
function getDefinition(variable: Variable): Variable['defs'][number] | undefined {
	return (
		variable.defs.find((def) => def.type === 'FunctionName' && isFunction(def.node)) ??
		variable.defs[0]
	);
}

/**
 * Checks whether the variable gets a value elsewhere than in its declaration.
 * It is unknown which value such a variable has.
 * @param assigned the assigned identifier to ignore, if it is the only one that sets the variable
 */
export function isReassigned(variable: Variable, assigned?: TSESTree.Node): boolean {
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

/**
 * Checks whether an assignment sets the value at the path of the object in the variable.
 * @param origin the assignment to ignore
 */
export function isPropertyAssigned(
	variable: Variable,
	path: readonly unknown[],
	origin?: TSESTree.Node
): boolean {
	return variable.references.some((reference) => {
		const assignment = getAssignment(reference.identifier as TSESTree.Identifier);
		return (
			assignment != null &&
			assignment.node !== origin &&
			assignment.keys.every((key, index) => key === path[index])
		);
	});
}

/** Checks whether an assignment has certainly set the property when the given node is evaluated. */
function isPropertyAssignedBefore(variable: Variable, name: string, node: AnyNode): boolean {
	const declaration = variable.defs[0]?.node.parent;
	const block =
		declaration?.parent?.type === 'ExportNamedDeclaration'
			? declaration.parent.parent
			: declaration?.parent;
	return variable.references.some((reference) => {
		const assignment = getAssignment(reference.identifier as TSESTree.Identifier);
		if (!assignment || !isPath(assignment.keys, name) || assignment.node.operator !== '=') {
			return false;
		}
		// Other statements, e.g. `if`, do not always run it.
		const statement = assignment.node.parent;
		if (statement.type !== 'ExpressionStatement' || statement.parent !== block) return false;
		for (let current: AnyNode | null = node; current; current = current.parent as AnyNode | null) {
			if (isFunction(current)) return false;
			if (current === block) return statement.range[1] <= node.range[0];
		}
		// The template is evaluated after the script.
		return true;
	});
}

function isPropertyDeleted(variable: Variable, name: string): boolean {
	return variable.references.some(({ identifier }) => {
		const parent = identifier.parent as AnyNode;
		return (
			parent.type === 'MemberExpression' &&
			parent.parent.type === 'UnaryExpression' &&
			parent.parent.operator === 'delete' &&
			[name, null].includes(getPropertyName(parent))
		);
	});
}

/** Gets the assignment to a property of the object in the variable, e.g. `object.a.b = value`. */
function getAssignment(
	identifier: TSESTree.Identifier
): { node: TSESTree.AssignmentExpression; keys: string[] } | null {
	const keys: string[] = [];
	let current: TSESTree.Node = identifier;
	while (current.parent?.type === 'MemberExpression' && current.parent.object === current) {
		current = current.parent;
		const name = getPropertyName(current as TSESTree.MemberExpression);
		if (name == null) return null;
		keys.push(name);
	}
	const { parent } = current;
	return keys.length && parent?.type === 'AssignmentExpression' && parent.left === current
		? { node: parent, keys }
		: null;
}

/** Gets the variable and the keys of an expression such as `object.a.b`. */
export function getStaticMember(
	expression: TSESTree.Expression
): { root: TSESTree.Identifier; keys: string[] } | null {
	const node = getInnermostExpression(expression);
	if (node.type === 'Identifier') return { root: node, keys: [] };
	if (node.type !== 'MemberExpression') return null;
	const name = getPropertyName(node);
	const member = name == null ? null : getStaticMember(node.object);
	return member && { root: member.root, keys: [...member.keys, name!] };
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

const PATTERN_PARENTS = new Set<string>([
	'Property',
	'ObjectPattern',
	'ArrayPattern',
	'AssignmentPattern',
	'TSParameterProperty'
]);

/** Gets the patterns and properties from the root pattern to the given node. */
export function getPatternChain(node: TSESTree.Node): TSESTree.Node[] {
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

/** Finds the call that passed the checked function to the given function. */
export function findFrame(frame: Frame | null, callable: Callable): Frame | null {
	for (let current = frame; current; current = current.parent) {
		if (current.callable === callable) return current;
	}
	return null;
}

/** Enters the function with the arguments of the call. Returns null if there are too many calls. */
export function pushFrame(parent: Frame | null, callable: Callable, call: Call): Frame | null {
	const depth = parent ? parent.depth + 1 : 0;
	if (depth > MAX_FRAME_DEPTH) return null;
	const id = `${parent?.id ?? ''}/${call.range[0]}-${call.range[1]}:${callable.range[0]}`;
	return { callable, call, parent, depth, id };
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

export function isClass(node: AnyNode): node is ClassNode {
	return node.type === 'ClassDeclaration' || node.type === 'ClassExpression';
}

export function isFunction(node: AnyNode): node is FunctionNode {
	return (
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression' ||
		node.type === 'ArrowFunctionExpression'
	);
}

/** Removes the type assertions around the given expression. */
export function getInnermostExpression(node: TSESTree.Expression): TSESTree.Expression {
	let current = node;
	while (
		current.type === 'TSAsExpression' ||
		current.type === 'TSNonNullExpression' ||
		current.type === 'TSSatisfiesExpression' ||
		current.type === 'TSTypeAssertion' ||
		current.type === 'TSInstantiationExpression' ||
		current.type === 'ChainExpression'
	) {
		current = current.expression;
	}
	return current;
}
