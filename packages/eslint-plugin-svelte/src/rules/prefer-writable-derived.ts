import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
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

/** Methods that change the array, map or set. */
const MUTATING_METHODS = new Set(
	'add clear copyWithin delete fill pop push reverse set shift sort splice unshift'.split(' ')
);

/** Methods that give elements to the callback. */
const CALLBACK_METHODS = new Set(
	(
		'every filter find findIndex findLast findLastIndex flatMap forEach map reduce reduceRight some ' +
		'sort toSorted'
	).split(' ')
);

/** Methods that return an element. */
const ELEMENT_METHODS = new Set('at find findLast get pop shift'.split(' '));

/** Methods that return a new array or an iterator with the same elements. */
const COPY_METHODS = new Set(
	(
		'add concat copyWithin difference drop entries fill filter flat intersection keys next reverse ' +
		'set slice sort splice symmetricDifference take toArray toReversed toSorted toSpliced union ' +
		'values with'
	).split(' ')
);

/** Methods whose result has what the callback returns. */
const MAP_METHODS = new Set('flatMap map reduce reduceRight'.split(' '));

/** Methods that only read their arguments. */
const SEARCH_METHODS = new Set(
	'endsWith get has includes indexOf lastIndexOf localeCompare startsWith'.split(' ')
);

function isCallOf(node: TSESTree.Node | null | undefined, name: string): boolean {
	return (
		node?.type === 'CallExpression' &&
		node.callee.type === 'Identifier' &&
		node.callee.name === name
	);
}

/** Returns the name of a global function or a rune, e.g. `JSON.stringify`. */
function getGlobalName(context: RuleContext, callee: TSESTree.Node): string | null {
	const root = callee.type === 'MemberExpression' ? callee.object : callee;
	if (root.type !== 'Identifier') return null;
	const variable = findVariable(context, root);
	// `findVariable()` also finds `state` for `$state`.
	if (variable?.name === root.name && variable.defs.length > 0) return null;
	return callee.type === 'MemberExpression'
		? `${root.name}.${getPropertyName(callee) ?? ''}`
		: root.name;
}

/** Checks whether the element is a part of the DOM, and not a component, a slot or a custom element. */
function isNativeElement(
	element: AST.SvelteNode
): element is AST.SvelteHTMLElement | AST.SvelteSpecialElement {
	return (
		element.type === 'SvelteElement' &&
		element.kind !== 'component' &&
		/^(?:svelte:(?:body|document|window)|(?!slot$)[^-:]+)$/u.test(element.name.name) &&
		!findAttribute(element, 'is')
	);
}

/** Checks whether the expression always makes a primitive. */
function isPrimitive(context: RuleContext, node: TSESTree.Node): boolean {
	switch (node.type) {
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
			return isPrimitive(context, node.expression);
		case 'BinaryExpression':
		case 'Literal':
		case 'TemplateLiteral':
		case 'UnaryExpression':
			return true;
		case 'Identifier':
			return node.name === 'undefined';
		case 'ConditionalExpression':
			return isPrimitive(context, node.consequent) && isPrimitive(context, node.alternate);
		case 'LogicalExpression':
			// `a && b` is `a` only when `a` is falsy.
			return (
				(node.operator === '&&' || isPrimitive(context, node.left)) &&
				isPrimitive(context, node.right)
			);
		case 'AssignmentExpression':
			// e.g. `a += b`
			return !/^(?:\|\||&&|\?\?)?=$/u.test(node.operator) || isPrimitive(context, node.right);
		case 'CallExpression':
			return /^(?:Array\.isArray|Boolean|JSON\.stringify|Math\.\w+|Number(?:\.\w+)?|Object\.(?:hasOwn|is)|String|is(?:Finite|NaN)|parse(?:Float|Int))$/u.test(
				getGlobalName(context, node.callee) ?? ''
			);
		default:
			return false;
	}
}

/** Checks whether the variable only gets primitives after its declaration. */
function hasOnlyPrimitives(context: RuleContext, variable: Variable): boolean {
	return variable.references.every((reference) => {
		let node = reference.identifier as AnyNode;
		while (node.parent!.type.startsWith('TS')) node = node.parent as AnyNode;
		const parent = node.parent as AnyNode;
		if (parent.type === 'SvelteDirective' && parent.kind === 'Binding') {
			const element = parent.parent.parent;
			return (
				isNativeElement(element) &&
				!/^(?:files|group|this)$/u.test(parent.key.name.name) &&
				element.name.name !== 'select'
			);
		}
		if (parent.type === 'AssignmentExpression' && parent.left === node) {
			return isPrimitive(context, parent);
		}
		return reference.init || !reference.isWrite() || parent.type === 'UpdateExpression';
	});
}

/** Checks whether the function is given to the DOM, which doesn't give the returned value to others. */
function isNativeHandler(fn: AnyNode): boolean {
	let node = fn.parent as AnyNode;
	while (/^Svelte(?:FunctionBindingsExpression|MustacheTag)$/u.test(node.type)) {
		node = node.parent as AnyNode;
	}
	return (
		(node.type === 'SvelteAttribute' ||
			(node.type === 'SvelteDirective' && /^(?:Binding|EventHandler)$/u.test(node.kind))) &&
		isNativeElement(node.parent.parent)
	);
}

/** Removes type wrappers, e.g. `a as T`. */
function unwrapTS(node: TSESTree.Node | null | undefined): TSESTree.Node | null | undefined {
	return node?.type.startsWith('TS') && 'expression' in node
		? unwrapTS(node.expression as TSESTree.Node)
		: node;
}

/** Returns the targets in the pattern, e.g. `a` and `b.c` in `{ a, x: [b.c] }`. */
function getTargets(node: TSESTree.Node | null): TSESTree.Node[] {
	if (!node) return [];
	switch (node.type) {
		case 'ArrayPattern':
			return node.elements.flatMap(getTargets);
		case 'ObjectPattern':
			return node.properties.flatMap((property) =>
				getTargets(property.type === 'Property' ? property.value : property.argument)
			);
		case 'AssignmentPattern':
			return getTargets(node.left);
		case 'RestElement':
			return getTargets(node.argument);
		default:
			return [node];
	}
}

/**
 * Checks whether the object of the variable may be changed. `$state` is deeply reactive but `$derived` is
 * not, so the rewrite would break e.g. `v.a = 1`, `v.push(1)` or `bind:value={v.a}`.
 *
 * It follows the values that share the object. If other code gets a whole variable, e.g. `save(v)` or
 * `<Child {v} />`, it may change the object. A property, e.g. `save(v.id)`, is assumed to be only read.
 */
function isObjectChanged(context: RuleContext, root: Variable): boolean {
	const seen = new Set<Variable>();
	const seenCopies = new Set<Variable>();

	/** `isCopy` means that the value is a new object that has parts of the original one, e.g. `[...v]`. */
	function isVariableChanged(variable: Variable, isCopy: boolean): boolean {
		if (seen.has(variable) || (isCopy && seenCopies.has(variable))) return false;
		(isCopy ? seenCopies : seen).add(variable);
		const [def] = variable.defs;
		return (
			// Others can get exported variables and props.
			def?.parent?.parent?.type === 'ExportNamedDeclaration' ||
			(def?.type === 'Variable' && isCallOf(def.node.init, '$props')) ||
			variable.references.some(
				(reference) =>
					!reference.init && isChanged(reference.identifier as TSESTree.Identifier, isCopy)
			)
		);
	}

	function isTargetChanged(pattern: TSESTree.Node | null, isCopy: boolean): boolean {
		return getTargets(pattern).some((target) => {
			// e.g. `a[0] = v`
			if (target.type === 'MemberExpression') return isContainerChanged(target.object) ?? true;
			if (target.type !== 'Identifier') return true;
			const variable = findVariable(context, target);
			// The name is different for a store, e.g. `$a = v`.
			return (
				variable?.name !== target.name ||
				isVariableChanged(
					variable,
					target.parent?.type === 'RestElement' || (isCopy && target === pattern)
				)
			);
		});
	}

	/** Checks a new local object or array that gets the value. Returns `null` when others may have it. */
	function isContainerChanged(node: TSESTree.Node, isMethod = false): boolean | null {
		const variable = node.type === 'Identifier' ? findVariable(context, node) : null;
		if (!variable) return null;
		// It is already followed, e.g. `const a = v.slice()`.
		if (seenCopies.has(variable)) return false;
		const [def] = variable.defs;
		if (def?.type !== 'Variable' || def.node.id.type !== 'Identifier') return null;
		let init = unwrapTS(def.node.init);
		if (init?.type === 'CallExpression' && isCallOf(init, '$state')) {
			init = unwrapTS(init.arguments[0]);
		}
		const isNew =
			init?.type === 'ArrayExpression' ||
			// Your own methods may change the value.
			(init?.type === 'ObjectExpression' && !isMethod) ||
			(init?.type === 'NewExpression' &&
				/^(?:Array|(?:Svelte|Weak)?(?:Map|Set))$/u.test(context.sourceCode.getText(init.callee)));
		return isNew ? isVariableChanged(variable, true) : null;
	}

	function isMethodChanging(
		call: TSESTree.CallExpression,
		member: TSESTree.MemberExpression,
		isCopy: boolean
	): boolean {
		const name = getPropertyName(member);
		if (name == null || (MUTATING_METHODS.has(name) && !isCopy)) return true;
		const [callback] = call.arguments;
		if (CALLBACK_METHODS.has(name) && callback) {
			if (!('params' in callback)) {
				// e.g. `v.filter(Boolean)`
				if (getGlobalName(context, callback) == null) return true;
			} else {
				const [initial] = name.startsWith('reduce') ? call.arguments.slice(1) : [];
				const seed = initial ? context.sourceCode.getText(initial) : '';
				const isChangedByCallback = callback.params.some((param, i) => {
					if (i > 0 || !seed) return isTargetChanged(param, false);
					// The result of `reduce()`. It is a number, or a new object that may get elements.
					return (
						!/^(?:[\d"'\-`]|false|true)/u.test(seed) &&
						isTargetChanged(param, /^(?:[[{]|new )/u.test(seed))
					);
				});
				if (isChangedByCallback) return true;
			}
		}
		return (
			// `reduce()` without an initial value may return an element.
			((ELEMENT_METHODS.has(name) || (name.startsWith('reduce') && call.arguments.length === 1)) &&
				isChanged(call, false)) ||
			(COPY_METHODS.has(name) && isChanged(call, true))
		);
	}

	/** Checks the variable that gets `value` by `bind:value` of `<select>` or `bind:group`. */
	function isBindingChanged(element: AST.SvelteNode, isWhole: boolean): boolean {
		if (!isNativeElement(element)) return false;
		let owner: AnyNode | null = element;
		if (element.name.name === 'option') {
			while (
				owner &&
				!(owner.type === 'SvelteElement' && owner.kind === 'html' && owner.name.name === 'select')
			) {
				owner = owner.parent as AnyNode | null;
			}
		}
		if (owner?.type !== 'SvelteElement') return false;
		const binding = findBindDirective(owner.startTag, owner === element ? 'group' : 'value');
		const target = unwrapTS(binding?.expression as TSESTree.Node | null | undefined);
		// The rule doesn't follow e.g. `bind:value={form.user}`.
		return target?.type === 'Identifier'
			? isTargetChanged(target, false)
			: Boolean(target) && isWhole;
	}

	/** Checks `fn(v)` and `new Fn(v)`. */
	function isArgumentChanged(
		call: TSESTree.CallExpression | TSESTree.NewExpression,
		argument: TSESTree.Node,
		isCopy: boolean,
		isWhole: boolean
	): boolean {
		const name = getGlobalName(context, call.callee);
		if (name == null) {
			const method =
				call.callee.type === 'MemberExpression' ? getPropertyName(call.callee) : undefined;
			// e.g. `a.concat(v)`
			if (/^(?:concat|toSpliced|with)$/u.test(method ?? '')) return isChanged(call, true);
			// e.g. `a.push(v)`
			if (/^(?:add|fill|push|set|splice|unshift)$/u.test(method ?? '')) {
				const { object } = call.callee as TSESTree.MemberExpression;
				// The rule doesn't follow e.g. `form.items.push(v)`.
				return (
					(isContainerChanged(object, true) ?? (isWhole || object.type === 'MemberExpression')) ||
					(method === 'fill' && isChanged(call, true))
				);
			}
			// `get(v, 'a')` of a library returns a part of `v`.
			const isSearch =
				SEARCH_METHODS.has(method ?? '') && (method !== 'get' || call.arguments.length === 1);
			return isWhole && !isSearch;
		}
		const [target] = call.arguments;
		// These give the object to others.
		if (isWhole && /^(?:Object\.define|Promise\.|Reflect\.(?:define|set))/u.test(name)) return true;
		// Unknown globals may change the object, but built-in ones don't.
		if (
			!/^(?:[$A-Z]|console\.|(?:local|session)Storage\.|encode|is|parse|structured)/u.test(name)
		) {
			return isWhole;
		}
		if (
			/^(?:Object\.(?:assign|define\w+)|Reflect\.(?:define|delete|set)\w*)$/u.test(name) &&
			target === argument &&
			!isCopy
		) {
			return true;
		}
		// e.g. `Object.assign(a, v)`
		const isStored = name === 'Object.assign' && target.type !== 'ObjectExpression';
		if (isStored && (isContainerChanged(target) ?? true)) return true;
		// The result shares nothing with the object.
		if (
			/^(?:\$state\.snapshot|Object\.keys|structuredClone)$/u.test(name) ||
			isPrimitive(context, call)
		) {
			return false;
		}
		if (name === 'Reflect.get') return isChanged(call, false);
		// e.g. `Object.values(v)` has parts of `v`.
		return isChanged(call, isCopy || !/^(?:\$derived|\$state)/u.test(name));
	}

	/** Checks a value that is returned by a function. */
	function isReturnChanged(node: AnyNode, isCopy: boolean, isWhole: boolean): boolean {
		let fn = node;
		while (!fn.type.includes('Function')) {
			if (!fn.parent) return false;
			fn = fn.parent;
		}
		if (isNativeHandler(fn)) return false;
		const call = fn.parent as AnyNode;
		if (call.type !== 'CallExpression' || call.arguments[0] !== fn) return isWhole;
		if (getGlobalName(context, call.callee) === '$derived.by') return isChanged(call, isCopy);
		const method = (call.callee.type === 'MemberExpression' && getPropertyName(call.callee)) || '';
		// `reduce()` returns the result itself.
		if (MAP_METHODS.has(method)) return isChanged(call, isCopy || !method.startsWith('reduce'));
		return isWhole && !CALLBACK_METHODS.has(method);
	}

	/** `isWhole` means that the value is a whole variable, and not only a property, e.g. `v.a ?? ''`. */
	function isChanged(
		node: TSESTree.Node,
		isCopy: boolean,
		isWhole = node.type !== 'MemberExpression'
	): boolean {
		const parent = node.parent as AnyNode;
		// e.g. `v.a` in `v.a = 1`. A property of a copy is not a part of the original object.
		const isPart = !isWhole && !isCopy;
		switch (parent.type) {
			case 'TSAsExpression':
			case 'TSNonNullExpression':
			case 'TSSatisfiesExpression':
			case 'TSTypeAssertion':
			case 'AwaitExpression':
			case 'ChainExpression':
				return isChanged(parent, isCopy, isWhole);
			case 'SequenceExpression':
				return parent.expressions.at(-1) === node && isChanged(parent, isCopy, isWhole);
			case 'ConditionalExpression':
				return parent.test !== node && isChanged(parent, isCopy, isWhole);
			case 'LogicalExpression':
				return (
					(parent.operator !== '&&' || parent.right === node) && isChanged(parent, isCopy, isWhole)
				);
			case 'ArrayExpression':
				return isChanged(parent, true);
			case 'SpreadElement':
				return parent.parent.type === 'CallExpression' || parent.parent.type === 'NewExpression'
					? isArgumentChanged(parent.parent, parent, true, isWhole)
					: isChanged(parent.parent, true);
			case 'PropertyDefinition':
				return parent.value === node && isWhole;
			case 'Property':
				if (parent.parent.type === 'ObjectPattern') return parent.value === node && isPart;
				return parent.value === node && isChanged(parent.parent, true);

			case 'MemberExpression': {
				if (parent.object !== node) return false;
				const user = parent.parent as AnyNode;
				if (user.type === 'CallExpression' && user.callee === parent) {
					return isMethodChanging(user, parent, isCopy);
				}
				// The number of items, but not e.g. `v.length.unit`
				if (
					getPropertyName(parent) === 'length' &&
					user.type !== 'MemberExpression' &&
					!isWriteTarget(parent)
				) {
					return false;
				}
				// Writing a property of a copy is fine, but its value is a part of the original object.
				return !(isCopy && isWriteTarget(parent)) && isChanged(parent, false);
			}
			case 'CallExpression':
			case 'NewExpression':
				return parent.callee !== node && isArgumentChanged(parent, node, isCopy, isWhole);
			case 'YieldExpression':
				return isWhole;
			case 'ArrowFunctionExpression':
			case 'ReturnStatement':
				return isReturnChanged(parent, isCopy, isWhole);

			// Writes and aliases
			case 'ExportSpecifier':
				return parent.exportKind !== 'type' && parent.parent.exportKind !== 'type';
			case 'UpdateExpression':
			case 'ArrayPattern':
			case 'RestElement':
				return isPart;
			case 'UnaryExpression':
				return parent.operator === 'delete';
			case 'AssignmentExpression':
				if (isPart && parent.left === node) return true;
				if (isPrimitive(context, parent)) return false;
				if (parent.left !== node && isTargetChanged(parent.left, isCopy)) return true;
				// e.g. `a = v = {}`. A handler such as `() => (v = {})` doesn't give the value to others.
				return (
					(parent.operator !== '=' || parent.parent.type !== 'ArrowFunctionExpression') &&
					isChanged(parent, isCopy, isWhole)
				);
			case 'AssignmentPattern':
				if (parent.right !== node) return isPart;
				// `constructor(private a = v)` also makes a property.
				return parent.parent.type === 'TSParameterProperty' || isTargetChanged(parent.left, isCopy);
			case 'VariableDeclarator':
				return isTargetChanged(parent.id, isCopy);
			case 'ForInStatement':
				return parent.left === node && isPart;
			case 'ForOfStatement':
				if (parent.left === node) return isPart;
				return isTargetChanged(
					parent.left.type === 'VariableDeclaration' ? parent.left.declarations[0].id : parent.left,
					false
				);

			// The template
			case 'SvelteEachBlock':
				return parent.expression === node && isTargetChanged(parent.context, false);
			case 'SvelteAwaitBlock':
				return isTargetChanged(parent.then?.value ?? null, isCopy);
			case 'SvelteDirective':
				if (parent.kind === 'Binding') return isPart || !isNativeElement(parent.parent.parent);
				return isWhole && /^(?:Action|Animation|Transition)$/u.test(parent.kind);
			case 'SvelteShorthandAttribute':
			case 'SvelteSpreadAttribute':
				return (
					(isWhole && !isNativeElement(parent.parent.parent)) ||
					((parent.type === 'SvelteSpreadAttribute' || parent.key.name === 'value') &&
						isBindingChanged(parent.parent.parent, isWhole))
				);
			case 'SvelteMustacheTag': {
				const attribute = parent.parent;
				if (attribute.type === 'SvelteElement') {
					// The value of `<option>{v}</option>` is `v`.
					return (
						attribute.children.length === 1 &&
						isNativeElement(attribute) &&
						attribute.name.name === 'option' &&
						!findAttribute(attribute, 'value') &&
						!findShorthandAttribute(attribute, 'value') &&
						isBindingChanged(attribute, isWhole)
					);
				}
				// e.g. `label="User: {v}"` is a string.
				if (attribute.type !== 'SvelteAttribute' || attribute.value.length > 1) return false;
				const element = attribute.parent.parent;
				return (
					// e.g. `--color={v}` sets a CSS property.
					(isWhole && !attribute.key.name.startsWith('--') && !isNativeElement(element)) ||
					(attribute.key.name === 'value' && isBindingChanged(element, isWhole))
				);
			}
			default:
				return false;
		}
	}

	return isVariableChanged(root, false);
}

/** Checks whether the expression is written, e.g. `v.a` in `v.a = 1`, `[v.a] = x` or `bind:value={v.a}`. */
function isWriteTarget(node: TSESTree.Node): boolean {
	const parent = node.parent as AnyNode;
	return (
		('left' in parent && parent.left === node && !/^(?:Binary|Logical)/u.test(parent.type)) ||
		/^(?:ArrayPattern|RestElement|UpdateExpression)$/u.test(parent.type) ||
		(parent.type === 'UnaryExpression' && parent.operator === 'delete') ||
		(parent.type === 'SvelteDirective' && parent.kind === 'Binding')
	);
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
		return {
			CallExpression: (node: TSESTree.CallExpression) => {
				if (
					!/^\$effect(?:\.pre)?$/u.test(getGlobalName(context, node.callee) ?? '') ||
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
					(!hasOnlyPrimitives(context, variable!) && isObjectChanged(context, variable!))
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
