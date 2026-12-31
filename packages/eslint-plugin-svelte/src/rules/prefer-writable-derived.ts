import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import { getPropertyName } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import type { RuleContext } from '../types.js';
import { findVariable, getScope } from '../utils/ast-utils.js';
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
	'concat entries filter flat keys reverse slice sort toReversed toSorted toSpliced values with'.split(
		' '
	)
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
		/^(?:svelte:(?:body|document|window)|(?!slot$)[^-:]+)$/u.test(element.name.name)
	);
}

/** Checks whether the expression always makes a primitive. */
function isPrimitive(context: RuleContext, node: TSESTree.Node): boolean {
	switch (node.type) {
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
		case 'CallExpression':
			return /^(?:Boolean|JSON\.stringify|Math\.\w+|Number|String|parseFloat|parseInt)$/u.test(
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
			// e.g. `a += b`
			return !/^(?:\|\||&&|\?\?)?=$/u.test(parent.operator) || isPrimitive(context, parent.right);
		}
		return reference.init || !reference.isWrite() || parent.type === 'UpdateExpression';
	});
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
			if (target.type !== 'Identifier') return true;
			const variable = findVariable(context, target);
			// The name is different for a store, e.g. `$a = v`.
			return (
				variable?.name !== target.name || isVariableChanged(variable, isCopy && target === pattern)
			);
		});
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
				// The first parameter of `reduce()` is the result.
				const skip = name.startsWith('reduce') && call.arguments.length > 1 ? 1 : 0;
				if (callback.params.slice(skip).some((param) => isTargetChanged(param, false))) return true;
			}
		}
		return (
			(ELEMENT_METHODS.has(name) && isChanged(call, false)) ||
			(COPY_METHODS.has(name) && isChanged(call, true))
		);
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
			return isWhole && !SEARCH_METHODS.has(method ?? '');
		}
		if (name === 'Object.assign' && call.arguments[0] === argument && !isCopy) return true;
		// The result shares nothing with the object.
		if (/^(?:\$state\.snapshot|structuredClone)$/u.test(name) || isPrimitive(context, call)) {
			return false;
		}
		// e.g. `Object.values(v)` has parts of `v`.
		return isChanged(call, isCopy || !/^\$(?:derived|state)/u.test(name));
	}

	/** Checks a value that is returned by a function. */
	function isReturnChanged(node: AnyNode, isCopy: boolean, isWhole: boolean): boolean {
		let fn = node;
		while (!fn.type.includes('Function')) {
			if (!fn.parent) return false;
			fn = fn.parent;
		}
		const call = fn.parent as AnyNode;
		if (call.type !== 'CallExpression' || call.arguments[0] !== fn) return isWhole;
		if (getGlobalName(context, call.callee) === '$derived.by') return isChanged(call, isCopy);
		const method = call.callee.type === 'MemberExpression' ? getPropertyName(call.callee) : null;
		return MAP_METHODS.has(method ?? '') && isChanged(call, true);
	}

	function isChanged(node: TSESTree.Node, isCopy: boolean): boolean {
		const parent = node.parent as AnyNode;
		let value = node;
		while ('expression' in value) value = value.expression as TSESTree.Node;
		const isWhole = value.type !== 'MemberExpression';
		// e.g. `v.a` in `v.a = 1`. A property of a copy is not a part of the original object.
		const isPart = !isWhole && !isCopy;
		switch (parent.type) {
			case 'TSAsExpression':
			case 'TSNonNullExpression':
			case 'TSSatisfiesExpression':
			case 'TSTypeAssertion':
			case 'AwaitExpression':
			case 'ChainExpression':
				return isChanged(parent, isCopy);
			case 'ConditionalExpression':
				return parent.test !== node && isChanged(parent, isCopy);
			case 'LogicalExpression':
				return (parent.operator !== '&&' || parent.right === node) && isChanged(parent, isCopy);
			case 'ArrayExpression':
				return isChanged(parent, true);
			case 'SpreadElement':
				return parent.parent.type === 'CallExpression'
					? isArgumentChanged(parent.parent, parent, true, isWhole)
					: isChanged(parent.parent, true);
			case 'Property':
				if (parent.parent.type === 'ObjectPattern') return parent.value === node && isPart;
				return parent.value === node && isChanged(parent.parent, true);

			case 'MemberExpression': {
				if (parent.object !== node) return false;
				const user = parent.parent as AnyNode;
				if (user.type === 'CallExpression' && user.callee === parent) {
					return isMethodChanging(user, parent, isCopy);
				}
				// Writing a property of a copy is fine, but its value is a part of the original object.
				return !(isCopy && isWriteTarget(parent)) && isChanged(parent, false);
			}
			case 'CallExpression':
			case 'NewExpression':
				return parent.callee !== node && isArgumentChanged(parent, node, isCopy, isWhole);
			case 'ArrowFunctionExpression':
			case 'ReturnStatement':
				return isReturnChanged(parent, isCopy, isWhole);

			// Writes and aliases
			case 'UpdateExpression':
			case 'ArrayPattern':
			case 'RestElement':
				return isPart;
			case 'UnaryExpression':
				return parent.operator === 'delete';
			case 'AssignmentExpression':
				if (parent.left !== node) return isTargetChanged(parent.left, isCopy);
				// e.g. `a = v = {}`. A handler such as `() => (v = {})` doesn't give the value to others.
				return (
					isPart ||
					(parent.parent.type !== 'ArrowFunctionExpression' &&
						!isPrimitive(context, parent.right) &&
						isChanged(parent, isCopy))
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
				return parent.kind === 'Action' && isWhole;
			case 'SvelteShorthandAttribute':
			case 'SvelteSpreadAttribute':
				return isWhole && !isNativeElement(parent.parent.parent);
			case 'SvelteMustacheTag': {
				const attribute = parent.parent;
				// e.g. `label="User: {v}"` is a string.
				if (attribute.type !== 'SvelteAttribute' || attribute.value.length > 1) return false;
				const element = attribute.parent.parent;
				return (
					isWhole &&
					// e.g. `--color={v}` sets a CSS property.
					!attribute.key.name.startsWith('--') &&
					// `bind:value` of `<select>` gives the value of `<option>` to another variable.
					(!isNativeElement(element) ||
						(element.name.name === 'option' && attribute.key.name === 'value'))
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
