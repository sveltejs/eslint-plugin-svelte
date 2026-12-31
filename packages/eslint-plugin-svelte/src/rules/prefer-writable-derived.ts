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
const MUTATING_METHODS =
	/^(?:add|clear|copyWithin|delete|fill|pop|push|reverse|set\w*|shift|sort|splice|unshift)$/u;

/** Methods that return a new array or an iterator with the same elements. */
const COPY_METHODS =
	/^(?:concat|difference|drop|entries|filter|flat|intersection|keys|reverse|slice|sort|splice|symmetricDifference|take|toArray|toReversed|toSorted|toSpliced|union|values|with)$/u;

/** Methods that give elements to the callback. */
const CALLBACK_METHODS =
	/^(?:every|filter|find(?:Last)?(?:Index)?|flatMap|forEach|map|reduce(?:Right)?|some|sort|toSorted)$/u;

/** Methods that return a primitive. */
const PRIMITIVE_METHODS =
	/^(?:endsWith|every|find(?:Last)?Index|get(?:Date|Day|FullYear|Hours|Minutes|Month|Seconds|Time)|has|includes|indexOf|join|lastIndexOf|localeCompare|replace(?:All)?|some|startsWith|substring|to(?:Fixed|\w*String|\w+Case)|trim(?:End|Start)?)$/u;

/** Parents that only read the value. */
const READING_PARENTS =
	/^(?:BinaryExpression|DoWhileStatement|ExpressionStatement|ForStatement|IfStatement|Switch(?:Case|Statement)|TemplateLiteral|TSType(?:Predicate|Query)|TSQualifiedName|WhileStatement|Svelte(?:DebugTag|DirectiveKey|Element|IfBlock|KeyBlock|MemberExpressionName|SpecialDirective|StyleDirective))$/u;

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
		case 'TSAsExpression':
		case 'TSNonNullExpression':
			return getTargets(node.expression);
		default:
			return [node];
	}
}

/**
 * Checks whether the code only reads the object of the variable. `$state` is deeply reactive but `$derived`
 * is not, so the rewrite would break e.g. `v.a = 1`, `v.push(1)` or `bind:value={v.a}`.
 *
 * It follows the values that share the object, and returns `false` for any use that it doesn't know.
 * `isCopy` means that the value is a new object that has parts of the original one, e.g. `[...v]`.
 */
function isOnlyRead(context: RuleContext, root: Variable): boolean {
	const seen = new Set<Variable>();
	const seenCopies = new Set<Variable>();

	function isVariableRead(variable: Variable, isCopy: boolean): boolean {
		if (seen.has(variable) || (isCopy && seenCopies.has(variable))) return true;
		(isCopy ? seenCopies : seen).add(variable);
		const [def] = variable.defs;
		return (
			// Others can get exported variables and props.
			def?.parent?.parent?.type !== 'ExportNamedDeclaration' &&
			!(def?.type === 'Variable' && isCallOf(def.node.init, '$props')) &&
			variable.references.every((reference) => {
				const node = reference.identifier as TSESTree.Identifier;
				const isAssigned = node.parent.type === 'AssignmentExpression';
				return reference.init || (reference.isWriteOnly() && !isAssigned) || isRead(node, isCopy);
			})
		);
	}

	function isTargetRead(pattern: TSESTree.Node | null, isCopy: boolean): boolean {
		return getTargets(pattern).every((target) => {
			// e.g. `a[0] = v`
			if (target.type === 'MemberExpression') return isContainerRead(target.object);
			const variable = target.type === 'Identifier' ? findVariable(context, target) : null;
			// The name is different for a store, e.g. `$a = v`.
			return (
				variable?.name === (target as TSESTree.Identifier).name &&
				isVariableRead(
					variable,
					target.parent?.type === 'RestElement' || (isCopy && target === pattern)
				)
			);
		});
	}

	/** Checks a local array, map, set or object that gets the value. */
	function isContainerRead(node: TSESTree.Node, isMethod = false): boolean {
		const variable = node.type === 'Identifier' ? findVariable(context, node) : null;
		if (!variable) return false;
		// It is already followed, e.g. `const a = v.slice()`.
		if (seenCopies.has(variable)) return true;
		const [def] = variable.defs;
		return (
			def?.type === 'Variable' &&
			isNewContainer(def.node.init) &&
			// Your own methods may change the value.
			!(
				isMethod && /^(?:\$state(?:<.*?>)?\()?\{/u.test(context.sourceCode.getText(def.node.init!))
			) &&
			isVariableRead(variable, true)
		);
	}

	function isNewContainer(node: TSESTree.Node | null): boolean {
		return /^(?:\$state(?:<.*?>)?\()?(?:[[{]|new (?:FormData|Headers|(?:Svelte)?(?:Map|Set|URLSearchParams))\b)/u.test(
			node ? context.sourceCode.getText(node) : ''
		);
	}

	/** Checks `v.method()`. */
	function isMethodRead(
		call: TSESTree.CallExpression,
		name: string | null,
		isCopy: boolean
	): boolean {
		if (name == null || (!isCopy && MUTATING_METHODS.test(name))) return false;
		const [callback, seed] = call.arguments;
		const isReduce = name.startsWith('reduce');
		if (CALLBACK_METHODS.test(name) && callback) {
			if (!('params' in callback)) {
				// e.g. `v.filter(Boolean)`
				if (getGlobalName(context, callback) == null) return false;
			} else if (
				!callback.params.every((param, i) => {
					if (isReduce && i === 0 && seed) {
						return (
							(seed.type === 'Literal' && seed.value != null) ||
							isTargetRead(param, isNewContainer(seed))
						);
					}
					// The second one is an index, except for these methods.
					return (
						(i === 1 && !/^(?:forEach|reduce|sort|toSorted)/u.test(name)) ||
						// The last one is the array itself.
						isTargetRead(param, isCopy && i === (isReduce ? 3 : 2))
					);
				})
			) {
				return false;
			}
			// The result has only what the callback returns.
			if (/^(?:flatMap|map)$/u.test(name) || (isReduce && seed)) return true;
		}
		return PRIMITIVE_METHODS.test(name) || isRead(call, COPY_METHODS.test(name));
	}

	/** Checks `fn(v)` and `new Fn(v)`. */
	function isArgumentRead(
		call: TSESTree.CallExpression | TSESTree.NewExpression,
		isCopy: boolean,
		isWhole: boolean
	): boolean {
		const name = getGlobalName(context, call.callee);
		if (name == null) {
			const method =
				(call.callee.type === 'MemberExpression' && getPropertyName(call.callee)) || '';
			// e.g. `a.concat(v)`
			if (/^(?:concat|toSpliced|with)$/u.test(method)) return isRead(call, true);
			// e.g. `a.push(v)`
			if (/^(?:add|fill|push|set|splice|unshift)$/u.test(method)) {
				return isContainerRead((call.callee as TSESTree.MemberExpression).object, true);
			}
			return !isWhole || PRIMITIVE_METHODS.test(method);
		}
		if (/^(?:\$derived|\$state|Promise\.resolve)$/u.test(name)) {
			return isRead(call, isCopy, isWhole);
		}
		if (
			/^(?:Array\.(?:from|of)|(?:Map|Object)\.groupBy|Object\.(?:entries|fromEntries|values)|Promise\.all|(?:Svelte)?(?:Map|Set))$/u.test(
				name
			) ||
			(name === 'Object.assign' && call.arguments[0].type === 'ObjectExpression')
		) {
			return (
				call.arguments.every(
					(fn) => !('params' in fn) || fn.params.slice(0, 1).every((p) => isTargetRead(p, false))
				) && isRead(call, true)
			);
		}
		return (
			isPrimitive(context, call) ||
			/^(?:\$state\.snapshot|\$inspect|Object\.keys|structuredClone|Date|URL(?:SearchParams)?|encodeURI(?:Component)?|(?:console|localStorage|sessionStorage)\.\w+)$/u.test(
				name
			) ||
			(!isWhole && !/^(?:Object|Reflect)\./u.test(name))
		);
	}

	/** Checks a value that is returned by a function. */
	function isReturnRead(node: AnyNode, isCopy: boolean, isWhole: boolean): boolean {
		let fn = node;
		while (!fn.type.includes('Function')) fn = fn.parent as AnyNode;
		const call = fn.parent as AnyNode;
		// e.g. `<input bind:value={() => v, set} />`
		if (call.type === 'SvelteFunctionBindingsExpression') {
			return isNativeElement((call.parent as AST.SvelteDirective).parent.parent);
		}
		if (call.type === 'CallExpression') {
			if (getGlobalName(context, call.callee) === '$derived.by') return isRead(call, isCopy);
			const method =
				(call.callee.type === 'MemberExpression' && getPropertyName(call.callee)) || '';
			if (method.startsWith('reduce')) return isRead(call, isCopy);
			if (/^(?:flatMap|from|map)$/u.test(method)) return isRead(call, true);
			if (CALLBACK_METHODS.test(method)) return true;
		}
		return !isWhole;
	}

	/** Checks the variable that gets the value of `<option>` or `bind:group`. */
	function isBindingRead(element: AST.SvelteNode): boolean {
		const isOption = element.type === 'SvelteElement' && getName(element) === 'option';
		let owner: AnyNode | null = element;
		if (isOption) {
			while (owner && !(owner.type === 'SvelteElement' && getName(owner) === 'select')) {
				owner = owner.parent as AnyNode | null;
			}
		}
		if (owner?.type !== 'SvelteElement') return true;
		const binding = findBindDirective(owner.startTag, isOption ? 'value' : 'group');
		return !binding || isTargetRead(binding.expression as TSESTree.Node | null, false);
	}

	/** `isWhole` means that the value is a whole variable, and not only a property, e.g. `v.a ?? ''`. */
	function isRead(
		node: TSESTree.Node,
		isCopy: boolean,
		isWhole = node.type !== 'MemberExpression'
	): boolean {
		const parent = node.parent as AnyNode;
		if (READING_PARENTS.test(parent.type)) return true;
		switch (parent.type) {
			case 'TSAsExpression':
			case 'TSNonNullExpression':
			case 'TSSatisfiesExpression':
			case 'AwaitExpression':
			case 'ChainExpression':
				return isRead(parent, isCopy, isWhole);
			case 'ConditionalExpression':
				return parent.test === node || isRead(parent, isCopy, isWhole);
			case 'LogicalExpression':
				return (
					(parent.operator === '&&' && parent.left === node) || isRead(parent, isCopy, isWhole)
				);
			case 'UnaryExpression':
				return parent.operator !== 'delete';
			case 'UpdateExpression':
				return isWhole;
			case 'ArrayExpression':
				return isRead(parent, true);
			case 'SpreadElement':
				return parent.parent.type === 'CallExpression' || parent.parent.type === 'NewExpression'
					? isArgumentRead(parent.parent, true, isWhole)
					: isRead(parent.parent, true);
			case 'Property':
				if (parent.value !== node) return true;
				return parent.parent.type === 'ObjectExpression' && isRead(parent.parent, true);
			case 'MemberExpression': {
				if (parent.object !== node) return true;
				const user = parent.parent as AnyNode;
				if (user.type === 'CallExpression' && user.callee === parent) {
					return isMethodRead(user, getPropertyName(parent), isCopy);
				}
				const isWritten =
					(user.type === 'AssignmentExpression' && user.left === parent) ||
					user.type === 'UpdateExpression' ||
					(user.type === 'SvelteDirective' &&
						user.kind === 'Binding' &&
						isNativeElement(user.parent.parent)) ||
					(user.type === 'UnaryExpression' && user.operator === 'delete');
				// A property of a copy is not a part of the original object.
				if (isWritten) return isCopy;
				// The number of items, but not e.g. `v.length.unit`
				if (
					getPropertyName(parent) === 'length' &&
					(isWhole || isCopy) &&
					user.type !== 'MemberExpression'
				) {
					return true;
				}
				return isRead(parent, false);
			}
			case 'CallExpression':
			case 'NewExpression':
				return parent.callee !== node && isArgumentRead(parent, isCopy, isWhole);
			case 'ArrowFunctionExpression':
			case 'ReturnStatement':
				return isReturnRead(parent, isCopy, isWhole);
			case 'AssignmentExpression': {
				if (parent.left === node && !isWhole) return false;
				if (isPrimitive(context, parent)) return true;
				if (parent.right === node && !isTargetRead(parent.left, isCopy)) return false;
				let user = parent.parent as AnyNode;
				while (/^(?:Conditional|Logical)Expression$/u.test(user.type)) {
					user = user.parent as AnyNode;
				}
				// A handler such as `() => (v = {})` doesn't give the value to others.
				return (
					(parent.operator === '=' && user.type === 'ArrowFunctionExpression') ||
					isRead(parent, isCopy, isWhole)
				);
			}
			case 'AssignmentPattern':
				return (
					parent.right === node &&
					parent.parent.type !== 'TSParameterProperty' &&
					isTargetRead(parent.left, isCopy)
				);
			case 'VariableDeclarator':
				return isTargetRead(parent.id, isCopy);
			case 'ForInStatement':
				return parent.right === node;
			case 'ForOfStatement':
				return (
					parent.right === node &&
					isTargetRead(
						parent.left.type === 'VariableDeclaration'
							? parent.left.declarations[0].id
							: parent.left,
						false
					)
				);

			// The template
			case 'SvelteEachBlock': {
				if (parent.expression !== node) return true;
				// The key of `Object.entries(v)` is a string.
				const isEntries =
					node.type === 'CallExpression' &&
					parent.context?.type === 'ArrayPattern' &&
					getGlobalName(context, node.callee) === 'Object.entries';
				return isTargetRead(
					isEntries ? (parent.context as TSESTree.ArrayPattern).elements[1] : parent.context,
					false
				);
			}
			case 'SvelteAwaitBlock':
				return isTargetRead(parent.then?.value ?? null, isCopy);
			case 'SvelteDirective':
				if (parent.kind === 'Binding') {
					return isWhole && isNativeElement(parent.parent.parent);
				}
				return !isWhole || !/^(?:Action|Animation|Transition)$/u.test(parent.kind);
			case 'SvelteShorthandAttribute':
			case 'SvelteSpreadAttribute':
				return isNativeElement(parent.parent.parent)
					? isBindingRead(parent.parent.parent)
					: !isWhole;
			case 'SvelteMustacheTag': {
				const owner = parent.parent;
				if (owner.type === 'SvelteAttribute') {
					// e.g. `label="User: {v}"` is a string, and `--color={v}` sets a CSS property.
					if (owner.value.length > 1 || owner.key.name.startsWith('--')) return true;
					if (!isNativeElement(owner.parent.parent)) return !isWhole;
					return owner.key.name !== 'value' || isBindingRead(owner.parent.parent);
				}
				// The value of `<option>{v}</option>` is `v`.
				return (
					owner.type !== 'SvelteElement' ||
					getName(owner) !== 'option' ||
					owner.children.length > 1 ||
					Boolean(findAttribute(owner, 'value') ?? findShorthandAttribute(owner, 'value')) ||
					isBindingRead(owner)
				);
			}
			default:
				return false;
		}
	}

	return isVariableRead(root, false);
}

function getName(element: AST.SvelteElement): string | null {
	return element.name.type === 'SvelteName' ? element.name.name : null;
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
					(!hasOnlyPrimitives(context, variable!) && !isOnlyRead(context, variable!))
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
