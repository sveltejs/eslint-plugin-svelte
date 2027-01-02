import type { TSESTree } from '@typescript-eslint/types';
import type { Definition, Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import { createRule } from '../utils/index.js';
import { findVariable, isIn } from '../utils/ast-utils.js';

/** Globals that always hold the same primitive value. */
const CONSTANT_GLOBALS = new Set(['undefined', 'NaN', 'Infinity']);

/**
 * What is known about the value of an expression:
 * - `primitive`: it is always the same primitive value.
 * - `constant`: it is always the same value, but may be an object. Converting an object to a
 *   string or number may call its `toString()` or `valueOf()`, which may read reactive values.
 * - `unknown`: it may read reactive values.
 */
type ValueKind = 'primitive' | 'constant' | 'unknown';

/** Gets what is known about a value that may come from any of the given kinds. */
function combineKinds(kinds: ValueKind[]): ValueKind {
	if (kinds.includes('unknown')) return 'unknown';
	return kinds.includes('constant') ? 'constant' : 'primitive';
}

/** Checks whether the given node is the TypeScript syntax around an expression, e.g. `as`. */
function isTSWrapper(
	node: TSESTree.Node
): node is
	| TSESTree.TSAsExpression
	| TSESTree.TSSatisfiesExpression
	| TSESTree.TSNonNullExpression
	| TSESTree.TSTypeAssertion {
	return (
		node.type === 'TSAsExpression' ||
		node.type === 'TSSatisfiesExpression' ||
		node.type === 'TSNonNullExpression' ||
		node.type === 'TSTypeAssertion'
	);
}

/** Checks whether the given `$derived()` call initializes a destructuring pattern. */
function isDestructured(node: TSESTree.CallExpression): boolean {
	let parent = node.parent;
	while (isTSWrapper(parent)) {
		parent = parent.parent;
	}
	return parent.type === 'VariableDeclarator' && parent.id.type !== 'Identifier';
}

/** Checks whether the given expression is a call of a rune other than `$props()`. */
function isRuneCallExceptProps(node: TSESTree.Node | null): boolean {
	let value = node;
	while (value && isTSWrapper(value)) {
		value = value.expression;
	}
	if (value?.type !== 'CallExpression') {
		return false;
	}
	const { callee } = value;
	// e.g. `$derived.by()`
	const rune = callee.type === 'MemberExpression' ? callee.object : callee;
	return (
		rune.type === 'Identifier' &&
		rune.name.startsWith('$') &&
		(rune !== callee || rune.name !== '$props')
	);
}

/** Binary operators that convert their operands to strings or numbers. */
const CONVERTING_BINARY_OPERATORS = new Set([
	...['+', '-', '*', '/', '%', '**', '<', '<=', '>', '>='],
	...['&', '|', '^', '<<', '>>', '>>>']
]);

/**
 * Checks whether the given reference only reads the variable as a value that is not a function,
 * e.g. by rendering it. Anything else, such as calls, props, event handlers and `return`, may use
 * the variable as a function.
 */
function isNonFunctionUse(identifier: TSESTree.Node): boolean {
	let node = identifier;
	while (node.parent && isTSWrapper(node.parent)) {
		node = node.parent;
	}
	const parent = node.parent as TSESTree.Node | AST.SvelteNode;
	switch (parent.type) {
		case 'SvelteMustacheTag':
			// Attributes may be event handlers or component props.
			return parent.parent.type !== 'SvelteAttribute';
		case 'SvelteIfBlock':
		case 'SvelteEachBlock':
		case 'SvelteKeyBlock':
			return (parent.expression as TSESTree.Node) === node;
		case 'TemplateLiteral':
			return parent.parent?.type !== 'TaggedTemplateExpression';
		case 'UnaryExpression':
			return ['+', '-', '~', '!'].includes(parent.operator);
		case 'BinaryExpression':
			return CONVERTING_BINARY_OPERATORS.has(parent.operator);
		default:
			return false;
	}
}

export default createRule('no-constant-derived', {
	meta: {
		docs: {
			description: 'disallow `$derived()` with an argument that never changes',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			constant:
				'This `$derived()` does not read any reactive values, so it never updates. Use `$state()` instead, or no rune at all if the value is never reassigned.',
			function:
				'This `$derived()` holds the function itself, which never updates. Use `$derived.by()` to derive the value the function returns.',
			useDerivedBy: 'Use `$derived.by()` instead.'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['5'],
				runes: [true, 'undetermined']
			}
		]
	},
	create(context) {
		const sourceCode = context.sourceCode;
		const variableKinds = new Map<Variable, ValueKind>();

		/** Checks whether the given expression evaluates without reading any reactive value. */
		function isConstant(node: TSESTree.Node): boolean {
			return getValueKind(node) !== 'unknown';
		}

		/** Checks whether the given expression always evaluates to the same primitive value. */
		function isPrimitive(node: TSESTree.Node): boolean {
			return getValueKind(node) === 'primitive';
		}

		/**
		 * Gets what is known about the value of the given expression.
		 * Anything that may run user code or read a property, such as calls, `new`,
		 * member access, spread, `in` and `instanceof`, is treated as possibly reactive.
		 * Operators that convert their operands to strings or numbers require primitive operands,
		 * because converting an object may call its `toString()` or `valueOf()`.
		 */
		function getValueKind(node: TSESTree.Node): ValueKind {
			switch (node.type) {
				case 'Literal':
					// RegExp literals create objects.
					return 'regex' in node ? 'constant' : 'primitive';
				case 'ArrowFunctionExpression':
				case 'FunctionExpression':
					return 'constant';
				case 'Identifier':
					return getIdentifierKind(node);
				case 'TemplateLiteral':
					return node.expressions.every(isPrimitive) ? 'primitive' : 'unknown';
				case 'ArrayExpression':
					return node.elements.every((element) => element === null || isConstant(element))
						? 'constant'
						: 'unknown';
				case 'ObjectExpression':
					return node.properties.every(
						(property) =>
							property.type === 'Property' &&
							(!property.computed || isPrimitive(property.key)) &&
							isConstant(property.value)
					)
						? 'constant'
						: 'unknown';
				case 'UnaryExpression':
					if (node.operator === '+' || node.operator === '-' || node.operator === '~') {
						return isPrimitive(node.argument) ? 'primitive' : 'unknown';
					}
					// `!`, `typeof`, `void` and `delete` don't convert the operand.
					return isConstant(node.argument) ? 'primitive' : 'unknown';
				case 'BinaryExpression':
					if (node.operator === '===' || node.operator === '!==') {
						// Strict equality compares objects without converting them.
						return isConstant(node.left) && isConstant(node.right) ? 'primitive' : 'unknown';
					}
					if (node.operator === 'in' || node.operator === 'instanceof') {
						// `in` reads the right operand, which may be a reactive object,
						// and `instanceof` may call the `Symbol.hasInstance` method of the right operand.
						return 'unknown';
					}
					return isPrimitive(node.left) && isPrimitive(node.right) ? 'primitive' : 'unknown';
				case 'LogicalExpression':
					return combineKinds([getValueKind(node.left), getValueKind(node.right)]);
				case 'ConditionalExpression':
					return isConstant(node.test)
						? combineKinds([getValueKind(node.consequent), getValueKind(node.alternate)])
						: 'unknown';
				case 'SequenceExpression':
					// Check each expression once, so that nested sequences don't take exponential time.
					return node.expressions.slice(0, -1).every(isConstant)
						? getValueKind(node.expressions[node.expressions.length - 1])
						: 'unknown';
				default:
					return isTSWrapper(node) ? getValueKind(node.expression) : 'unknown';
			}
		}

		/** Gets what is known about the value the given identifier refers to. */
		function getIdentifierKind(node: TSESTree.Identifier): ValueKind {
			if (node.name.startsWith('$')) {
				// Store subscriptions and runes.
				return 'unknown';
			}
			const variable = findVariable(context, node);
			if (!variable || variable.defs.length === 0) {
				return CONSTANT_GLOBALS.has(node.name) ? 'primitive' : 'unknown';
			}
			return getVariableKind(variable);
		}

		/**
		 * Gets what is known about the value of the given variable.
		 * Only imports and `const` variables whose initializer is constant never change.
		 * Destructured `$props()` and `$state()` objects are unknown because their initializers are calls.
		 */
		function getVariableKind(variable: Variable): ValueKind {
			const cached = variableKinds.get(variable);
			if (cached != null) {
				return cached;
			}
			// Assume the variable is unknown while checking it, in case it refers to itself.
			variableKinds.set(variable, 'unknown');
			const result = combineKinds(variable.defs.map(getDefinitionKind));
			variableKinds.set(variable, result);
			return result;
		}

		/** Gets what is known about the value of the given variable definition. */
		function getDefinitionKind(def: Definition): ValueKind {
			if (def.type === 'ImportBinding') {
				// Imports may be reactive objects, such as a `SvelteURL` exported from a `.svelte.js` module.
				return 'constant';
			}
			if (def.type !== 'Variable' || def.parent.kind !== 'const' || def.node.init == null) {
				return 'unknown';
			}
			const kind = getValueKind(def.node.init);
			if (kind === 'unknown' || def.node.id.type === 'Identifier') {
				return kind;
			}
			// A destructured value is a part of the initializer, which may be an object.
			return 'constant';
		}

		/**
		 * Checks whether the given callee is the `$derived` rune, not a local binding with that name
		 * or a subscription to a store named `derived`.
		 */
		function isDerivedRune(callee: TSESTree.Expression): boolean {
			if (callee.type !== 'Identifier' || callee.name !== '$derived') {
				return false;
			}
			const variable = findVariable(context, callee);
			if (variable?.name === '$derived' && variable.defs.length > 0) {
				return false;
			}
			if (!sourceCode.parserServices?.isSvelte) {
				// Only components can subscribe to stores with `$`.
				return true;
			}
			// Only top-level variables can be subscribed to.
			const store = sourceCode.scopeManager?.scopes
				.find((scope) => scope.type === 'module')
				?.set.get('derived');
			if (!store) {
				return true;
			}
			// Svelte reads `derived` as a store, except in these cases.
			return store.defs.every(
				(def) =>
					(def.type === 'ImportBinding' &&
						def.parent.type === 'ImportDeclaration' &&
						def.parent.source.value === 'svelte/store') ||
					(def.type === 'Variable' && isRuneCallExceptProps(def.node.init))
			);
		}

		/**
		 * Checks whether the declaration the given `$derived()` call initializes is known to use it only
		 * as a value that is not a function, so that it can hold the return value instead.
		 */
		function isUsedOnlyAsNonFunction(node: TSESTree.CallExpression): boolean {
			const declarator = node.parent;
			if (
				declarator.type !== 'VariableDeclarator' ||
				// The type annotation describes the function, not its return value.
				declarator.id.typeAnnotation ||
				declarator.parent.parent?.type === 'ExportNamedDeclaration'
			) {
				return false;
			}
			const { id } = declarator;
			if (id.type !== 'Identifier') {
				// Destructuring reads properties of the function, so the function itself can't be used.
				return true;
			}
			const uses = findVariable(context, id)?.references.filter((ref) => ref.identifier !== id);
			return (
				uses != null &&
				uses.length > 0 &&
				uses.every((ref) => isNonFunctionUse(ref.identifier) && !isIn(ref.identifier, node))
			);
		}

		return {
			CallExpression(node: TSESTree.CallExpression) {
				if (!isDerivedRune(node.callee) || node.arguments.length !== 1) {
					return;
				}
				const argument = node.arguments[0];
				if (argument.type === 'SpreadElement' || !isConstant(argument)) {
					return;
				}
				let value = argument;
				while (isTSWrapper(value)) {
					value = value.expression;
				}
				if (value.type !== 'ArrowFunctionExpression' && value.type !== 'FunctionExpression') {
					// Svelte derives each destructured value by reading it from the argument, and that
					// read may be reactive even if the argument never changes, e.g. through a getter.
					if (!isDestructured(node)) {
						context.report({ node: argument, messageId: 'constant' });
					}
					return;
				}
				const typeArguments =
					node.typeArguments ??
					// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Support old typescript-eslint
					((node as any).typeParameters as TSESTree.TSTypeParameterInstantiation | undefined);
				context.report({
					node: argument,
					messageId: 'function',
					suggest:
						// `$derived.by()` calls the function without arguments or `this`, and the type arguments
						// of `$derived()` or a type assertion describe the function, not its return value.
						argument.type === 'ArrowFunctionExpression' &&
						argument.params.length === 0 &&
						!argument.async &&
						!typeArguments &&
						// Code that uses the variable as a function would break.
						isUsedOnlyAsNonFunction(node)
							? [
									{
										messageId: 'useDerivedBy',
										fix: (fixer) => fixer.insertTextAfter(node.callee, '.by')
									}
								]
							: []
				});
			}
		};
	}
});
