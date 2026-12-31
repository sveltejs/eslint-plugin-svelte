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

// What is known about a value. A value can have more than one of them.
const PRIMITIVE = 1;
// An array that the code makes. It isn't the array of the `$state` variable.
const NEW_ARRAY = 2;
// Its methods are the built-in ones.
const BUILT_IN = 4;
// It has no functions of other objects.
const DATA = 8;
// The object of the `$state` variable or a part of it. It may also be a primitive, e.g. `v.name ?? ''`.
const PART = 16;
// It has `[key, value]` pairs, e.g. `Object.entries(v)`.
const ENTRIES = 32;
// One of these pairs.
const ENTRY = 64;
// `[]` or `{}`
const EMPTY = 128;
// `null` and `undefined`. Nothing can be done with them, so they fit any other value.
const NULLISH = 255;

/** Returns what is known about a value that is one of the two, e.g. `a ?? b`. */
function mergeKinds(a: number, b: number): number {
	if (a === NULLISH) return b;
	if (b === NULLISH) return a;
	// e.g. `v.items ?? []`
	const isPart =
		((a | b) & PART) !== 0 && [a, b].every((kind) => (kind & (PART | EMPTY | PRIMITIVE)) !== 0);
	return (a & b) | (isPart ? PART | DATA : 0);
}

/** Returns the function that has the node, e.g. a `return` statement. */
function getFunction(node: AnyNode): InlineFunction | TSESTree.FunctionDeclaration | null {
	let fn: AnyNode | null = node;
	while (fn && !isInlineFunction(fn) && fn.type !== 'FunctionDeclaration') {
		fn = fn.parent as AnyNode | null;
	}
	return fn;
}

/** Returns the method call whose callback has the parameter, e.g. `v.filter((a) => ...)` for `a`. */
function getCallbackCall(
	param: TSESTree.Node
): { list: TSESTree.Node; index: number; method: string; call: TSESTree.CallExpression } | null {
	const fn = param.parent as AnyNode | null;
	if (!isInlineFunction(fn)) return null;
	const call = wrapTS(fn).parent;
	if (call?.type !== 'CallExpression' || call.arguments[0] !== wrapTS(fn)) return null;
	const callee = unwrapTS(call.callee);
	if (callee.type !== 'MemberExpression') return null;
	const method = getPropertyName(callee) ?? '';
	if (!CALLBACK_METHODS.has(method) && !IN_PLACE_METHODS.has(method)) return null;
	const index = getParameters(fn).indexOf(param as TSESTree.Parameter);
	return { list: callee.object, index, method, call };
}

/** Returns the index of the callback parameter that gets the array index. The next one gets the array. */
function getIndexPosition(method: string): number {
	return method.startsWith('reduce') || method === 'sort' || method === 'toSorted' ? 2 : 1;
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

/** Checks whether the function is of a function binding, e.g. `bind:value={() => v, (value) => (v = value)}`. */
function isPrimitiveBindingFunction(fn: InlineFunction): boolean {
	const parent = wrapTS(fn).parent as AnyNode | null;
	return parent?.type === 'SvelteFunctionBindingsExpression' && isPrimitiveBinding(parent.parent);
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
	// Other functions that return it. Their calls are followed.
	const returningFunctions = new Set<InlineFunction | TSESTree.FunctionDeclaration>();
	// Functions that return an array checked by `isArrayKept()`.
	const keptFunctions = new Set<InlineFunction | TSESTree.FunctionDeclaration>();
	// The results of `getKind()` and `isArrayKept()`.
	const kinds = new Map<TSESTree.Node, number>();
	const keptArrays = new Map<Variable, boolean>();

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

	/** Returns what is known about every value that the function returns. */
	function getReturnKind(expression: TSESTree.Node): number {
		const fn = unwrapTS(expression);
		if (!isInlineFunction(fn) || fn.async || fn.generator) return 0;
		return fn.body.type === 'BlockStatement'
			? // A function without `return` returns `undefined`.
				getReturnedValues(fn.body).map(getKind).reduce(mergeKinds, NULLISH)
			: getKind(fn.body);
	}

	/** Returns the values of the `return` statements, without the ones of nested functions. */
	function getReturnedValues(node: TSESTree.Node): TSESTree.Node[] {
		if (isInlineFunction(node) || node.type === 'FunctionDeclaration') return [];
		if (node.type === 'ReturnStatement') return node.argument ? [node.argument] : [];
		return (context.sourceCode.visitorKeys[node.type] ?? [])
			.flatMap((key) => (node as unknown as Record<string, TSESTree.Node | TSESTree.Node[]>)[key])
			.filter((child) => child != null)
			.flatMap(getReturnedValues);
	}

	/** Returns what is known about the value of the expression, e.g. `NEW_ARRAY | BUILT_IN` for `v.filter(f)`. */
	function getKind(expression: TSESTree.Node): number {
		const node = unwrapTS(expression);
		let kind = kinds.get(node);
		if (kind == null) {
			// Nothing is known about a value that depends on itself.
			kinds.set(node, 0);
			kind = computeKind(node);
			kinds.set(node, kind);
		}
		return kind;
	}

	function computeKind(node: TSESTree.Node): number {
		switch (node.type) {
			case 'Literal':
				if (node.value === null && node.raw === 'null') return NULLISH;
				return 'regex' in node && node.regex ? 0 : PRIMITIVE | BUILT_IN | DATA;
			case 'TemplateLiteral':
			case 'BinaryExpression':
			case 'UnaryExpression':
			case 'UpdateExpression':
				return PRIMITIVE | BUILT_IN | DATA;
			case 'ChainExpression':
				return getKind(node.expression);
			case 'SequenceExpression':
				return getKind(node.expressions[node.expressions.length - 1]);
			case 'ConditionalExpression':
				return mergeKinds(getKind(node.consequent), getKind(node.alternate));
			case 'LogicalExpression':
				// The left of `a && b` is the result only when it is falsy.
				return node.operator === '&&'
					? getKind(node.right)
					: mergeKinds(getKind(node.left), getKind(node.right));
			case 'ArrayExpression': {
				if (node.elements.length === 0) return NEW_ARRAY | BUILT_IN | EMPTY;
				const [first] = node.elements;
				const isPart = node.elements.every(
					(element) =>
						element != null &&
						getKind(element.type === 'SpreadElement' ? element.argument : element) & PART
				);
				return (
					NEW_ARRAY |
					BUILT_IN |
					(isPart ? PART | DATA : 0) |
					// e.g. `[...Object.entries(v)]`
					(node.elements.length === 1 && first?.type === 'SpreadElement'
						? getKind(first.argument) & ENTRIES
						: 0)
				);
			}
			case 'ObjectExpression':
				return (isPlainObject(node) ? DATA : 0) | (node.properties.length === 0 ? EMPTY : 0);
			case 'MemberExpression':
				return getMemberKind(getKind(node.object), getPropertyName(node));
			case 'CallExpression':
				return getCallKind(node);
			case 'Identifier':
				return getVariableKind(node);
			default:
				return 0;
		}
	}

	function getMemberKind(object: number, name: string | null): number {
		if (
			// e.g. `v.filter(f).length`
			(name === 'length' && object & (PRIMITIVE | NEW_ARRAY)) ||
			// e.g. the key of `Object.entries(v)[0]`
			(name === '0' && object & ENTRY)
		) {
			return PRIMITIVE | BUILT_IN | DATA;
		}
		return (
			(object & PART ? PART | BUILT_IN | DATA : 0) |
			(object & ENTRIES && /^\d+$/u.test(name ?? '') ? ENTRY : 0)
		);
	}

	function getCallKind(node: TSESTree.CallExpression): number {
		const name = getGlobalName(node.callee);
		const [first] = node.arguments;
		if (name === '$derived' && first) return getKind(first);
		if (name === '$derived.by' && first) return getReturnKind(first);
		if (name != null && (name === 'JSON.stringify' || isPrimitiveFunction(name))) {
			return PRIMITIVE | BUILT_IN | DATA;
		}
		if (name != null && NEW_ARRAY_FUNCTIONS.has(name)) {
			// e.g. `Array.from(v.entries())`. It has the same elements when there is no mapper.
			const isCopy = name === 'Array.from' && node.arguments.length === 1;
			const source =
				first && (isCopy || name === 'Object.entries' || name === 'Object.values')
					? getKind(first)
					: 0;
			return (
				NEW_ARRAY |
				BUILT_IN |
				(source & PART ? PART | DATA : 0) |
				(name === 'Object.entries' ? ENTRIES : isCopy ? source & ENTRIES : 0)
			);
		}
		const callee = unwrapTS(node.callee);
		if (callee.type !== 'MemberExpression') return 0;
		const method = getPropertyName(callee) ?? '';
		const object = getKind(callee.object);
		if (!(object & BUILT_IN)) return 0;
		if (
			(READ_METHODS.has(method) && !READ_OBJECT_METHODS.has(method)) ||
			// e.g. `String(v).slice(1)`
			(object & PRIMITIVE && SHARING_METHODS.has(method))
		) {
			return PRIMITIVE | BUILT_IN | DATA;
		}
		if (object & PRIMITIVE) return method === 'split' ? NEW_ARRAY | BUILT_IN : 0;
		const isInPlace = IN_PLACE_METHODS.has(method);
		const isNewArray = NEW_ARRAY_METHODS.has(method) || (isInPlace && object & NEW_ARRAY);
		const isSame = (isInPlace || SHARING_METHODS.has(method)) && !ADDING_METHODS.has(method);
		return (
			(isNewArray ? NEW_ARRAY | BUILT_IN : 0) |
			// e.g. `v.filter(f)` or `v.map((item) => item.name)`
			((isSame && object & PART) ||
			(MAPPING_METHODS.has(method) && first && getReturnKind(first) & PART)
				? PART | BUILT_IN | DATA
				: 0) |
			(method === 'entries' || (isNewArray && isSame && method !== 'flat' && object & ENTRIES)
				? ENTRIES
				: 0) |
			(['at', 'find', 'findLast'].includes(method) && object & ENTRIES ? ENTRY : 0)
		);
	}

	/** Returns the variable when it is a constant or the `$state` variable. */
	function findConstant(node: TSESTree.Identifier): Variable | null {
		const variable = findVariable(context, node);
		return (variable === stateVariable && variable?.name === node.name) ||
			isConstant(node, variable)
			? variable
			: null;
	}

	function getVariableKind(node: TSESTree.Identifier): number {
		if (node.name === 'undefined' && getGlobalName(node) != null) return NULLISH;
		const variable = findConstant(node);
		if (!variable) return 0;
		if (variable === stateVariable) return PART | BUILT_IN | DATA;
		const kind = getInitialKind(variable.defs[0].name);
		// The methods may be replaced, e.g. `list.includes = fn`. The other ones are checked in other ways.
		return kind & (PRIMITIVE | PART) || !(kind & BUILT_IN) || isArrayKept(variable)
			? kind
			: kind & ~BUILT_IN;
	}

	/** Returns the kind of a constant, a parameter of a callback of a built-in method or an `{#each}` item. */
	function getInitialKind(name: TSESTree.Node): number {
		let node = name;
		const root = getRootPattern(node);
		for (; node !== root; node = node.parent!) {
			// e.g. `const { a = x } = v`. It may be `x`.
			if (node.type === 'AssignmentPattern') return 0;
		}
		if (root.type === 'AssignmentPattern' || root.type === 'RestElement') return 0;
		const kind = getPatternKind(root);
		if (root === name) return kind;
		return (
			(kind & PART ? PART | BUILT_IN | DATA : 0) |
			// e.g. `const [a, ...rest] = v`
			(name.parent?.type === 'RestElement' && name.parent.parent.type === 'ArrayPattern'
				? NEW_ARRAY | BUILT_IN
				: 0)
		);
	}

	function getPatternKind(pattern: TSESTree.Node): number {
		const parent = pattern.parent as AnyNode | null;
		if (parent?.type === 'VariableDeclarator') {
			const statement = parent.parent.parent;
			if (statement?.type === 'ForOfStatement' && statement.left === parent.parent) {
				return getElementKind(statement.right);
			}
			return parent.init ? getKind(parent.init) : 0;
		}
		if (parent?.type === 'SvelteEachBlock') {
			return parent.context === pattern ? getElementKind(parent.expression) : 0;
		}
		// e.g. `bind:value={get, (value) => ...}`
		if (isInlineFunction(parent) && isPrimitiveBindingFunction(parent)) {
			return parent.params[0] === pattern ? PRIMITIVE | BUILT_IN | DATA : 0;
		}
		const callback = getCallbackCall(pattern);
		if (!callback) return 0;
		const { list, index, method, call } = callback;
		const position = getIndexPosition(method);
		if (method.startsWith('reduce') && index === 0) {
			// e.g. `v.reduce((acc, item) => ({ ...acc, [item.id]: item.name }), {})`
			const fn = parent as InlineFunction;
			const body = unwrapTS(fn.body);
			return call.arguments.length > 1 &&
				getKind(call.arguments[1]) & DATA &&
				body.type === 'ObjectExpression' &&
				isPlainObject(body, pattern)
				? DATA
				: 0;
		}
		if (index < position) return getElementKind(list);
		// e.g. `v.map(f).filter((item, index, array) => ...)`
		return index === position + 1 && method !== 'sort' && method !== 'toSorted' ? getKind(list) : 0;
	}

	function getElementKind(list: TSESTree.Node): number {
		const kind = getKind(list);
		return (kind & PART ? PART | BUILT_IN | DATA : 0) | (kind & ENTRIES ? ENTRY : 0);
	}

	/** Checks whether the object literal has no functions, e.g. `{ a: v.a, ...v }`. */
	function isPlainObject(object: TSESTree.ObjectExpression, known?: TSESTree.Node): boolean {
		return (
			!hasCode(object) &&
			object.properties.every((property) => {
				if (property.type !== 'SpreadElement') {
					// e.g. `{ map: helper }`. `helper` may be a method.
					const name = getPropertyName(property) ?? '';
					return !READ_METHODS.has(name) && !SHARING_METHODS.has(name);
				}
				// `known` is a part of the object, or the accumulator that is checked now.
				if (property === known) return true;
				const argument = unwrapTS(property.argument);
				return (
					(argument.type === 'Identifier' &&
						known?.type === 'Identifier' &&
						argument.name === known.name) ||
					(getKind(argument) & DATA) !== 0
				);
			})
		);
	}

	/** Checks whether the methods of the array that the variable has stay the built-in ones. */
	function isArrayKept(variable: Variable): boolean {
		let isKept = keptArrays.get(variable);
		if (isKept == null) {
			keptArrays.set(variable, false);
			isKept =
				variable.defs.length === 1 &&
				!isExported(variable.defs[0]) &&
				variable.references.every(
					(reference) =>
						reference.init ||
						(reference.identifier.name === variable.name &&
							!reference.isWrite() &&
							isArrayUseKept(reference.identifier as TSESTree.Identifier))
				);
			keptArrays.set(variable, isKept);
		}
		return isKept;
	}

	/**
	 * Checks a use of an array. Its elements don't matter, but the array itself is followed.
	 * Its methods may be replaced by e.g. `list.includes = fn` or `f(list)`.
	 */
	function isArrayUseKept(expression: TSESTree.Node): boolean {
		let node = expression;
		for (;;) {
			node = wrapTS(node);
			const parent = node.parent as AnyNode | null;
			if (!parent || isWriteTarget(node, parent)) return false;
			if (isRead(node, parent)) return true;
			const result = getSameValue(node, parent);
			if (result) {
				node = result;
				continue;
			}
			switch (parent.type) {
				case 'ForOfStatement':
				case 'SpreadElement':
				case 'SvelteEachBlock':
					return true;
				case 'VariableDeclarator':
					return isTargetKept(parent.id);
				case 'ArrowFunctionExpression':
				case 'ReturnStatement': {
					const fn = getFunction(parent);
					if (!fn || keptFunctions.has(fn)) return false;
					keptFunctions.add(fn);
					return isEveryCallSafe(fn, isArrayUseKept);
				}
				case 'CallExpression':
					// e.g. `Object.entries(list)`
					return (
						parent.arguments[0] === node &&
						NEW_ARRAY_FUNCTIONS.has(getGlobalName(parent.callee) ?? '')
					);
				case 'MemberExpression': {
					const member = wrapTS(parent);
					if (isWriteTarget(member, member.parent as AnyNode)) return false;
					const call = member.parent;
					if (call?.type !== 'CallExpression' || call.callee !== member) return true;
					const method = getPropertyName(parent) ?? '';
					// They return the array itself.
					if (method === 'valueOf' || IN_PLACE_METHODS.has(method)) {
						node = call;
						continue;
					}
					if (!READ_METHODS.has(method) && !SHARING_METHODS.has(method)) return false;
					if (!CALLBACK_METHODS.has(method) || call.arguments.length === 0) return true;
					const fn = unwrapTS(call.arguments[0]);
					if (!isInlineFunction(fn)) return isPrimitiveFunction(getGlobalName(fn) ?? '');
					// e.g. `list.filter((item, index, array) => ...)`
					const param = getParameters(fn)[getIndexPosition(method) + 1];
					return (
						!usesArguments(fn) &&
						fn.params.every((other) => other.type !== 'RestElement') &&
						(method === 'toSorted' || !param || isTargetKept(param))
					);
				}
				default:
					return false;
			}
		}
	}

	/** Checks a pattern that gets the array. */
	function isTargetKept(pattern: TSESTree.Node): boolean {
		// e.g. `const { length } = list`
		if (pattern.type === 'ArrayPattern' || pattern.type === 'ObjectPattern') return true;
		if (pattern.type !== 'Identifier') return false;
		const variable = findVariable(context, pattern);
		return variable != null && isArrayKept(variable);
	}

	/** Checks whether the parent only reads the value, e.g. `{v}`, `v === x` or `JSON.stringify(v)`. */
	function isRead(node: TSESTree.Node, parent: AnyNode): boolean {
		switch (parent.type) {
			case 'LogicalExpression':
				// e.g. `v ?? x`. An object is truthy, so the left of `v && x` is only tested.
				return parent.operator === '&&' && parent.left === node;
			case 'ConditionalExpression':
				return parent.test === node;
			case 'SequenceExpression':
				return parent.expressions[parent.expressions.length - 1] !== node;
			case 'Property':
				// e.g. `{ [v.key]: x }`. The key becomes a string.
				return parent.computed && parent.key === node;
			case 'MemberExpression':
				// e.g. `x[v.id]`
				return parent.object !== node;
			case 'NewExpression': {
				const name = getGlobalName(parent.callee);
				return parent.callee !== node && name != null && READ_CONSTRUCTORS.has(name);
			}
			case 'CallExpression':
				return parent.callee !== node && isReadArgument(parent, node);
			case 'BinaryExpression': {
				// e.g. `v instanceof C` passes it to `C[Symbol.hasInstance]`.
				// Global classes use the built-in one.
				if (parent.operator !== 'instanceof' || parent.right === node) return true;
				const right = unwrapTS(parent.right);
				return right.type === 'Identifier' && getGlobalName(right) != null;
			}
			case 'AssignmentExpression':
				return !['=', '||=', '&&=', '??='].includes(parent.operator);
			case 'TemplateLiteral':
				// e.g. tag`${v}`. The tag gets the value.
				return parent.parent?.type !== 'TaggedTemplateExpression';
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
				return true;
			case 'SvelteDirectiveKey':
				// e.g. `<div style:color>`. The others, e.g. `use:v`, are functions that get called.
				return parent.parent.type === 'SvelteStyleDirective';
			case 'SvelteMustacheTag': {
				if (isOptionValue(parent)) return false;
				const owner = parent.parent as AnyNode | null;
				return owner?.type !== 'SvelteAttribute' || !isAttributeEscaping(owner);
			}
			case 'SvelteShorthandAttribute':
			case 'SvelteSpreadAttribute':
				return !isAttributeEscaping(parent);
			case 'SvelteDirective':
				// Bindings are writes. The others, e.g. `use:fn={v}`, call functions.
				return parent.kind === 'Class';
			case 'SvelteEachBlock':
				// The key, or `{#each v}` without an item.
				return parent.expression !== node || parent.context == null;
			default:
				return false;
		}
	}

	/** Checks whether the function only reads the argument, e.g. `String(v)`. */
	function isReadArgument(call: TSESTree.CallExpression, node: TSESTree.Node): boolean {
		const callee = unwrapTS(call.callee);
		if (callee.type === 'MemberExpression') {
			const method = getPropertyName(callee) ?? '';
			const object = getKind(callee.object);
			if (
				// e.g. `['a', 'b'].includes(v.type)` or `v.items.indexOf(item)`
				(SEARCH_METHODS.has(method) && object & BUILT_IN) ||
				// e.g. `String(a.id).split(v.separator)`. Methods of strings only read their arguments.
				((READ_METHODS.has(method) || SHARING_METHODS.has(method)) && object & PRIMITIVE)
			) {
				return true;
			}
		}
		const name = getGlobalName(callee);
		if (name == null) return false;
		if (name === 'JSON.stringify') {
			// e.g. `JSON.stringify(v, (key, value) => ...)`. The replacer gets parts of the value.
			const replacer = call.arguments[1] && unwrapTS(call.arguments[1]);
			return (
				call.arguments[0] === node &&
				(replacer == null || replacer.type === 'ArrayExpression' || getKind(replacer) === NULLISH)
			);
		}
		// e.g. `$inspect(v).with(callback)`. The callback gets the value.
		if (name === '$inspect') return call.parent?.type !== 'MemberExpression';
		// e.g. `JSON.parse(text, reviver)`. The result has what the second argument returns.
		return (
			isPrimitiveFunction(name) || (READ_GLOBAL_FUNCTIONS.has(name) && call.arguments[0] === node)
		);
	}

	/** Returns the parent when its value is the same or may be the same, e.g. `v ?? x` or `$derived(v)`. */
	function getSameValue(node: TSESTree.Node, parent: AnyNode): TSESTree.Node | null {
		switch (parent.type) {
			case 'AwaitExpression':
			case 'ChainExpression':
			case 'LogicalExpression':
			case 'ConditionalExpression':
			case 'SequenceExpression':
				return parent;
			case 'CallExpression':
				return parent.arguments[0] === node && getGlobalName(parent.callee) === '$derived'
					? parent
					: null;
			case 'ArrowFunctionExpression':
			case 'ReturnStatement': {
				// e.g. `$derived.by(() => v.a)`
				const fn = getFunction(parent);
				const argument = isInlineFunction(fn) ? wrapTS(fn) : null;
				const call = argument?.parent;
				return call?.type === 'CallExpression' &&
					call.arguments[0] === argument &&
					getGlobalName(call.callee) === '$derived.by'
					? call
					: null;
			}
			default:
				return null;
		}
	}

	/**
	 * Checks every call of the function with `isSafe`, e.g. `f()` for `const f = () => v`.
	 * Event handlers are safe, because nobody uses what they return.
	 * It returns `false` when other code may call the function.
	 */
	function isEveryCallSafe(
		fn: InlineFunction | TSESTree.FunctionDeclaration,
		isSafe: (call: TSESTree.CallExpression) => boolean
	): boolean {
		const variables = new FindVariableContext(context);
		if (fn.type === 'FunctionDeclaration') {
			return fn.id != null && isEveryReferenceSafe(fn.id, isSafe, variables);
		}
		// A named function expression may call itself.
		return !fn.id && isFunctionUseSafe(fn, isSafe, variables);
	}

	function isEveryReferenceSafe(
		id: TSESTree.Identifier,
		isSafe: (call: TSESTree.CallExpression) => boolean,
		variables: FindVariableContext
	): boolean {
		const variable = variables.findVariable(id);
		return (
			isConstant(id, variable) &&
			variable.references.every(
				(reference) =>
					reference.init ||
					isFunctionUseSafe(reference.identifier as TSESTree.Identifier, isSafe, variables)
			)
		);
	}

	function isFunctionUseSafe(
		expression: TSESTree.Node,
		isSafe: (call: TSESTree.CallExpression) => boolean,
		variables: FindVariableContext
	): boolean {
		const node = wrapTS(expression);
		const parent = node.parent as AnyNode | null;
		if (!parent) return false;
		// Attributes may get functions, e.g. `onclick={fn}`.
		if (!parent.type.startsWith('Svelte') && isRead(node, parent)) return true;
		switch (parent.type) {
			case 'ChainExpression':
			case 'ConditionalExpression':
			case 'LogicalExpression':
			case 'SequenceExpression':
				return isFunctionUseSafe(parent, isSafe, variables);
			case 'VariableDeclarator':
				return (
					parent.init === node &&
					parent.id.type === 'Identifier' &&
					isEveryReferenceSafe(parent.id, isSafe, variables)
				);
			case 'CallExpression':
				return parent.callee === node
					? isSafe(parent)
					: parent.arguments[0] === node &&
							CALLBACK_FUNCTIONS.has(getGlobalName(parent.callee) ?? '');
			case 'SvelteMustacheTag':
				return parent.parent.type === 'SvelteAttribute' && isEventHandler(parent.parent);
			case 'SvelteShorthandAttribute':
			case 'SvelteDirective':
				return isEventHandler(parent);
			case 'SvelteFunctionBindingsExpression':
				// e.g. `bind:value={() => v, (value) => (v = value)}`. The element only reads it.
				return isPrimitiveBinding(parent.parent);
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
		return isPartsMutated(
			pattern,
			(key) => (getMemberKind(getKind(value), key) & PRIMITIVE) !== 0,
			callback
		);
	}

	/** Checks a pattern that gets an element of the iterable. */
	function isElementMutated(
		pattern: TSESTree.Node,
		iterable: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		return isPartsMutated(
			pattern,
			(key) => (getMemberKind(getElementKind(iterable), key) & PRIMITIVE) !== 0,
			callback
		);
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
				(IN_PLACE_METHODS.has(name) && getKind(member.object) & NEW_ARRAY)
			) || isUseMutated(call, callback)
		);
	}

	/** Checks `fn(v)`. */
	function isArgumentMutated(
		call: TSESTree.CallExpression,
		node: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		const name = getGlobalName(call.callee);
		if (name == null) return true;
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
		// e.g. `Object.assign({}, v)`. The first argument is changed and returned.
		if (name === 'Object.assign') {
			const [target, ...sources] = call.arguments;
			return (
				target === node ||
				unwrapTS(target).type !== 'ObjectExpression' ||
				!call.arguments.every((argument) => getKind(argument) & DATA) ||
				sources.length === 0 ||
				isUseMutated(call, callback)
			);
		}
		return true;
	}

	/** Checks an object literal that has the object or a part of it, e.g. `{ name: v.name }`. */
	function isObjectMutated(
		object: TSESTree.ObjectExpression,
		member: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		return !isPlainObject(object, member) || isUseMutated(object, callback);
	}

	/** Checks `return v` or `() => v`. */
	function isReturnMutated(node: AnyNode, callback: InlineFunction | null): boolean {
		const fn = getFunction(node);
		// e.g. `v.map((item) => item.a)`. The built-in method gets it, and its result is checked.
		if (fn != null && fn === callback) {
			returningCallbacks.add(callback);
			return false;
		}
		if (!fn) return true;
		// The calls are being checked, e.g. of a recursive function.
		if (returningFunctions.has(fn)) return false;
		returningFunctions.add(fn);
		return !isEveryCallSafe(fn, (call) => !isUseMutated(call, callback));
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
			if (isPrimitivePart && parent.type !== 'ChainExpression') return false;
			if (isRead(node, parent)) return false;
			const result = getSameValue(node, parent);
			if (result) {
				node = result;
				continue;
			}
			switch (parent.type) {
				case 'ArrayExpression':
					// e.g. `[v]`. The result has it.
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
					if (parent.parent.type !== 'ObjectExpression') return true;
					return isObjectMutated(parent.parent, parent, callback);
				case 'MemberExpression': {
					const call = parent.parent;
					if (call?.type === 'CallExpression' && call.callee === parent) {
						return isMethodCallMutated(call, parent, callback);
					}
					isPrimitivePart = (getKind(parent) & PRIMITIVE) !== 0;
					node = parent;
					continue;
				}
				case 'CallExpression':
					// e.g. `v.fn()`
					if (parent.callee === node) return true;
					return isArgumentMutated(parent, node, callback);
				case 'AssignmentExpression':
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
				case 'SvelteEachBlock':
					// e.g. `{#each v as item}`
					return parent.context != null && isElementMutated(parent.context, node, null);
				case 'SvelteAwaitBlock':
					// e.g. `{#await v then value}`. The value is `v` when `v` isn't a promise.
					return parent.then?.value != null && isPatternMutated(parent.then.value, null);
				default:
					return true;
			}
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
		returningFunctions.clear();
		keptFunctions.clear();
		kinds.clear();
		keptArrays.clear();
		const values = getAssignedValues(variable);
		// e.g. `v = count * 2`. A primitive can't be mutated.
		if (values?.every((value) => getKind(value) & PRIMITIVE)) return false;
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
