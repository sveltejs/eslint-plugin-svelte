import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import { createRule } from '../utils/index.js';
import {
	FindVariableContext,
	findAttribute,
	findBindDirective,
	findVariable,
	getScope
} from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';
import { getPropertyName } from '@eslint-community/eslint-utils';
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

function isEffectOrEffectPre(node: TSESTree.CallExpression) {
	if (node.callee.type === 'Identifier') {
		return node.callee.name === '$effect';
	}
	if (node.callee.type === 'MemberExpression') {
		return (
			node.callee.object.type === 'Identifier' &&
			node.callee.object.name === '$effect' &&
			node.callee.property.type === 'Identifier' &&
			node.callee.property.name === 'pre'
		);
	}

	return false;
}

function isValidFunctionArgument(argument: TSESTree.Node): argument is ValidFunction {
	if (
		(argument.type !== 'FunctionExpression' && argument.type !== 'ArrowFunctionExpression') ||
		argument.params.length !== 0 ||
		// e.g. `$effect(async () => { v = await f() })`. `$derived(await f())` needs experimental async.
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

function isStateVariable(init: TSESTree.Expression | null): init is TSESTree.CallExpression {
	return (
		init?.type === 'CallExpression' &&
		init.callee.type === 'Identifier' &&
		init.callee.name === '$state'
	);
}

type AnyNode = TSESTree.Node | AST.SvelteNode;
type InlineFunction = TSESTree.FunctionExpression | TSESTree.ArrowFunctionExpression;

// `$state` makes only arrays and plain objects deeply reactive
// (https://svelte.dev/docs/svelte/$state#Deep-state), and the rule assumes that the object is data.
// So a method called on a part of the object is a built-in method. These are classified by the spec.
// The others (e.g. `push`) may change the object.

// Methods whose results don't share anything with the object.
const READ_METHODS = new Set([
	// Array.prototype
	'every',
	'findIndex',
	'findLastIndex',
	'forEach',
	'includes',
	'indexOf',
	'join',
	'keys',
	'lastIndexOf',
	'some',
	'toLocaleString',
	'toString',
	// Object.prototype
	'hasOwnProperty',
	'isPrototypeOf',
	'propertyIsEnumerable',
	// String.prototype
	'charAt',
	'charCodeAt',
	'codePointAt',
	'endsWith',
	'isWellFormed',
	'localeCompare',
	'match',
	'matchAll',
	'normalize',
	'padEnd',
	'padStart',
	'repeat',
	'replace',
	'replaceAll',
	'search',
	'split',
	'startsWith',
	'substr',
	'substring',
	'toLocaleLowerCase',
	'toLocaleUpperCase',
	'toLowerCase',
	'toUpperCase',
	'toWellFormed',
	'trim',
	'trimEnd',
	'trimStart',
	// Number.prototype
	'toExponential',
	'toFixed',
	'toPrecision',
	// Date.prototype (`$state` doesn't proxy class instances)
	'getDate',
	'getDay',
	'getFullYear',
	'getHours',
	'getMilliseconds',
	'getMinutes',
	'getMonth',
	'getSeconds',
	'getTime',
	'getTimezoneOffset',
	'getUTCDate',
	'getUTCDay',
	'getUTCFullYear',
	'getUTCHours',
	'getUTCMilliseconds',
	'getUTCMinutes',
	'getUTCMonth',
	'getUTCSeconds',
	'toDateString',
	'toISOString',
	'toJSON',
	'toLocaleDateString',
	'toLocaleTimeString',
	'toTimeString',
	'toUTCString'
]);

// Array methods that return a new array. (`concat` and `slice` of a string return a string.)
const NEW_ARRAY_METHODS = new Set([
	'concat',
	'filter',
	'flat',
	'flatMap',
	'map',
	'slice',
	'toReversed',
	'toSorted',
	'toSpliced',
	'with'
]);

// Array methods that change the array and return it.
const IN_PLACE_METHODS = new Set(['reverse', 'sort']);

// Array methods whose results share parts of the object, e.g. `v.filter(f)` or `v.slice()`.
const SHARING_METHODS = new Set([
	...NEW_ARRAY_METHODS,
	'at',
	'entries',
	'find',
	'findLast',
	'reduce',
	'reduceRight',
	'values',
	'valueOf'
]);

// The ones of `SHARING_METHODS` whose results may also have other values, e.g. arguments.
const ADDING_METHODS = new Set([
	'concat',
	'flatMap',
	'map',
	'reduce',
	'reduceRight',
	'toSpliced',
	'with'
]);

// Array methods that call the first argument with the elements.
const CALLBACK_METHODS = new Set([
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
	'some',
	'toSorted'
]);

// Array methods whose results have only what the callback returns.
const MAPPING_METHODS = new Set(['flatMap', 'map']);

// Methods in `READ_METHODS` that don't return a primitive.
const READ_OBJECT_METHODS = new Set(['keys', 'match', 'matchAll', 'split']);

// Global functions that return a new array.
const NEW_ARRAY_FUNCTIONS = new Set([
	'Array.from',
	'Array.of',
	'Object.entries',
	'Object.keys',
	'Object.values'
]);

// Global functions that ignore what the callback returns.
const CALLBACK_FUNCTIONS = new Set([
	'queueMicrotask',
	'requestAnimationFrame',
	'setInterval',
	'setTimeout'
]);

// Methods of arrays and strings that only compare their arguments.
const SEARCH_METHODS = new Set([
	'endsWith',
	'includes',
	'indexOf',
	'lastIndexOf',
	'localeCompare',
	'startsWith'
]);

// Global functions that return primitives and don't change their arguments.
const PRIMITIVE_GLOBAL_FUNCTIONS = new Set([
	'Array.isArray',
	'BigInt',
	'Boolean',
	'Date',
	'Number',
	'Number.isFinite',
	'Number.isInteger',
	'Number.isNaN',
	'Number.isSafeInteger',
	'Number.parseFloat',
	'Number.parseInt',
	'Object.hasOwn',
	'Object.is',
	'Object.isExtensible',
	'Object.isFrozen',
	'Object.isSealed',
	'String',
	'decodeURI',
	'decodeURIComponent',
	'encodeURI',
	'encodeURIComponent',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt'
]);

// Global functions that don't change their arguments and return something not shared with them.
const READ_GLOBAL_FUNCTIONS = new Set([
	...PRIMITIVE_GLOBAL_FUNCTIONS,
	'$state.snapshot',
	'JSON.parse',
	'Object.getOwnPropertyNames',
	'Object.keys',
	'structuredClone'
]);

// Global objects whose methods don't change their arguments and don't return them.
const READ_GLOBAL_OBJECTS = new Set(['Math', 'console', 'localStorage', 'sessionStorage']);

// Global functions (and runes) whose results share their arguments.
const SHARING_GLOBAL_FUNCTIONS = new Set([
	'$derived',
	'$state',
	'$state.eager',
	'$state.raw',
	'Array.of',
	'Object.entries',
	'Object.values'
]);

// Global classes that only read the arguments of the constructor.
const READ_CONSTRUCTORS = new Set(['Date', 'URL', 'URLSearchParams']);

// Bindings of native elements that write only primitives. `value` of `<select>` is not one of them.
const PRIMITIVE_BINDINGS = new Set([
	'checked',
	'indeterminate',
	'innerHTML',
	'innerText',
	'open',
	'textContent',
	'value'
]);

// Special elements that add event handlers to native objects.
const EVENT_TARGETS = new Set([
	'svelte:body',
	'svelte:document',
	'svelte:element',
	'svelte:window'
]);

const TS_WRAPPERS = new Set([
	'TSAsExpression',
	'TSInstantiationExpression',
	'TSNonNullExpression',
	'TSSatisfiesExpression',
	'TSTypeAssertion'
]);

/** Checks whether the variable is defined by `{#each}` or `{:then}`. */
function isBlockVariable(def: Variable['defs'][number]): boolean {
	const type: string = def.node.type;
	return type === 'SvelteEachBlock' || type === 'SvelteAwaitThenBlock';
}

/** Removes TS wrappers like `x as T`. */
function unwrapTS(node: TSESTree.Node): TSESTree.Node {
	let result = node;
	while (TS_WRAPPERS.has(result.type)) {
		result = (result as TSESTree.TSAsExpression).expression;
	}
	return result;
}

/** Returns the outermost TS wrapper of the node, e.g. `x as T` for `x`. */
function wrapTS(node: TSESTree.Node): TSESTree.Node {
	let result = node;
	while (result.parent && TS_WRAPPERS.has(result.parent.type)) result = result.parent;
	return result;
}

function isInlineFunction(node: AnyNode | null | undefined): node is InlineFunction {
	return node?.type === 'FunctionExpression' || node?.type === 'ArrowFunctionExpression';
}

function getCalleeName(callee: TSESTree.Node): string | null {
	if (callee.type === 'Identifier') return callee.name;
	if (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'Identifier' &&
		callee.property.type === 'Identifier'
	) {
		return `${callee.object.name}.${callee.property.name}`;
	}
	return null;
}

/** Checks whether the parent writes to the node, e.g. `a.b` in `a.b = 1` or `[a.b] = x`. */
function isWriteTarget(node: TSESTree.Node, parent: AnyNode): boolean {
	switch (parent.type) {
		case 'AssignmentExpression':
		case 'AssignmentPattern':
		case 'ForInStatement':
		case 'ForOfStatement':
			return parent.left === node;
		case 'ArrayPattern':
		case 'RestElement':
		case 'UpdateExpression':
			return true;
		case 'Property':
			return parent.parent?.type === 'ObjectPattern' && parent.value === node;
		case 'UnaryExpression':
			return parent.operator === 'delete';
		case 'SvelteDirective':
			return parent.kind === 'Binding';
		default:
			return false;
	}
}

/** Returns the outermost pattern that has the given pattern, e.g. `{ a = 1 }` for `a`. */
function getRootPattern(pattern: TSESTree.Node): TSESTree.Node {
	let node = pattern;
	while (
		node.parent?.type === 'Property' ||
		node.parent?.type === 'ObjectPattern' ||
		node.parent?.type === 'ArrayPattern' ||
		node.parent?.type === 'AssignmentPattern' ||
		node.parent?.type === 'RestElement'
	) {
		node = node.parent;
	}
	return node;
}

/** Checks whether the pattern is in the destructuring of `$props()`. */
function isPropsPattern(pattern: TSESTree.Node): boolean {
	const root = getRootPattern(pattern);
	const declarator = root.parent;
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== root || !declarator.init) {
		return false;
	}
	const init = unwrapTS(declarator.init);
	return (
		init.type === 'CallExpression' &&
		init.callee.type === 'Identifier' &&
		init.callee.name === '$props'
	);
}

/** Checks whether the variable is exported with its declaration, e.g. `export let a`. */
function isExported(def: Variable['defs'][number]): boolean {
	return (
		def.node.parent?.type === 'ExportNamedDeclaration' ||
		def.node.parent?.parent?.type === 'ExportNamedDeclaration'
	);
}

/**
 * Returns the expression whose value or part the variable has, e.g. `v` for `a` in
 * `const { a } = v`, `{#each v as a}`, `for (const a of v)` or `v.filter((a) => ...)`.
 */
function getSource(def: Variable['defs'][number]): TSESTree.Node | null {
	let node: TSESTree.Node = def.name;
	const root = getRootPattern(node);
	for (; node !== root; node = node.parent!) {
		// e.g. `const { a = x } = v`. It may be `x`.
		if (node.type === 'AssignmentPattern') return null;
	}
	if (root.type === 'AssignmentPattern') return null;
	const parent = root.parent as AnyNode | null;
	if (parent?.type === 'VariableDeclarator') {
		const statement = parent.parent.parent;
		return statement?.type === 'ForOfStatement' && statement.left === parent.parent
			? statement.right
			: parent.init;
	}
	if (parent?.type === 'SvelteEachBlock') {
		return parent.context === root ? parent.expression : null;
	}
	if (!isInlineFunction(parent)) return null;
	const argument = wrapTS(parent);
	const call = argument.parent;
	if (call?.type !== 'CallExpression' || call.arguments[0] !== argument) return null;
	const callee = unwrapTS(call.callee);
	if (callee.type !== 'MemberExpression') return null;
	const method = getPropertyName(callee) ?? '';
	// The accumulator of `reduce()` may have other values.
	return method === 'sort' || (CALLBACK_METHODS.has(method) && !method.startsWith('reduce'))
		? callee.object
		: null;
}

/** Returns the parameters that get arguments. `this` of TS doesn't, e.g. `function (this: T, item) {}`. */
function getParameters(fn: InlineFunction): TSESTree.Parameter[] {
	return fn.params.filter((param) => param.type !== 'Identifier' || param.name !== 'this');
}

/** Checks whether the attribute adds an event handler to an element, e.g. `onclick={fn}`. */
function isEventHandler(
	attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteDirective
): boolean {
	const element = attribute.parent.parent;
	if (
		element.type !== 'SvelteElement' ||
		// `<slot onselect={fn} />` gives the function to the parent component.
		(element.kind === 'html' && element.name.name === 'slot') ||
		(element.kind !== 'html' &&
			(element.kind !== 'special' || !EVENT_TARGETS.has(element.name.name)))
	) {
		return false;
	}
	return attribute.type === 'SvelteDirective'
		? attribute.kind === 'EventHandler'
		: attribute.key.name.startsWith('on') &&
				(attribute.type === 'SvelteShorthandAttribute' || attribute.value.length === 1);
}

function isOptionElement(element: AST.SvelteNode): element is AST.SvelteHTMLElement {
	return (
		element.type === 'SvelteElement' && element.kind === 'html' && element.name.name === 'option'
	);
}

/**
 * Checks whether the tag is the value of an `<option>`, e.g. `<option>{v}</option>`.
 * Svelte does this only when it is the only child (spaces count) and there is no `value` attribute.
 * `bind:value` of the `<select>` gives the value back.
 */
function isOptionValue(tag: AST.SvelteMustacheTag): boolean {
	const element = tag.parent;
	return (
		tag.kind === 'text' &&
		isOptionElement(element) &&
		element.children.length === 1 &&
		!element.startTag.attributes.some(
			(attr) =>
				(attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
				attr.key.name === 'value'
		)
	);
}

/** Checks whether the element is rendered by a component, e.g. `<Child>` or `<svelte:component>`. */
function isComponentElement(element: AST.SvelteStartTag['parent']): boolean {
	if (element.type !== 'SvelteElement') return false;
	return (
		element.kind === 'component' ||
		(element.kind === 'special' &&
			(element.name.name === 'svelte:component' || element.name.name === 'svelte:self'))
	);
}

/**
 * Checks whether the element may give a value back to code that can change it.
 * Components, custom elements and `<slot>` may give it back (e.g. through a callback or a binding).
 */
function isElementEscaping(element: AST.SvelteStartTag['parent']): boolean {
	if (element.type !== 'SvelteElement' || element.kind !== 'html') return true;
	if (element.name.name === 'slot' || element.name.name.includes('-')) return true;
	return findAttribute(element, 'is') != null;
}

/**
 * Checks whether an attribute may give its value to code that can change it.
 * `value` of `<option>` and of an element with `bind:group` is given back by `bind:value` and `bind:group`.
 */
function isAttributeEscaping(
	attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteSpreadAttribute
): boolean {
	// e.g. `value="a{v}"`. It makes a string.
	if (attribute.type === 'SvelteAttribute' && attribute.value.length > 1) return false;
	const element = attribute.parent.parent;
	const name = attribute.type === 'SvelteSpreadAttribute' ? null : attribute.key.name;
	// e.g. `<Child --color={v} />`. Svelte sets it as a CSS property, and the component doesn't get it.
	if (name?.startsWith('--') && isComponentElement(element)) return false;
	if (isElementEscaping(element)) return true;
	return (
		// Spread attributes may have `value`.
		(name == null || name === 'value') &&
		(isOptionElement(element) || findBindDirective(element.startTag, 'group') != null)
	);
}

/** Checks whether a binding writes only primitives, e.g. `<input type="checkbox" bind:checked={v}>`. */
function isPrimitiveBinding(directive: AST.SvelteBindingDirective): boolean {
	const element = directive.parent.parent;
	const name = directive.key.name.name;
	return (
		!isElementEscaping(element) &&
		PRIMITIVE_BINDINGS.has(name) &&
		!(
			name === 'value' &&
			element.type === 'SvelteElement' &&
			element.kind === 'html' &&
			element.name.name === 'select'
		)
	);
}

/** Checks whether the pattern is a variable, e.g. `a` or `a = 1`. */
function isPlainTarget(pattern: TSESTree.Node): boolean {
	return (
		pattern.type === 'Identifier' ||
		(pattern.type === 'AssignmentPattern' && pattern.left.type === 'Identifier')
	);
}

/**
 * Checks whether the object of the `$state` variable may be mutated, e.g. `v.a = 1`, `v.push(1)`,
 * `bind:value={v.a}` or passing it to a function that may change it.
 * It follows values that share the object or a part of it, e.g. `const a = v.a`,
 * `{#each v as item}`, `v.filter((item) => ...)` or `[...v]`.
 * Any other use is treated as a mutation.
 */
function createMutationChecker(context: RuleContext) {
	// The variables being checked. A variable found again is checked by the first visit.
	const visited = new Set<Variable>();
	// The `$state` variable being checked.
	let stateVariable: Variable | null = null;
	// The callbacks of built-in methods that return the object or a part of it.
	const returningCallbacks = new Set<InlineFunction>();

	/** Returns the name of the global function or rune, e.g. `JSON.stringify` or `$state.snapshot`. */
	function getGlobalName(callee: TSESTree.Node): string | null {
		const node = unwrapTS(callee);
		const name = getCalleeName(node);
		if (name == null) return null;
		const root = (node.type === 'MemberExpression' ? node.object : node) as TSESTree.Identifier;
		const variable = findVariable(context, root);
		return variable == null || variable.defs.length === 0 ? name : null;
	}

	function isPrimitiveFunction(name: string): boolean {
		const [object, method] = name.split('.');
		return (
			PRIMITIVE_GLOBAL_FUNCTIONS.has(name) || (method != null && READ_GLOBAL_OBJECTS.has(object))
		);
	}

	/** Checks whether the node is a variable that never gets another value than the initial one. */
	function isConstant(node: TSESTree.Identifier, variable: Variable | null): variable is Variable {
		return (
			variable != null &&
			// e.g. `$store`. It is not the value of the variable `store`.
			variable.name === node.name &&
			variable.defs.length === 1 &&
			!isExported(variable.defs[0]) &&
			variable.references.every((reference) => reference.init || !reference.isWrite())
		);
	}

	/** Returns `x` of `$derived(x)`, `$derived.by(() => x)` or `$derived.by(() => { return x; })`. */
	function getDerivedValue(node: TSESTree.Node): TSESTree.Node | null {
		if (node.type !== 'CallExpression' || node.arguments.length === 0) return null;
		const name = getGlobalName(node.callee);
		if (name === '$derived') return node.arguments[0];
		const fn = unwrapTS(node.arguments[0]);
		if (name !== '$derived.by' || !isInlineFunction(fn) || fn.async || fn.generator) return null;
		if (fn.body.type !== 'BlockStatement') return fn.body;
		const [statement] = fn.body.body;
		return statement?.type === 'ReturnStatement' ? statement.argument : null;
	}

	/** Follows constants and `$derived(...)` to the expression that makes the value. */
	function resolveAlias(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): TSESTree.Node {
		let node = expression;
		for (;;) {
			node = unwrapTS(node);
			if (node.type === 'ChainExpression') {
				node = node.expression;
			} else if (node.type === 'Identifier') {
				const variable = variables.findVariable(node);
				const def = isConstant(node, variable) ? variable.defs[0] : null;
				if (def?.type !== 'Variable' || def.node.id.type !== 'Identifier' || !def.node.init) {
					return node;
				}
				node = def.node.init;
			} else {
				const value = getDerivedValue(node);
				if (!value) return node;
				node = value;
			}
		}
	}

	/** Checks whether the node is always the object or a part of it, e.g. `v.items` or `v.slice()`. */
	function isPartOfObject(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = unwrapTS(expression);
		switch (node.type) {
			case 'MemberExpression':
				return isPartOfObject(node.object, variables);
			case 'ChainExpression':
				return isPartOfObject(node.expression, variables);
			case 'ArrayExpression':
				// e.g. `[...v]`
				return (
					node.elements.length > 0 &&
					node.elements.every(
						(element) =>
							element != null &&
							isPartOfObject(
								element.type === 'SpreadElement' ? element.argument : element,
								variables
							)
					)
				);
			case 'CallExpression': {
				const value = getDerivedValue(node);
				if (value) return isPartOfObject(value, variables);
				const name = getGlobalName(node.callee);
				if (name === 'Object.entries' || name === 'Object.values') {
					return node.arguments.length > 0 && isPartOfObject(node.arguments[0], variables);
				}
				const callee = unwrapTS(node.callee);
				if (callee.type !== 'MemberExpression') return false;
				const method = getPropertyName(callee) ?? '';
				return (
					(SHARING_METHODS.has(method) || IN_PLACE_METHODS.has(method)) &&
					!ADDING_METHODS.has(method) &&
					isPartOfObject(callee.object, variables)
				);
			}
			case 'Identifier': {
				const variable = variables.findVariable(node);
				if (variable === stateVariable && variable?.name === node.name) return true;
				const source = isConstant(node, variable) ? getSource(variable.defs[0]) : null;
				return source != null && isPartOfObject(source, variables);
			}
			default:
				return false;
		}
	}

	/** Checks whether the expression makes a new array (or a string). */
	function isNewArray(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = unwrapTS(expression);
		if (node.type === 'ArrayExpression') return true;
		if (node.type !== 'CallExpression') return false;
		if (NEW_ARRAY_FUNCTIONS.has(getGlobalName(node.callee) ?? '')) return true;
		const callee = unwrapTS(node.callee);
		return (
			callee.type === 'MemberExpression' &&
			// e.g. `v.filter(f)` or `[...v].sort()`
			((NEW_ARRAY_METHODS.has(getPropertyName(callee) ?? '') &&
				isBuiltIn(callee.object, variables)) ||
				(IN_PLACE_METHODS.has(getPropertyName(callee) ?? '') &&
					isNewArray(callee.object, variables)))
		);
	}

	/**
	 * Checks whether the use of an array keeps its methods the built-in ones.
	 * Other uses may replace them, e.g. `list.includes = fn` or `f(list)`.
	 */
	function isArrayRead(list: TSESTree.Node): boolean {
		const parent = list.parent as AnyNode | null;
		if (parent?.type === 'SvelteEachBlock') return parent.expression === list;
		if (parent?.type === 'SpreadElement') return true;
		if (parent?.type === 'ForOfStatement') return parent.right === list;
		// e.g. `const { length } = list`
		if (parent?.type === 'VariableDeclarator') return parent.id.type !== 'Identifier';
		if (parent?.type !== 'MemberExpression' || parent.object !== list) return false;
		const member = wrapTS(parent);
		if (isWriteTarget(member, member.parent as AnyNode)) return false;
		if (member.parent?.type !== 'CallExpression' || member.parent.callee !== member) return true;
		const method = getPropertyName(parent) ?? '';
		// It returns the array itself.
		if (method === 'valueOf' || !(READ_METHODS.has(method) || SHARING_METHODS.has(method))) {
			return false;
		}
		const callback = member.parent.arguments[0];
		if (!CALLBACK_METHODS.has(method) || !callback) return true;
		const fn = unwrapTS(callback);
		// The last parameter of a callback gets the array itself.
		return isInlineFunction(fn)
			? !usesArguments(fn) &&
					getParameters(fn).length < 3 &&
					fn.params.every((param) => param.type !== 'RestElement')
			: isPrimitiveFunction(getGlobalName(fn) ?? '');
	}

	/** Checks whether the methods of the node are known to be the built-in ones. */
	function isBuiltIn(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = unwrapTS(expression);
		if (isPrimitive(node, variables) || isNewArray(node, variables) || isPartOfObject(node))
			return true;
		if (node.type !== 'Identifier') return false;
		const variable = variables.findVariable(node);
		if (!isConstant(node, variable)) return false;
		const value = resolveAlias(node);
		return (
			// e.g. `const id = String(v.id)`
			isPrimitive(value, variables) ||
			// e.g. `const list = ['a', 'b']`
			(isNewArray(value, variables) &&
				variable.references.every(
					(reference) =>
						reference.init || isArrayRead(wrapTS(reference.identifier as TSESTree.Identifier))
				))
		);
	}

	/**
	 * Checks whether the iterable has `[key, value]` pairs whose keys are strings or numbers,
	 * e.g. `Object.entries(v)` or `v.entries()`.
	 */
	function hasEntries(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = resolveAlias(expression, variables);
		if (node.type === 'ArrayExpression') {
			const [first] = node.elements;
			return (
				node.elements.length === 1 &&
				first?.type === 'SpreadElement' &&
				hasEntries(first.argument, variables)
			);
		}
		if (node.type !== 'CallExpression') return false;
		const name = getGlobalName(node.callee);
		if (name === 'Object.entries') return true;
		const callee = unwrapTS(node.callee);
		if (callee.type !== 'MemberExpression') return false;
		const method = getPropertyName(callee) ?? '';
		return method === 'entries'
			? isBuiltIn(callee.object)
			: method !== 'flat' &&
					(NEW_ARRAY_METHODS.has(method) || IN_PLACE_METHODS.has(method)) &&
					!ADDING_METHODS.has(method) &&
					hasEntries(callee.object, variables);
	}

	/** Checks whether the node is a pair of `hasEntries()`, e.g. `a` in `{#each Object.entries(v) as a}`. */
	function isEntry(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = resolveAlias(expression, variables);
		if (node.type === 'MemberExpression') {
			return /^\d+$/u.test(getPropertyName(node) ?? '') && hasEntries(node.object);
		}
		if (node.type === 'CallExpression') {
			const callee = unwrapTS(node.callee);
			return (
				callee.type === 'MemberExpression' &&
				['at', 'find', 'findLast'].includes(getPropertyName(callee) ?? '') &&
				hasEntries(callee.object)
			);
		}
		if (node.type !== 'Identifier') return false;
		const variable = new FindVariableContext(context).findVariable(node);
		if (!isConstant(node, variable)) return false;
		const [def] = variable.defs;
		const source = getSource(def);
		// e.g. `const { a } = v`. Constants are followed above.
		if (!source || getRootPattern(def.name) !== def.name) return false;
		const parent = def.name.parent as AnyNode;
		if (parent.type === 'VariableDeclarator' && parent.init === source) return false;
		if (isInlineFunction(parent)) {
			const index = getParameters(parent).indexOf(def.name as TSESTree.Parameter);
			const callee = unwrapTS((wrapTS(parent).parent as TSESTree.CallExpression).callee);
			const method = getPropertyName(callee as TSESTree.MemberExpression);
			if (index >= (method === 'toSorted' || method === 'sort' ? 2 : 1)) return false;
		}
		return hasEntries(source);
	}

	/** Checks whether the member is a primitive, e.g. `v.filter(f).length` or `entry[0]` of `Object.entries(v)`. */
	function isPrimitiveMember(object: TSESTree.Node, name: string | null): boolean {
		return (
			(name === 'length' && isNewArray(resolveAlias(object))) || (name === '0' && isEntry(object))
		);
	}

	/**
	 * Checks whether nobody uses what the function returns,
	 * e.g. `onclick={() => (v = v.slice(1))}` or a function that is called only by such a handler.
	 */
	function isResultUnused(
		fn: InlineFunction | TSESTree.FunctionDeclaration,
		variables = new FindVariableContext(context)
	): boolean {
		if (fn.type === 'FunctionDeclaration') {
			return fn.id != null && isUnusedByReferences(fn.id, variables);
		}
		// A named function expression may call itself.
		return !fn.id && isUnused(fn, true, variables);
	}

	function isUnusedByReferences(id: TSESTree.Identifier, variables: FindVariableContext): boolean {
		const variable = variables.findVariable(id);
		return (
			isConstant(id, variable) &&
			variable.references.every(
				(reference) =>
					reference.init || isUnused(reference.identifier as TSESTree.Identifier, true, variables)
			)
		);
	}

	/** `isFunction` is `true` when the node is the function, and `false` when it is the returned value. */
	function isUnused(
		expression: TSESTree.Node,
		isFunction: boolean,
		variables: FindVariableContext
	): boolean {
		const node = wrapTS(expression);
		const parent = node.parent as AnyNode | null;
		switch (parent?.type) {
			case 'ExpressionStatement':
				return true;
			case 'AwaitExpression':
			case 'ChainExpression':
			case 'LogicalExpression':
				return isUnused(parent, isFunction, variables);
			case 'ConditionalExpression':
				return parent.test === node || isUnused(parent, isFunction, variables);
			case 'UnaryExpression':
				return true;
			case 'ArrowFunctionExpression':
				return !isFunction && parent.body === node && isResultUnused(parent, variables);
			case 'ReturnStatement': {
				let fn: AnyNode | null = parent;
				while (fn && !isInlineFunction(fn) && fn.type !== 'FunctionDeclaration') {
					fn = fn.parent as AnyNode | null;
				}
				return !isFunction && fn != null && isResultUnused(fn, variables);
			}
			case 'VariableDeclarator':
				return (
					isFunction &&
					parent.init === node &&
					parent.id.type === 'Identifier' &&
					isUnusedByReferences(parent.id, variables)
				);
			case 'CallExpression':
				if (!isFunction) return false;
				return parent.callee === node
					? isUnused(parent, false, variables)
					: parent.arguments[0] === node &&
							CALLBACK_FUNCTIONS.has(getGlobalName(parent.callee) ?? '');
			case 'SvelteMustacheTag':
				return (
					isFunction && parent.parent.type === 'SvelteAttribute' && isEventHandler(parent.parent)
				);
			case 'SvelteShorthandAttribute':
			case 'SvelteDirective':
				return isFunction && isEventHandler(parent);
			default:
				return false;
		}
	}

	/** Checks whether the function uses `arguments`, which has all arguments. */
	function usesArguments(fn: InlineFunction): boolean {
		if (fn.type !== 'FunctionExpression') return false;
		// `true` skips the scope that only has the name of a named function.
		const scope = context.sourceCode.scopeManager?.acquire(fn, true);
		if (!scope) return true;
		return (
			(scope.set.get('arguments')?.references.length ?? 0) > 0 ||
			// e.g. `function (a, g = () => arguments[0]) {}`. The reference is not resolved.
			scope.through.some((reference) => reference.identifier.name === 'arguments')
		);
	}

	/**
	 * Checks a variable that gets the object or a part of it.
	 * `callback` is set when the variable is a parameter of a callback of a built-in method,
	 * which gets the elements from the method.
	 */
	function isVariableMutated(variable: Variable, callback: InlineFunction | null): boolean {
		if (visited.has(variable)) return false;
		visited.add(variable);
		return (
			// e.g. `window.a` set by `a = v`
			variable.defs.length === 0 ||
			variable.defs.some(
				(def) =>
					// e.g. `export let a = v.a`. Other files may use it.
					isExported(def) ||
					// e.g. `picked = v` with `let { picked } = $props()`. A custom element exposes it.
					isPropsPattern(def.name) ||
					// e.g. `item = v` for a parameter. It may be returned to a built-in method.
					// (`{#each}` items and `{:then}` values are parameters of the block, too.)
					(def.type === 'Parameter' && !isBlockVariable(def) && def.node !== callback)
			) ||
			variable.references.some((reference) => {
				if (reference.init) return false;
				// e.g. `$a`. It uses the methods of the store `a`.
				if (reference.identifier.name !== variable.name) return true;
				if (reference.isWrite()) {
					// e.g. `item = 1` in `{#each v as item}` changes the array.
					if (variable.defs.some((def) => def.node.type === ('SvelteEachBlock' as string)))
						return true;
					// e.g. `a = x`. Reassigning doesn't change the object.
					if (!reference.isRead()) return false;
				}
				return isUseMutated(reference.identifier as TSESTree.Identifier, callback);
			})
		);
	}

	/** Checks a pattern that gets the object or a part of it, e.g. `{ a }` in `const { a } = v`. */
	function isPatternMutated(pattern: TSESTree.Node, callback: InlineFunction | null): boolean {
		switch (pattern.type) {
			case 'Identifier': {
				// eslint-disable-next-line internal/prefer-find-variable-safe -- `visited` stops the recursion, and one node may be looked up twice.
				const variable = findVariable(context, pattern);
				// e.g. `$store = v` calls `store.set(v)`.
				if (variable == null || variable.name !== pattern.name) return true;
				return isVariableMutated(variable, callback);
			}
			case 'ObjectPattern':
				return pattern.properties.some((property) =>
					isPatternMutated(
						property.type === 'Property' ? property.value : property.argument,
						callback
					)
				);
			case 'ArrayPattern':
				return pattern.elements.some(
					(element) => element != null && isPatternMutated(element, callback)
				);
			case 'RestElement':
				return isPatternMutated(pattern.argument, callback);
			case 'AssignmentPattern':
				return isPatternMutated(pattern.left, callback);
			default:
				// e.g. `[a.b] = [v]` stores it in another object.
				return true;
		}
	}

	/** Checks a pattern that gets the value. Primitives such as `length` in `{ length } = v.filter(f)` are skipped. */
	function isTargetMutated(
		pattern: TSESTree.Node,
		value: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		return isPartsMutated(pattern, (key) => isPrimitiveMember(value, key), callback);
	}

	/** Checks a pattern that gets an element of the iterable. */
	function isElementMutated(
		pattern: TSESTree.Node,
		iterable: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		return isPartsMutated(pattern, (key) => key === '0' && hasEntries(iterable), callback);
	}

	function isPartsMutated(
		pattern: TSESTree.Node,
		isPrimitiveKey: (key: string | null) => boolean,
		callback: InlineFunction | null
	): boolean {
		function isMutated(key: string | null, target: TSESTree.Node): boolean {
			return !(isPlainTarget(target) && isPrimitiveKey(key)) && isPatternMutated(target, callback);
		}

		if (pattern.type === 'ArrayPattern') {
			return pattern.elements.some(
				(element, index) => element != null && isMutated(String(index), element)
			);
		}
		if (pattern.type === 'ObjectPattern') {
			return pattern.properties.some((property) =>
				property.type === 'Property'
					? isMutated(getPropertyName(property), property.value)
					: isPatternMutated(property.argument, callback)
			);
		}
		return isPatternMutated(pattern, callback);
	}

	/**
	 * Checks a callback that gets the elements of the iterable.
	 * `reduce` and `sort` have other parameters than `(element, index, array)`.
	 * It returns `mutated`, or whether the callback returns an element or a part of it.
	 */
	function checkCallback(
		argument: TSESTree.Node,
		iterable: TSESTree.Node,
		kind: 'each' | 'reduce' | 'reduce-with-initial' | 'sort'
	): 'mutated' | 'returned' | 'unused' {
		const fn = unwrapTS(argument);
		if (!isInlineFunction(fn)) {
			// e.g. `v.filter(Boolean)`
			const name = getGlobalName(fn);
			return name != null && isPrimitiveFunction(name) ? 'unused' : 'mutated';
		}
		if (fn.async || fn.generator || usesArguments(fn)) return 'mutated';
		const hasInitialValue = kind === 'reduce-with-initial';
		const index = kind === 'each' ? 1 : 2;
		const params = getParameters(fn);
		if (
			params.some((param, i) => {
				if (param.type === 'RestElement') return isPatternMutated(param, fn);
				// The accumulator is checked below when it doesn't start with an element.
				if (i === 0 && hasInitialValue) return false;
				if (i === index && isPlainTarget(param)) return false;
				return i < index && !(i === 0 && kind === 'reduce')
					? isElementMutated(param, iterable, fn)
					: isPatternMutated(param, fn);
			})
		) {
			return 'mutated';
		}
		if (!returningCallbacks.has(fn)) return 'unused';
		// The accumulator has only the initial value and what the callback returns.
		if (hasInitialValue && isPatternMutated(params[0], fn)) return 'mutated';
		return 'returned';
	}

	/** Checks `v.method(...)`. */
	function isMethodCallMutated(
		call: TSESTree.CallExpression,
		member: TSESTree.MemberExpression,
		callback: InlineFunction | null
	): boolean {
		const name = getPropertyName(member, getScope(context, member));
		if (name == null) return true;
		const first = call.arguments[0];
		if ((CALLBACK_METHODS.has(name) || IN_PLACE_METHODS.has(name)) && first) {
			const hasInitialValue =
				name.startsWith('reduce') &&
				call.arguments.length > 1 &&
				// It may be empty.
				call.arguments[1].type !== 'SpreadElement';
			const result = checkCallback(
				first,
				member.object,
				hasInitialValue
					? 'reduce-with-initial'
					: name.startsWith('reduce')
						? 'reduce'
						: name === 'toSorted' || name === 'sort'
							? 'sort'
							: 'each'
			);
			if (result === 'mutated') return true;
			// e.g. `v.map((item) => item.name.trim())`. The result doesn't have the elements.
			if (result === 'unused' && (MAPPING_METHODS.has(name) || hasInitialValue)) return false;
		}
		if (READ_METHODS.has(name)) return false;
		// e.g. `[...v].sort()`. It changes only the copy.
		return (
			!(
				SHARING_METHODS.has(name) ||
				(IN_PLACE_METHODS.has(name) && isNewArray(resolveAlias(member.object)))
			) || isUseMutated(call, callback)
		);
	}

	/** Checks `fn(v)`. */
	function isArgumentMutated(
		call: TSESTree.CallExpression,
		node: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		const callee = unwrapTS(call.callee);
		if (callee.type === 'MemberExpression') {
			const method = getPropertyName(callee) ?? '';
			if (
				// e.g. `['a', 'b'].includes(v.type)` or `v.items.indexOf(item)`
				(SEARCH_METHODS.has(method) && isBuiltIn(callee.object)) ||
				// e.g. `String(a.id).split(v.separator)`. Methods of strings only read their arguments.
				(READ_METHODS.has(method) && isPrimitive(resolveAlias(callee.object)))
			) {
				return false;
			}
		}
		const name = getGlobalName(callee);
		if (name == null) return true;
		if (name === 'JSON.stringify') {
			// e.g. `JSON.stringify(v, (key, value) => ...)`. The replacer gets parts of the value.
			const replacer = call.arguments[1] && unwrapTS(call.arguments[1]);
			return (
				call.arguments[0] !== node ||
				(replacer != null &&
					replacer.type !== 'ArrayExpression' &&
					!(replacer.type === 'Literal' && replacer.value === null) &&
					getGlobalName(replacer) !== 'undefined')
			);
		}
		if (READ_GLOBAL_FUNCTIONS.has(name) || isPrimitiveFunction(name)) return false;
		// e.g. `$inspect(v).with(callback)`. The callback gets the value.
		if (name === '$inspect') return call.parent?.type === 'MemberExpression';
		if (SHARING_GLOBAL_FUNCTIONS.has(name)) return isUseMutated(call, callback);
		if (name === 'Array.from' || name === 'Object.groupBy') {
			if (call.arguments[0] !== node) return true;
			// e.g. `Array.from(v, (item) => item.id)`
			const fn = call.arguments[1];
			if (fn) {
				const result = checkCallback(fn, node, 'each');
				if (result === 'mutated') return true;
				if (result === 'unused' && name === 'Array.from') return false;
			}
			return isUseMutated(call, callback);
		}
		return true;
	}

	/**
	 * Checks an object literal that has the object or a part of it.
	 * Only literals that are read in place are safe, e.g. `class={{ active: v.active }}`
	 * or `JSON.stringify({ name: v.name })`. The others are treated as stored.
	 */
	function isObjectMutated(
		object: TSESTree.ObjectExpression,
		member: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		let node: TSESTree.Node = object;
		for (;;) {
			if (
				node.type === 'ObjectExpression' &&
				(hasCode(node) ||
					// e.g. `{ ...helper, a: v }` or `{ map: helper, a: v }`. `helper` may be a method.
					node.properties.some((prop) =>
						prop.type === 'SpreadElement'
							? // e.g. `{ ...item, a: item.a }`. Parts of the object are data.
								prop !== member && !isPartOfObject(prop.argument)
							: READ_METHODS.has(getPropertyName(prop) ?? '') ||
								SHARING_METHODS.has(getPropertyName(prop) ?? '')
					))
			) {
				return true;
			}
			const parent = node.parent as AnyNode | null;
			switch (parent?.type) {
				case 'ArrayExpression':
				case 'ConditionalExpression':
				case 'LogicalExpression':
				case 'ObjectExpression':
				case 'Property':
				case 'TSAsExpression':
				case 'TSSatisfiesExpression':
					node = parent;
					continue;
				case 'ArrowFunctionExpression':
				case 'AssignmentExpression':
				case 'ReturnStatement':
				case 'VariableDeclarator':
					// e.g. `v = { ...v, a: 1 }` or `v.map((item) => ({ name: item.name }))`
					return isUseMutated(node, callback);
				case 'CallExpression': {
					const name = getGlobalName(parent.callee);
					if (name === '$derived') return isUseMutated(node, callback);
					return (
						name == null ||
						!(
							['$inspect', '$state.snapshot', 'JSON.stringify', 'structuredClone'].includes(name) ||
							name.startsWith('console.')
						) ||
						isArgumentMutated(parent, node, callback)
					);
				}
				case 'SvelteMustacheTag': {
					const owner = parent.parent;
					return (
						owner.type !== 'SvelteAttribute' ||
						owner.key.name !== 'class' ||
						isElementEscaping(owner.parent.parent)
					);
				}
				default:
					return true;
			}
		}
	}

	/** Checks `return v` or `() => v`. */
	function isReturnMutated(node: AnyNode, callback: InlineFunction | null): boolean {
		let fn: AnyNode | null = node;
		while (fn && !isInlineFunction(fn) && fn.type !== 'FunctionDeclaration') {
			fn = fn.parent as AnyNode | null;
		}
		// e.g. `v.map((item) => item.a)`. The built-in method gets it, and its result is checked.
		if (fn != null && fn === callback) {
			returningCallbacks.add(callback);
			return false;
		}
		// e.g. `$derived.by(() => v.a)`
		const call = fn?.parent;
		if (
			isInlineFunction(fn) &&
			call?.type === 'CallExpression' &&
			call.arguments[0] === fn &&
			getGlobalName(call.callee) === '$derived.by'
		) {
			return isUseMutated(call, callback);
		}
		return fn == null || !isResultUnused(fn);
	}

	/**
	 * Checks what is done with an expression that has the object or a part of it.
	 * `callback` is the callback whose parameter the expression comes from.
	 */
	function isUseMutated(expression: TSESTree.Node, callback: InlineFunction | null): boolean {
		let node: TSESTree.Node = expression;
		// `true` for `v.filter(f).length` and `entry[0]` of `Object.entries(v)`. Only a write to it changes the object.
		let isPrimitivePart = false;
		for (;;) {
			node = wrapTS(node);
			const parent = node.parent as AnyNode | null;
			if (!parent) return true;
			if (isWriteTarget(node, parent)) {
				// e.g. `v.a = 1`, `v.a++`, `delete v.a`, `[v.a] = x` or `bind:value={v.a}`
				if (unwrapTS(node).type !== 'Identifier') return true;
				// The others only reassign the variable. A component gets it from the binding.
				if (parent.type === 'SvelteDirective') return isElementEscaping(parent.parent.parent);
				// e.g. `a ??= x`. The result may be the old value. `a &&= x` never gives the object.
				if (
					parent.type !== 'AssignmentExpression' ||
					(parent.operator !== '||=' && parent.operator !== '??=')
				) {
					return false;
				}
				node = parent;
				continue;
			}
			if (
				isPrimitivePart &&
				parent.type !== 'MemberExpression' &&
				parent.type !== 'ChainExpression'
			) {
				return false;
			}
			switch (parent.type) {
				case 'ArrayExpression':
				case 'AwaitExpression':
				case 'ChainExpression':
					// e.g. `[v]`. The result has it.
					node = parent;
					continue;
				case 'LogicalExpression':
					// e.g. `v ?? x`. An object is truthy, so the left of `v && x` is only tested.
					if (parent.operator === '&&' && parent.left === node) return false;
					node = parent;
					continue;
				case 'ConditionalExpression':
					if (parent.test === node) return false;
					node = parent;
					continue;
				case 'SequenceExpression':
					if (parent.expressions[parent.expressions.length - 1] !== node) return false;
					node = parent;
					continue;
				case 'SpreadElement': {
					const owner = parent.parent;
					if (owner.type === 'ObjectExpression') return isObjectMutated(owner, parent, callback);
					if (owner.type === 'CallExpression') {
						// e.g. `Math.max(...v)`
						const name = getGlobalName(owner.callee);
						return name == null || !isPrimitiveFunction(name);
					}
					// e.g. `[...v]`
					if (owner.type !== 'ArrayExpression') return true;
					node = owner;
					continue;
				}
				case 'Property':
					// e.g. `{ [v.key]: x }`. The key becomes a string.
					if (parent.computed && parent.key === node) return false;
					if (parent.parent.type !== 'ObjectExpression') return true;
					return isObjectMutated(parent.parent, parent, callback);
				case 'MemberExpression': {
					// e.g. `x[v.id]`
					if (parent.object !== node) return false;
					const call = parent.parent;
					if (call?.type === 'CallExpression' && call.callee === parent) {
						return isMethodCallMutated(call, parent, callback);
					}
					isPrimitivePart = isPrimitiveMember(parent.object, getPropertyName(parent));
					node = parent;
					continue;
				}
				case 'NewExpression': {
					const name = getGlobalName(parent.callee);
					return parent.callee === node || name == null || !READ_CONSTRUCTORS.has(name);
				}
				case 'CallExpression':
					// e.g. `v.fn()`
					if (parent.callee === node) return true;
					return isArgumentMutated(parent, node, callback);
				case 'BinaryExpression': {
					// e.g. `v instanceof C` passes it to `C[Symbol.hasInstance]`.
					// Global classes use the built-in one.
					if (parent.operator !== 'instanceof' || parent.right === node) return false;
					const right = unwrapTS(parent.right);
					return right.type !== 'Identifier' || getGlobalName(right) == null;
				}
				case 'AssignmentExpression':
					if (!['=', '||=', '&&=', '??='].includes(parent.operator)) return false;
					// e.g. `a = v`. The result has it, too.
					if (isTargetMutated(parent.left, node, callback)) return true;
					node = parent;
					continue;
				case 'AssignmentPattern': {
					// e.g. `const { a = v } = x`. Defaults of parameters and `$props()` are not followed.
					const root = getRootPattern(parent);
					if (root.parent?.type !== 'VariableDeclarator' || isPropsPattern(root)) return true;
					return isPatternMutated(parent.left, callback);
				}
				case 'VariableDeclarator':
					// e.g. `const a = v`
					if (parent.init !== node) return true;
					return isTargetMutated(parent.id, node, callback);
				case 'ForOfStatement':
					// e.g. `for (const item of v)`
					return isElementMutated(
						parent.left.type === 'VariableDeclaration'
							? parent.left.declarations[0].id
							: parent.left,
						node,
						callback
					);
				case 'ReturnStatement':
					return isReturnMutated(parent, callback);
				case 'ArrowFunctionExpression':
					return parent.body !== node || isReturnMutated(parent, callback);
				case 'TemplateLiteral':
					// e.g. tag`${v}`. The tag gets the value.
					return parent.parent?.type === 'TaggedTemplateExpression';
				case 'ForInStatement':
				case 'ExpressionStatement':
				case 'IfStatement':
				case 'WhileStatement':
				case 'DoWhileStatement':
				case 'ForStatement':
				case 'SwitchStatement':
				case 'SwitchCase':
				case 'UnaryExpression':
				case 'ImportExpression':
				case 'TSTypePredicate':
				case 'TSTypeQuery':
				case 'TSQualifiedName':
				case 'SvelteIfBlock':
				case 'SvelteKeyBlock':
				case 'SvelteDebugTag':
				case 'SvelteElement':
				case 'SvelteMemberExpressionName':
				case 'SvelteSpecialDirective':
					// The last ones are e.g. `<Icon />`, `<v.Icon />` and `<svelte:element this={v.tag}>`.
					return false;
				case 'SvelteDirectiveKey':
					// e.g. `<div style:color>`. The others, e.g. `use:v`, are functions that get called.
					return parent.parent.type !== 'SvelteStyleDirective';
				case 'SvelteMustacheTag': {
					if (isOptionValue(parent)) return true;
					const owner = parent.parent as AnyNode | null;
					return owner?.type === 'SvelteAttribute' && isAttributeEscaping(owner);
				}
				case 'SvelteShorthandAttribute':
				case 'SvelteSpreadAttribute':
					return isAttributeEscaping(parent);
				case 'SvelteDirective':
					// Bindings are checked above. The others, e.g. `use:fn={v}`, call functions.
					return parent.kind !== 'Class';
				case 'SvelteEachBlock':
					// e.g. `{#each v as item}`. The key is only read.
					if (parent.expression !== node) return false;
					return parent.context != null && isElementMutated(parent.context, node, null);
				case 'SvelteAwaitBlock':
					// e.g. `{#await v then value}`. The value is `v` when `v` isn't a promise.
					return parent.then?.value != null && isPatternMutated(parent.then.value, null);
				default:
					return true;
			}
		}
	}

	/** Checks whether the expression always has a primitive value, which can't be mutated. */
	function isPrimitive(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = unwrapTS(expression);
		switch (node.type) {
			case 'Literal':
				return !('regex' in node && node.regex);
			case 'TemplateLiteral':
			case 'BinaryExpression':
			case 'UnaryExpression':
			case 'UpdateExpression':
				return true;
			case 'LogicalExpression':
				// The left of `a && b` is the result only when it is falsy.
				return (
					(node.operator === '&&' || isPrimitive(node.left, variables)) &&
					isPrimitive(node.right, variables)
				);
			case 'ConditionalExpression':
				return isPrimitive(node.consequent, variables) && isPrimitive(node.alternate, variables);
			case 'SequenceExpression':
				return isPrimitive(node.expressions[node.expressions.length - 1], variables);
			case 'Identifier':
				return node.name === 'undefined' && getGlobalName(node) != null;
			case 'CallExpression': {
				const name = getGlobalName(node.callee);
				if (name != null && (name === 'JSON.stringify' || isPrimitiveFunction(name))) return true;
				// e.g. `String(v).trim()` or `[a, b].join()`. Other objects may have own methods.
				const callee = unwrapTS(node.callee);
				if (callee.type !== 'MemberExpression') return false;
				const method = getPropertyName(callee) ?? '';
				return (
					READ_METHODS.has(method) &&
					!READ_OBJECT_METHODS.has(method) &&
					isBuiltIn(callee.object, variables)
				);
			}
			case 'ChainExpression':
				return isPrimitive(node.expression, variables);
			case 'MemberExpression':
				return (
					getPropertyName(node) === 'length' &&
					(isPrimitive(node.object, variables) || isNewArray(resolveAlias(node.object), variables))
				);
			default:
				return false;
		}
	}

	/** Checks whether the literal has code, e.g. a getter or a method. */
	function hasCode(expression: TSESTree.Node): boolean {
		const node = unwrapTS(expression);
		if (node.type === 'ArrayExpression') {
			return node.elements.some((element) => element != null && hasCode(element));
		}
		if (node.type !== 'ObjectExpression') return false;
		return node.properties.some((property) => {
			if (property.type === 'SpreadElement') return hasCode(property.argument);
			if (property.kind !== 'init' || property.method) return true;
			// e.g. `{ toJSON: fn }`. `JSON.stringify()` calls it.
			if (['__proto__', 'toJSON'].includes(getPropertyName(property) ?? '')) return true;
			const value = unwrapTS(property.value);
			return (
				value.type === 'FunctionExpression' ||
				value.type === 'ArrowFunctionExpression' ||
				value.type === 'ClassExpression' ||
				hasCode(value)
			);
		});
	}

	/** Returns the values assigned to the variable, or `null` if some can't be known. */
	function getAssignedValues(variable: Variable): TSESTree.Expression[] | null {
		const values: TSESTree.Expression[] = [];
		for (const reference of variable.references) {
			// The initial value of `$state()` is removed by the rewrite.
			if (reference.init) continue;
			if (reference.identifier.name !== variable.name) return null;
			// e.g. `v`, or `v!` in `bind:value={v!}`
			const target = wrapTS(reference.identifier as TSESTree.Identifier);
			const parent = target.parent as AnyNode | null;
			if (parent == null || !isWriteTarget(target, parent)) {
				if (reference.isWrite()) return null;
				continue;
			}
			// e.g. `v++` or `v += 1`
			if (parent.type === 'UpdateExpression') continue;
			if (parent.type === 'SvelteDirective') {
				if (parent.kind !== 'Binding' || !isPrimitiveBinding(parent)) return null;
				continue;
			}
			if (parent.type !== 'AssignmentExpression') return null;
			if (!['=', '||=', '&&=', '??='].includes(parent.operator)) continue;
			values.push(parent.right);
		}
		return values;
	}

	return (variable: Variable) => {
		visited.clear();
		stateVariable = variable;
		returningCallbacks.clear();
		const values = getAssignedValues(variable);
		// e.g. `v = count * 2`. A primitive can't be mutated.
		if (values?.every((value) => isPrimitive(value))) return false;
		// e.g. `v = { get a() { ... } }`. The rule assumes the object is data.
		if (values?.some(hasCode)) return true;
		return isVariableMutated(variable, null);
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
		const isDeeplyMutated = createMutationChecker(context);
		return {
			CallExpression: (node: TSESTree.CallExpression) => {
				if (!isEffectOrEffectPre(node) || node.arguments.length !== 1) {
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

				const def = reference?.resolved?.defs?.[0];
				if (
					!def ||
					def.type !== 'Variable' ||
					def.node.type !== 'VariableDeclarator' ||
					// e.g. `let { a } = $state(x)`. `$derived` would destructure the new value.
					def.node.id.type !== 'Identifier'
				) {
					return;
				}

				const { init } = def.node;
				if (!isStateVariable(init)) {
					return;
				}

				if (isDeeplyMutated(reference.resolved!)) {
					return;
				}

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
