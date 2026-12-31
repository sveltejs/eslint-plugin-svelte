import type { TSESTree } from '@typescript-eslint/types';
import type { Reference, Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import type { RuleContext } from '../types.js';
import {
	findAttribute,
	findBindDirective,
	findShorthandAttribute,
	findVariable,
	getScope
} from '../utils/ast-utils.js';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';

// Writable derived were introduced in Svelte 5.25.0
const shouldRun = semver.satisfies(SVELTE_VERSION, '>=5.25.0');

type ValidFunctionType = TSESTree.FunctionExpression | TSESTree.ArrowFunctionExpression;
type ValidFunction = ValidFunctionType & {
	body: TSESTree.BlockStatement;
};

type ValidAssignmentExpression = TSESTree.AssignmentExpression & {
	operator: '=';
	left: TSESTree.Identifier;
};

type ValidExpressionStatement = TSESTree.ExpressionStatement & {
	expression: ValidAssignmentExpression;
};

function isValidFunctionArgument(argument: TSESTree.Node): argument is ValidFunction {
	if (
		(argument.type !== 'FunctionExpression' && argument.type !== 'ArrowFunctionExpression') ||
		argument.params.length !== 0 ||
		// `$derived(await f())` needs experimental async.
		argument.async ||
		argument.generator
	) {
		return false;
	}

	if (argument.body.type !== 'BlockStatement') {
		return false;
	}

	return argument.body.body.length === 1;
}

function isValidAssignment(statement: TSESTree.Statement): statement is ValidExpressionStatement {
	if (statement.type !== 'ExpressionStatement') return false;

	const { expression } = statement;
	return (
		expression.type === 'AssignmentExpression' &&
		expression.operator === '=' &&
		expression.left.type === 'Identifier'
	);
}

type AnyNode = TSESTree.Node | AST.SvelteNode;

// `$state` is deeply reactive, but `$derived` is not. So the rule reports a variable only when nothing can
// change its object: `isOnlyRead()` follows every use of the object and of the values that may share a part
// of it, until a use that only reads. The tables list these uses, and any other use counts as a change.
// The object is assumed to be data, so its methods are the built-in ones.

/** Parents that only read the value. */
const READ_PARENTS = new Set(
	(
		'DoWhileStatement ExpressionStatement ForStatement IfStatement SwitchCase SwitchStatement ' +
		'WhileStatement TSQualifiedName TSTypePredicate TSTypeQuery SvelteDebugTag SvelteElement SvelteIfBlock SvelteKeyBlock ' +
		'SvelteMemberExpressionName SvelteSpecialDirective'
	).split(' ')
);

/** Parents whose value is or has the value. */
const SHARE_PARENTS = new Set(
	(
		'ArrayExpression AwaitExpression ChainExpression ' +
		'TSAsExpression TSNonNullExpression TSSatisfiesExpression TSTypeAssertion'
	).split(' ')
);

/** Methods whose result shares nothing with the object. */
const READ_METHODS = new Set(
	(
		'every findIndex findLastIndex forEach has includes indexOf join lastIndexOf some ' +
		'charAt endsWith localeCompare match padEnd padStart repeat replace replaceAll split startsWith ' +
		'substring toFixed toLocaleLowerCase toLocaleUpperCase toLowerCase toUpperCase trim trimEnd trimStart ' +
		'getTime toISOString toLocaleDateString toLocaleString toLocaleTimeString toString'
	).split(' ')
);

/** Methods that return a new array with the same elements or with the results of the callback. */
const COPY_METHODS = new Set(
	'concat filter flat flatMap map slice toReversed toSorted toSpliced with'.split(' ')
);

/** Methods that return an element, an iterator of elements or a result of the callback. */
const ELEMENT_METHODS = new Set(
	'at entries find findLast get keys reduce reduceRight values'.split(' ')
);

const METHODS = new Set([...READ_METHODS, ...COPY_METHODS, ...ELEMENT_METHODS]);

/** Methods that call the first argument with parts of the object. */
const CALLBACK_METHODS = new Set(
	(
		'every filter find findIndex findLast findLastIndex flatMap forEach map reduce reduceRight some ' +
		'sort toSorted'
	).split(' ')
);

/** Expressions that always make a primitive. Regular expressions are the exception, but nobody syncs them. */
const PRIMITIVES = new Set(
	'BinaryExpression Literal TemplateLiteral UnaryExpression UpdateExpression'.split(' ')
);

/** Bindings of the DOM that set a primitive. `value` is one only for some elements. */
const PRIMITIVE_BINDINGS = new Set(
	(
		'checked clientHeight clientWidth currentTime devicePixelRatio duration ended focused indeterminate ' +
		'innerHTML innerHeight innerText innerWidth muted naturalHeight naturalWidth offsetHeight offsetWidth ' +
		'online open outerHeight outerWidth paused playbackRate readyState scrollX scrollY seeking textContent ' +
		'videoHeight videoWidth visibilityState volume'
	).split(' ')
);

/** Global functions that return a primitive and only read their arguments. */
const PRIMITIVE_FUNCTIONS = (
	'Array.isArray Boolean JSON.stringify Math.abs Math.ceil Math.floor Math.max Math.min Math.round ' +
	'Math.trunc Number Number.isInteger Number.isNaN String encodeURIComponent isNaN parseFloat parseInt'
).split(' ');

/** Global functions that only read their arguments. */
const READ_FUNCTIONS = new Set([
	...PRIMITIVE_FUNCTIONS,
	...(
		'$inspect $state.snapshot Date Object.keys URLSearchParams console.debug console.error console.info ' +
		'console.log console.warn localStorage.setItem sessionStorage.setItem structuredClone'
	).split(' ')
]);

/** Global functions whose result shares the first argument. */
const SHARE_FUNCTIONS = new Set(
	'$derived $state $state.raw Array.from Map Object.entries Object.values Set'.split(' ')
);

function isCallOf(node: TSESTree.Node | null, name: string): boolean {
	return (
		node?.type === 'CallExpression' &&
		node.callee.type === 'Identifier' &&
		node.callee.name === name
	);
}

/** Returns the name of a global function or a rune, e.g. `JSON.stringify`. */
function getGlobalName(context: RuleContext, callee: TSESTree.Node): string {
	const root = callee.type === 'MemberExpression' ? callee.object : callee;
	if (root.type !== 'Identifier' || (findVariable(context, root)?.defs.length ?? 0) > 0) return '';
	return callee.type === 'MemberExpression'
		? `${root.name}.${getPropertyName(callee) ?? ''}`
		: root.name;
}

/** Returns `method` for `a.method`. */
function getMethodName(callee: TSESTree.Node): string {
	return (callee.type === 'MemberExpression' && getPropertyName(callee)) || '';
}

/** Checks whether the element is a part of the DOM that only reads its attributes. */
function isPlainElement(
	element: AST.SvelteNode
): element is AST.SvelteHTMLElement | AST.SvelteSpecialElement {
	return (
		element.type === 'SvelteElement' &&
		element.kind !== 'component' &&
		/^(?:svelte:(?:body|document|window)|(?!slot$)[^-:]+)$/u.test(element.name.name) &&
		!findAttribute(element, 'is')
	);
}

/** Checks whether nobody but the element gets the value of the attribute. */
function isAttributeOnlyRead(
	attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteSpreadAttribute
): boolean {
	const element = attribute.parent.parent;
	const name = attribute.type === 'SvelteSpreadAttribute' ? 'value' : attribute.key.name;
	// e.g. `label="User: {v.name}"`, which is a string
	if (attribute.type === 'SvelteAttribute' && attribute.value.length > 1) return true;
	if (!isPlainElement(element)) {
		// e.g. `<Child --color={v} />` sets a CSS property.
		return (
			element.type === 'SvelteElement' && element.kind === 'component' && name.startsWith('--')
		);
	}
	// `bind:group` and `bind:value` of `<select>` give `value` to another variable.
	return (
		name !== 'value' ||
		(element.name.name !== 'option' && !findBindDirective(element.startTag, 'group'))
	);
}

/** Checks whether the binding sets a primitive, e.g. `bind:checked={v}`. */
function isPrimitiveBinding(binding: AST.SvelteBindingDirective): boolean {
	const element = binding.parent.parent;
	const name = binding.key.name.name;
	return (
		isPlainElement(element) &&
		(PRIMITIVE_BINDINGS.has(name) ||
			(name === 'value' && /^(?:input|textarea)$/u.test(element.name.name)))
	);
}

/** Checks whether the function is an event handler of the DOM. Nobody uses what it returns. */
function isEventHandler(fn: AnyNode): boolean {
	const parent = fn.parent as AnyNode;
	const attribute = parent.type === 'SvelteMustacheTag' ? parent.parent : parent;
	return (
		((attribute.type === 'SvelteAttribute' && attribute.key.name.startsWith('on')) ||
			(attribute.type === 'SvelteDirective' && attribute.kind === 'EventHandler')) &&
		isPlainElement(attribute.parent.parent)
	);
}

/** Removes type wrappers, e.g. `a as T`. */
function unwrapTS(node: AnyNode): AnyNode {
	return node.type.startsWith('TS') && 'expression' in node
		? unwrapTS(node.expression as AnyNode)
		: node;
}

/**
 * Returns the node that writes the variable, e.g. `v = 1`, `v++`, `[v] = a` or `bind:value={v}`.
 * `isWrite()` alone misses some targets with type wrappers, e.g. `bind:value={v!}`.
 */
function getWrite(reference: Reference): AnyNode | null {
	let node = reference.identifier as AnyNode;
	let parent = node.parent as AnyNode;
	while (unwrapTS(parent) !== parent) {
		node = parent;
		parent = node.parent as AnyNode;
	}
	const isWrite =
		reference.isWrite() ||
		/^(?:ArrayPattern|RestElement|UpdateExpression)$/u.test(parent.type) ||
		(/^(?:Assignment|For)/u.test(parent.type) && 'left' in parent && parent.left === node) ||
		(parent.type === 'Property' &&
			parent.parent.type === 'ObjectPattern' &&
			parent.value === node) ||
		(parent.type === 'SvelteDirective' && parent.kind === 'Binding');
	return isWrite && !reference.init ? parent : null;
}

/** Checks whether the variable keeps its first value, which is not a default like `b` in `{ a = b }`. */
function isConstant(variable: Variable): boolean {
	return variable.references.every(
		(reference) => !getWrite(reference) && reference.writeExpr?.parent?.type !== 'AssignmentPattern'
	);
}

/** Creates a function that checks whether the object of the variable is only read. */
function createReadChecker(context: RuleContext): (variable: Variable) => boolean {
	// The callbacks of built-in methods whose parameters are being checked. They may return parts of their
	// parameters, because the result of the method is checked, too.
	let callbacks: ReadonlySet<AnyNode> = new Set();
	// The variables that have the object or a part of it, with the callbacks that may return them.
	const reached = new Map<Variable, ReadonlySet<AnyNode>>();
	// The variables that must be reached at the end, because the checks relied on it.
	const expected = new Set<Variable>();

	/** Checks whether the expression or the binding always makes a primitive. */
	function isPrimitive(wrapped: AnyNode): boolean {
		const node = unwrapTS(wrapped);
		switch (node.type) {
			case 'Identifier':
				return getGlobalName(context, node) === 'undefined';
			case 'ConditionalExpression':
				return isPrimitive(node.consequent) && isPrimitive(node.alternate);
			case 'LogicalExpression':
				// `a && b` is `a` only when `a` is falsy.
				return (node.operator === '&&' || isPrimitive(node.left)) && isPrimitive(node.right);
			case 'AssignmentExpression':
				// e.g. `a += b`. But the result of `a ||= b` may be the old value.
				return node.operator === '='
					? isPrimitive(node.right)
					: !/^(?:\|\||&&|\?\?)=$/u.test(node.operator);
			case 'CallExpression':
				return PRIMITIVE_FUNCTIONS.includes(getGlobalName(context, node.callee));
			case 'SvelteDirective':
				return node.kind === 'Binding' && isPrimitiveBinding(node);
			default:
				return PRIMITIVES.has(node.type);
		}
	}

	/** Checks whether the expression is a variable that only ever has the object or a part of it. */
	function hasPart(node: TSESTree.Node): boolean {
		const variable = node.type === 'Identifier' ? findVariable(context, node) : null;
		const [root] = reached.keys();
		if (!variable || (variable !== root && !isConstant(variable))) return false;
		expected.add(variable);
		return true;
	}

	/**
	 * Checks whether the object literal is data, e.g. `{ ...v, a }`. It must not have getters or own methods
	 * that look like built-in ones, e.g. `{ ...helper, v }` or `{ map: helper, v }`.
	 */
	function isPlainObject(object: TSESTree.ObjectExpression, member?: TSESTree.Node): boolean {
		return object.properties.every((property) => {
			if (property.type === 'SpreadElement') {
				return !member || property === member || hasPart(property.argument);
			}
			const name = getPropertyName(property) ?? '';
			return (
				property.kind === 'init' &&
				name !== '__proto__' &&
				// Data can't be called, e.g. `{ filter: 'all' }`.
				(isPrimitive(property.value) ||
					/^(?:Array|Object)Expression$/u.test(unwrapTS(property.value).type) ||
					!(METHODS.has(name) || name === 'toJSON' || name === 'valueOf'))
			);
		});
	}

	function withCallbacks(active: ReadonlySet<AnyNode>, check: () => boolean): boolean {
		const outer = callbacks;
		callbacks = active;
		const result = check();
		callbacks = outer;
		return result;
	}

	function isVariableOnlyRead(variable: Variable): boolean {
		// Check it again if it is reached from outside of a callback, too.
		const known = reached.get(variable);
		const active = known ? new Set([...known].filter((fn) => callbacks.has(fn))) : callbacks;
		if (known?.size === active.size) return true;
		reached.set(variable, active);
		const [def] = variable.defs;
		return (
			variable.defs.length === 1 &&
			// e.g. `export const a = v`
			!def.parent?.parent?.type.startsWith('Export') &&
			// e.g. `prop = v`. A custom element gives its props to others.
			!(def.type === 'Variable' && isCallOf(def.node.init, '$props')) &&
			withCallbacks(active, () =>
				variable.references.every((reference) => {
					if (reference.init) return true;
					// e.g. `$a`, which calls the methods of the store `a`
					if (reference.identifier.name !== variable.name) return false;
					// A pattern and a loop only write. Others also have a value, e.g. `a = v = {}`.
					return (
						/Pattern|Property|^For|^Rest/u.test(getWrite(reference)?.type ?? '') ||
						isOnlyRead(reference.identifier as TSESTree.Identifier)
					);
				})
			)
		);
	}

	/** Checks the variables that get the object or a part of it, e.g. `a` in `const { a } = v`. */
	function isTargetOnlyRead(target: TSESTree.Node | null): boolean {
		switch (target?.type) {
			case undefined:
				return true;
			case 'Identifier': {
				// eslint-disable-next-line internal/prefer-find-variable-safe -- `reached` stops the recursion.
				const variable = findVariable(context, target);
				return variable?.name === target.name && isVariableOnlyRead(variable);
			}
			case 'ArrayPattern':
				return target.elements.every(isTargetOnlyRead);
			case 'ObjectPattern':
				return target.properties.every((property) =>
					isTargetOnlyRead(property.type === 'Property' ? property.value : property.argument)
				);
			case 'AssignmentPattern':
				return isTargetOnlyRead(target.left);
			case 'RestElement':
				return isTargetOnlyRead(target.argument);
			default:
				// e.g. `a.b = v`
				return false;
		}
	}

	/** Checks whether the expression is a new array, e.g. `[...v]` or `copy` for `const copy = [...v]`. */
	function isCopy(node: TSESTree.Node): boolean {
		let array = unwrapTS(node);
		const variable = array.type === 'Identifier' ? findVariable(context, array) : null;
		const def = variable && isConstant(variable) ? variable.defs[0] : null;
		if (def?.type === 'Variable' && def.node.id.type === 'Identifier' && def.node.init) {
			array = unwrapTS(def.node.init);
		}
		if (array.type === 'CallExpression' && getGlobalName(context, array.callee) === '$derived') {
			array = unwrapTS(array.arguments[0]);
		}
		if (array.type !== 'CallExpression') return array.type === 'ArrayExpression';
		const name = getMethodName(array.callee);
		return (
			COPY_METHODS.has(name) ||
			// They return the same array, which is a copy when we get here.
			/^(?:reverse|sort)$/u.test(name) ||
			/^(?:Array|Object)\./u.test(getGlobalName(context, array.callee))
		);
	}

	/** Checks `v.method(...)`. */
	function isMethodCallOnlyRead(call: TSESTree.CallExpression, member: TSESTree.MemberExpression) {
		const name = getMethodName(member);
		// e.g. `[...v].sort()`, which only changes the copy
		if (!METHODS.has(name) && !(/^(?:reverse|sort)$/u.test(name) && isCopy(member.object)))
			return false;
		const [callback] = call.arguments;
		if (CALLBACK_METHODS.has(name) && callback) {
			if (callback.type !== 'ArrowFunctionExpression') {
				// e.g. `v.filter(Boolean)`
				if (!READ_FUNCTIONS.has(getGlobalName(context, callback))) return false;
			} else {
				const active = new Set([...callbacks, callback]);
				if (!withCallbacks(active, () => callback.params.every(isTargetOnlyRead))) return false;
			}
		}
		return READ_METHODS.has(name) || isOnlyRead(call);
	}

	/** Checks `fn(v)` and `new Fn(v)`. */
	function isArgumentOnlyRead(call: TSESTree.CallExpression | TSESTree.NewExpression): boolean {
		const name = getGlobalName(context, call.callee);
		if (SHARE_FUNCTIONS.has(name)) return call.arguments.length === 1 && isOnlyRead(call);
		return (
			// e.g. `a.localeCompare(v)`
			getMethodName(call.callee) === 'localeCompare' ||
			(READ_FUNCTIONS.has(name) &&
				// e.g. `$inspect(v).with(callback)`
				(name !== '$inspect' || call.parent.type !== 'MemberExpression') &&
				// The replacer of `JSON.stringify()` gets parts of the object.
				(name !== 'JSON.stringify' || call.arguments.length < 2 || isPrimitive(call.arguments[1])))
		);
	}

	/** Checks `{ ...v }` and `{ a: v }`. */
	function isMemberOnlyRead(member: TSESTree.SpreadElement | TSESTree.Property): boolean {
		const object = member.parent as TSESTree.Node;
		return (
			object.type === 'ObjectExpression' && isPlainObject(object, member) && isOnlyRead(object)
		);
	}

	/** Checks a value that is returned by a function. */
	function isReturnOnlyRead(node: AnyNode): boolean {
		let fn = node;
		while (!fn.type.includes('Function')) {
			if (!fn.parent) return false;
			fn = fn.parent;
		}
		if (callbacks.has(fn) || isEventHandler(fn)) return true;
		const call = fn.parent as AnyNode;
		return (
			call.type === 'CallExpression' &&
			call.arguments[0] === fn &&
			getGlobalName(context, call.callee) === '$derived.by' &&
			isOnlyRead(call)
		);
	}

	/** Checks how the parent uses a value that has the object or a part of it. */
	function isOnlyRead(node: TSESTree.Node): boolean {
		const parent = node.parent as AnyNode;
		if (READ_PARENTS.has(parent.type)) return true;
		if (SHARE_PARENTS.has(parent.type)) return isOnlyRead(parent as TSESTree.Node);
		switch (parent.type) {
			case 'ForInStatement':
				return parent.right === node;
			case 'BinaryExpression':
				// `v instanceof C` may call a method of `C`.
				return parent.operator !== 'instanceof';
			case 'UnaryExpression':
				return parent.operator !== 'delete';
			case 'UpdateExpression':
				return unwrapTS(node).type === 'Identifier';
			case 'TemplateLiteral':
				return parent.parent.type !== 'TaggedTemplateExpression';

			case 'ConditionalExpression':
				return parent.test === node || isOnlyRead(parent);
			case 'LogicalExpression':
				return (parent.operator === '&&' && parent.left === node) || isOnlyRead(parent);
			case 'SpreadElement':
				if (parent.parent.type === 'ArrayExpression') return isOnlyRead(parent.parent);
				// e.g. `Math.max(...v)`
				if (parent.parent.type === 'CallExpression') {
					return getGlobalName(context, parent.parent.callee).startsWith('Math.');
				}
				return isMemberOnlyRead(parent);
			case 'Property':
				// e.g. `{ [v]: a }`
				return parent.value !== node || isMemberOnlyRead(parent);
			case 'MemberExpression':
				// e.g. `a[v]`
				if (parent.object !== node) return true;
				return parent.parent.type === 'CallExpression' && parent.parent.callee === parent
					? isMethodCallOnlyRead(parent.parent, parent)
					: isOnlyRead(parent);
			case 'CallExpression':
			case 'NewExpression':
				return parent.callee !== node && isArgumentOnlyRead(parent);
			case 'ArrowFunctionExpression':
			case 'ReturnStatement':
				return isReturnOnlyRead(parent);

			// Variables get the value.
			case 'AssignmentExpression':
				// e.g. `v ??= x`. The result may be the old value.
				if (parent.left === node) {
					return (
						unwrapTS(node).type === 'Identifier' && (isPrimitive(parent) || isOnlyRead(parent))
					);
				}
				return isPrimitive(parent) || (isTargetOnlyRead(parent.left) && isOnlyRead(parent));
			case 'AssignmentPattern':
				// e.g. `{ a = v }`. The target also becomes a property in `constructor(private a = v)`.
				return (
					parent.right === node &&
					parent.parent.type !== 'TSParameterProperty' &&
					isTargetOnlyRead(parent.left)
				);
			case 'VariableDeclarator':
				return isTargetOnlyRead(parent.id);
			case 'ForOfStatement':
				return (
					parent.right === node &&
					parent.left.type === 'VariableDeclaration' &&
					isTargetOnlyRead(parent.left.declarations[0].id)
				);
			case 'SvelteEachBlock':
				return parent.expression !== node || isTargetOnlyRead(parent.context);
			case 'SvelteAwaitBlock':
				return isTargetOnlyRead(parent.then?.value ?? null);

			// The template
			case 'SvelteMustacheTag': {
				const owner = parent.parent;
				if (owner.type === 'SvelteAttribute') return isAttributeOnlyRead(owner);
				// The value of `<option>{v}</option>` is `v`.
				return (
					owner.type !== 'SvelteElement' ||
					owner.kind !== 'html' ||
					owner.name.name !== 'option' ||
					owner.children.length > 1 ||
					(findAttribute(owner, 'value') ?? findShorthandAttribute(owner, 'value')) != null
				);
			}
			case 'SvelteShorthandAttribute':
			case 'SvelteSpreadAttribute':
				return isAttributeOnlyRead(parent);
			case 'SvelteDirectiveKey':
				// e.g. `<div style:color>`
				return parent.parent.type === 'SvelteStyleDirective';
			case 'SvelteDirective':
				return (
					parent.kind === 'Class' ||
					(parent.kind === 'Binding' &&
						unwrapTS(node).type === 'Identifier' &&
						isPlainElement(parent.parent.parent))
				);
			default:
				// e.g. `v.a = 1`, `[v.a] = x` or `use:action={v}`
				return false;
		}
	}

	return (variable) => {
		reached.clear();
		expected.clear();
		// The values after the declaration. An update such as `v++` is a value, too.
		const values = variable.references.flatMap((reference) => {
			const write = getWrite(reference);
			if (!write) return [];
			return write.type === 'AssignmentExpression' && !isPrimitive(write) ? write.right : write;
		});
		return (
			values.every(isPrimitive) ||
			// e.g. `v = { get a() { ... } }`
			(values.every((value) => value.type !== 'ObjectExpression' || isPlainObject(value)) &&
				isVariableOnlyRead(variable) &&
				[...expected].every((item) => reached.has(item)))
		);
	};
}

export default createRule('prefer-writable-derived', {
	meta: {
		docs: {
			description: 'Prefer using writable $derived instead of $state and $effect',
			category: 'Best Practices',
			recommended: true
		},
		schema: [],
		messages: {
			unexpected: 'Prefer using writable $derived instead of $state and $effect',
			suggestRewrite: 'Rewrite $state and $effect to $derived'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['5'],
				runes: [true, 'undetermined']
			}
		],
		hasSuggestions: true
	},
	create(context) {
		if (!shouldRun) {
			return {};
		}
		const isOnlyRead = createReadChecker(context);
		return {
			CallExpression: (node: TSESTree.CallExpression) => {
				if (
					!/^\$effect(?:\.pre)?$/u.test(getGlobalName(context, node.callee)) ||
					node.arguments.length !== 1
				) {
					return;
				}

				const argument = node.arguments[0];
				if (!isValidFunctionArgument(argument)) {
					return;
				}

				const statement = argument.body.body[0];
				if (!isValidAssignment(statement)) {
					return;
				}

				const { left, right } = statement.expression;
				const scope = getScope(context, statement);
				const reference = scope.references.find(
					(ref) => ref.identifier.type === 'Identifier' && ref.identifier.name === left.name
				);

				const variable = reference?.resolved;
				const def = variable?.defs[0];
				if (
					def?.type !== 'Variable' ||
					def.node.id.type !== 'Identifier' ||
					!def.node.init ||
					!isCallOf(def.node.init, '$state') ||
					!isOnlyRead(variable!)
				) {
					return;
				}

				const { init } = def.node;
				context.report({
					node: def.node,
					messageId: 'unexpected',
					suggest: [
						{
							messageId: 'suggestRewrite',
							fix: (fixer) => {
								const rightCode = context.sourceCode.getText(right);
								return [fixer.replaceText(init, `$derived(${rightCode})`), fixer.remove(node)];
							}
						}
					]
				});
			}
		};
	}
});
