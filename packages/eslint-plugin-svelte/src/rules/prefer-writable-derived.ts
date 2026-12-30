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

// Array methods whose results share parts of the object, e.g. `v.filter(f)` or `v.slice()`.
const SHARING_METHODS = new Set([
	'at',
	'concat',
	'entries',
	'filter',
	'find',
	'findLast',
	'flat',
	'flatMap',
	'map',
	'reduce',
	'reduceRight',
	'slice',
	'toReversed',
	'toSorted',
	'toSpliced',
	'values',
	'valueOf',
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

// Methods that return primitives. The names are specific enough to trust them on any object.
const PRIMITIVE_METHODS = new Set([
	'charAt',
	'endsWith',
	'every',
	'getTime',
	'includes',
	'indexOf',
	'join',
	'localeCompare',
	'padEnd',
	'padStart',
	'some',
	'startsWith',
	'substring',
	'toFixed',
	'toISOString',
	'toLocaleDateString',
	'toLocaleString',
	'toLocaleTimeString',
	'toLowerCase',
	'toPrecision',
	'toString',
	'toUpperCase',
	'trim',
	'trimEnd',
	'trimStart'
]);

// Array methods that only compare their arguments.
const SEARCH_METHODS = new Set(['includes', 'indexOf', 'lastIndexOf']);

// Global functions that return primitives and don't change their arguments.
const PRIMITIVE_GLOBAL_FUNCTIONS = new Set([
	'Array.isArray',
	'BigInt',
	'Boolean',
	'Date',
	'Date.UTC',
	'Date.parse',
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
	'Reflect.has',
	'String',
	'String.fromCharCode',
	'String.fromCodePoint',
	'Symbol',
	'URL.canParse',
	'alert',
	'atob',
	'btoa',
	'confirm',
	'decodeURI',
	'decodeURIComponent',
	'encodeURI',
	'encodeURIComponent',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt',
	'prompt'
]);

// Global functions that don't change their arguments and return something not shared with them.
const READ_GLOBAL_FUNCTIONS = new Set([
	...PRIMITIVE_GLOBAL_FUNCTIONS,
	'$state.snapshot',
	'JSON.parse',
	'Object.getOwnPropertyNames',
	'Object.keys',
	'Reflect.ownKeys',
	'structuredClone'
]);

// Global objects whose methods don't change their arguments and don't return them.
const READ_GLOBAL_OBJECTS = new Set(['Math', 'console']);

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
const READ_CONSTRUCTORS = new Set([
	'Date',
	'Intl.Collator',
	'Intl.DateTimeFormat',
	'Intl.ListFormat',
	'Intl.NumberFormat',
	'Intl.PluralRules',
	'Intl.RelativeTimeFormat',
	'RegExp',
	'URL',
	'URLSearchParams'
]);

// Bindings of native elements that write only primitives. `value` of `<select>` is not one of them.
const PRIMITIVE_BINDINGS = new Set([
	'checked',
	'clientHeight',
	'clientWidth',
	'currentTime',
	'duration',
	'ended',
	'indeterminate',
	'innerHTML',
	'innerHeight',
	'innerText',
	'innerWidth',
	'muted',
	'naturalHeight',
	'naturalWidth',
	'offsetHeight',
	'offsetWidth',
	'online',
	'open',
	'outerHeight',
	'outerWidth',
	'paused',
	'playbackRate',
	'readyState',
	'scrollX',
	'scrollY',
	'seeking',
	'textContent',
	'value',
	'videoHeight',
	'videoWidth',
	'volume'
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

// Special elements that stand for native objects.
const GLOBAL_ELEMENTS = new Set(['svelte:body', 'svelte:document', 'svelte:window']);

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
	if (element.type !== 'SvelteElement') return true;
	if (element.kind === 'special') return !GLOBAL_ELEMENTS.has(element.name.name);
	if (element.kind !== 'html') return true;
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

	/** Returns the initial value of a variable that never gets another value. */
	function getConstantValue(
		node: TSESTree.Identifier,
		variables: FindVariableContext
	): { init: TSESTree.Expression; variable: Variable } | null {
		const variable = variables.findVariable(node);
		const def = variable?.defs[0];
		if (
			!variable ||
			variable.defs.length !== 1 ||
			def?.type !== 'Variable' ||
			def.node.id.type !== 'Identifier' ||
			!def.node.init ||
			variable.references.some((reference) => !reference.init && reference.isWrite())
		) {
			return null;
		}
		return { init: def.node.init, variable };
	}

	/**
	 * Checks whether the iterable has `[key, value]` pairs whose keys are strings or numbers,
	 * e.g. `Object.entries(v)` or `v.entries()`.
	 */
	function hasEntries(
		expression: TSESTree.Node,
		variables = new FindVariableContext(context)
	): boolean {
		const node = unwrapTS(expression);
		if (node.type === 'ChainExpression') return hasEntries(node.expression, variables);
		if (node.type === 'Identifier') {
			const constant = getConstantValue(node, variables);
			return constant != null && hasEntries(constant.init, variables);
		}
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
		if (name === '$derived' || (name === 'Array.from' && node.arguments.length === 1)) {
			return node.arguments.length > 0 && hasEntries(node.arguments[0], variables);
		}
		const callee = unwrapTS(node.callee);
		if (callee.type !== 'MemberExpression' || callee.computed) return false;
		const method = getPropertyName(callee);
		return (
			(method === 'entries' && node.arguments.length === 0) ||
			(['filter', 'slice', 'toReversed', 'toSorted'].includes(method!) &&
				hasEntries(callee.object, variables))
		);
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
			case 'CallExpression':
				return isPartOfObject(node.callee, variables);
			case 'Identifier': {
				const variable = variables.findVariable(node);
				if (!variable || !visited.has(variable)) return false;
				if (variable === stateVariable) return true;
				if (variable.references.some((reference) => !reference.init && reference.isWrite())) {
					return false;
				}
				const [def] = variable.defs;
				// e.g. `item` in `{#each v as item}` or `v.filter((item) => ...)`
				if (def?.type === 'Parameter') return true;
				return (
					def?.type === 'Variable' &&
					def.node.id.type === 'Identifier' &&
					def.node.init != null &&
					isPartOfObject(def.node.init, variables)
				);
			}
			default:
				return false;
		}
	}

	/**
	 * Checks whether the node is a string or an array literal, or a constant that has an array literal
	 * and is only read.
	 */
	function isLiteralList(expression: TSESTree.Node): boolean {
		const node = unwrapTS(expression);
		if (
			node.type === 'ArrayExpression' ||
			node.type === 'TemplateLiteral' ||
			(node.type === 'Literal' && typeof node.value === 'string')
		) {
			return true;
		}
		if (node.type !== 'Identifier') return false;
		const constant = getConstantValue(node, new FindVariableContext(context));
		return (
			constant != null &&
			unwrapTS(constant.init).type === 'ArrayExpression' &&
			constant.variable.references.every((reference) => {
				if (reference.init) return true;
				// Any other use may replace its methods, e.g. `list.includes = fn` or `f(list)`.
				const list = wrapTS(reference.identifier as TSESTree.Identifier);
				const member = list.parent;
				if (member?.type !== 'MemberExpression' || member.object !== list) {
					return false;
				}
				const call = member.parent;
				return (
					call.type === 'CallExpression' &&
					call.callee === member &&
					SEARCH_METHODS.has(getPropertyName(member) ?? '')
				);
			})
		);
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
					def.node.parent?.parent?.type === 'ExportNamedDeclaration' ||
					def.node.parent?.type === 'ExportNamedDeclaration' ||
					// e.g. `picked = v` with `let { picked } = $props()`. A custom element exposes it.
					isPropsPattern(def.name) ||
					// e.g. `item = v` for a parameter. It may be returned to a built-in method.
					// (`{#each}` items and `{:then}` values are parameters of the block, too.)
					(def.type === 'Parameter' && !isBlockVariable(def) && def.node !== callback)
			) ||
			variable.references.some((reference) => {
				if (reference.init) return false;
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
				if (variable == null) return true;
				return isVariableMutated(variable, callback);
			}
			case 'ObjectPattern':
				return pattern.properties.some((property) => {
					if (property.type === 'RestElement') return isPatternMutated(property, callback);
					// e.g. `const { length } = v`. It is a number.
					if (getPropertyName(property) === 'length' && isPlainTarget(property.value)) return false;
					return isPatternMutated(property.value, callback);
				});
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

	/** Checks a pattern that gets an element of the iterable. */
	function isElementMutated(
		pattern: TSESTree.Node,
		iterable: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		// e.g. `[key, value]` for `Object.entries(v)`. The key is not a part of the object.
		if (
			pattern.type === 'ArrayPattern' &&
			pattern.elements[0] != null &&
			isPlainTarget(pattern.elements[0]) &&
			hasEntries(iterable)
		) {
			return pattern.elements
				.slice(1)
				.some((element) => element != null && isPatternMutated(element, callback));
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
		if (
			fn.params.some((param, i) => {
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
		if (hasInitialValue && isPatternMutated(fn.params[0], fn)) return 'mutated';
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
		if (CALLBACK_METHODS.has(name) && first) {
			const hasInitialValue = name.startsWith('reduce') && call.arguments.length > 1;
			const result = checkCallback(
				first,
				member.object,
				hasInitialValue
					? 'reduce-with-initial'
					: name.startsWith('reduce')
						? 'reduce'
						: name === 'toSorted'
							? 'sort'
							: 'each'
			);
			if (result === 'mutated') return true;
			// e.g. `v.map((item) => item.name.trim())`. The result doesn't have the elements.
			if (result === 'unused' && (MAPPING_METHODS.has(name) || hasInitialValue)) return false;
		}
		if (READ_METHODS.has(name)) return false;
		if (SHARING_METHODS.has(name)) return isUseMutated(call, callback);
		return true;
	}

	/** Checks `fn(v)`. */
	function isArgumentMutated(
		call: TSESTree.CallExpression,
		node: TSESTree.Node,
		callback: InlineFunction | null
	): boolean {
		const callee = unwrapTS(call.callee);
		if (
			callee.type === 'MemberExpression' &&
			SEARCH_METHODS.has(getPropertyName(callee) ?? '') &&
			(isLiteralList(callee.object) || isPartOfObject(callee.object))
		) {
			// e.g. `['a', 'b'].includes(v.type)` or `v.items.indexOf(item)`
			return false;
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
		if (name === 'Array.from' || name === 'Object.groupBy' || name === 'Map.groupBy') {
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
					// e.g. `{ ...helper, a: v }`. `helper` may have methods.
					node.properties.some((prop) => prop.type === 'SpreadElement' && prop !== member))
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
				case 'CallExpression': {
					const name = getGlobalName(parent.callee);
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
		return true;
	}

	/**
	 * Checks what is done with an expression that has the object or a part of it.
	 * `callback` is the callback whose parameter the expression comes from.
	 */
	function isUseMutated(expression: TSESTree.Node, callback: InlineFunction | null): boolean {
		let node: TSESTree.Node = expression;
		// `true` for `v.length`, which is a number. Only a write to it changes the object.
		let isLength = false;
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
			if (isLength && parent.type !== 'MemberExpression' && parent.type !== 'ChainExpression') {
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
					// e.g. `Array.from({ length: v.count })`
					if (
						getPropertyName(parent) === 'length' &&
						parent.parent.parent.type === 'CallExpression' &&
						getGlobalName(parent.parent.parent.callee) === 'Array.from'
					) {
						return false;
					}
					return isObjectMutated(parent.parent, parent, callback);
				case 'MethodDefinition':
				case 'PropertyDefinition':
					return !parent.computed || parent.key !== node;
				case 'MemberExpression': {
					// e.g. `x[v.id]`
					if (parent.object !== node) return false;
					const call = parent.parent;
					if (call?.type === 'CallExpression' && call.callee === parent) {
						return isMethodCallMutated(call, parent, callback);
					}
					isLength = getPropertyName(parent) === 'length';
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
					if (isPatternMutated(parent.left, callback)) return true;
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
					return parent.init !== node || isPatternMutated(parent.id, callback);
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
	function isPrimitive(expression: TSESTree.Node): boolean {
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
				return (node.operator === '&&' || isPrimitive(node.left)) && isPrimitive(node.right);
			case 'ConditionalExpression':
				return isPrimitive(node.consequent) && isPrimitive(node.alternate);
			case 'SequenceExpression':
				return isPrimitive(node.expressions[node.expressions.length - 1]);
			case 'Identifier':
				return node.name === 'undefined' && getGlobalName(node) != null;
			case 'CallExpression': {
				const name = getGlobalName(node.callee);
				if (name != null && (name === 'JSON.stringify' || isPrimitiveFunction(name))) return true;
				// e.g. `name.trim()`
				const callee = unwrapTS(node.callee);
				return (
					callee.type === 'MemberExpression' && PRIMITIVE_METHODS.has(getPropertyName(callee) ?? '')
				);
			}
			case 'ChainExpression':
				return isPrimitive(node.expression);
			case 'MemberExpression':
				return getPropertyName(node) === 'length';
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
			if (getPropertyName(property) === 'toJSON') return true;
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
		if (values?.every(isPrimitive)) return false;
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
