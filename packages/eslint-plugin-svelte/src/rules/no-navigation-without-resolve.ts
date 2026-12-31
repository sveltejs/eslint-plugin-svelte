import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type * as TS from 'typescript';
import { getPropertyName, ReferenceTracker } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, getScope, iterateIdentifiers } from '../utils/ast-utils.js';
import { type TSTools, getTypeScriptTools } from '../utils/ts-utils/index.js';
import type { RuleContext } from '../types.js';

/**
 * What an expression can be, as far as the code shows it directly. Everything else is `unknown`.
 */
type Url =
	/** `complete` is false if something that is not known follows the text. */
	| { kind: 'text'; text: string; complete: boolean }
	/** A value from `$app/paths`. Any text may follow it if `open` is true. */
	| { kind: 'resolved'; open: boolean }
	/** A path was added after `resolve()`. */
	| { kind: 'appended' }
	| { kind: 'nullish' }
	| { kind: 'unknown' };

const UNKNOWN: Url = { kind: 'unknown' };
const NULLISH: Url = { kind: 'nullish' };

/** Whether any text may follow each value from `$app/paths`: only `resolve()` checks the route. */
const PATHS_EXPORTS = new Map([
	['resolve', false],
	['resolveRoute', false],
	['asset', true],
	['base', true],
	['assets', true]
]);

/** More combinations of values than this are not followed. */
const MAX_COMBINATIONS = 100;

type Problem = 'missing' | 'appended' | 'unverified';

function problemOf(url: Url, isLink: boolean): Problem | null {
	switch (url.kind) {
		case 'text': {
			// Browsers ignore these characters.
			// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
			const text = url.text.replace(/^[\u0000-\u0020]+|[\t\n\r]/gu, '');
			if (/^[#?]/u.test(text) || (text === '' && url.complete)) return null;
			if (/^(?:[a-z][\d+\-.a-z]*:|[/\\]{2})/iu.test(text)) return isLink ? null : 'unverified';
			return /^[/\\]/u.test(text) ? 'missing' : 'unverified';
		}
		case 'appended':
			return 'appended';
		case 'unknown':
			return 'unverified';
		default:
			return null;
	}
}

/** Whether all of the URLs that do not use `resolve()` need it, or none of them. */
function areAlike(urls: Url[]): boolean {
	const others = urls.filter((url) => url.kind === 'text' || url.kind === 'unknown');
	return new Set(others.map((url) => problemOf(url, true))).size <= 1;
}

function hasExternalToken(rel: Url): boolean | null {
	if (rel.kind === 'nullish') return false;
	if (rel.kind !== 'text') return null;
	// The last token can continue in the part that is not known.
	const tokens = rel.text.split(/\s+/u);
	if (rel.complete) return tokens.includes('external');
	return tokens.slice(0, -1).includes('external') ? true : null;
}

// ----------------------------------------------------------------------------
// Values
// ----------------------------------------------------------------------------

function textOf(text: string): Url {
	return { kind: 'text', text, complete: true };
}

function unique(urls: Url[]): Url[] {
	return [...new Map(urls.map((url) => [JSON.stringify(url), url])).values()];
}

/** `left + right`. Only the start of a URL matters, and what follows `resolve()`. */
function append(left: Url, right: Url): Url {
	if (left.kind === 'text') {
		if (!left.complete) return left;
		if (right.kind === 'text') return { ...right, text: left.text + right.text };
		if (left.text.trim() !== '') return { ...left, complete: false };
		return right.kind === 'nullish' ? UNKNOWN : right;
	}
	if (left.kind === 'resolved' && !left.open) {
		if (right.kind === 'text') {
			if (right.text.trim() === '') return right.complete ? left : UNKNOWN;
			return /^[#?]/u.test(right.text) ? { kind: 'resolved', open: true } : { kind: 'appended' };
		}
		return right.kind === 'resolved' ? { kind: 'appended' } : UNKNOWN;
	}
	return left.kind === 'nullish' ? UNKNOWN : left;
}

function concat(parts: Url[][]): Url[] {
	return parts.reduce(
		(left, right) => {
			const isTooMany = left.length > 1 && left.length * right.length > MAX_COMBINATIONS;
			const followers = isTooMany ? [UNKNOWN] : right;
			return unique(left.flatMap((url) => followers.map((follower) => append(url, follower))));
		},
		[textOf('')]
	);
}

/** Where the value of a variable is written: `init`, each item of it if `each`, then the `path`. */
type Binding = { init: TSESTree.Expression; each: boolean; path: string[] };

/** An expression that a value can come from, or null if it is not known. */
type Source = TSESTree.Expression | null;

/**
 * Reads the values of expressions. It follows only what cannot change: variables without a
 * reassignment, and object and array literals that are only read.
 */
class UrlEvaluator {
	private readonly context: RuleContext;

	private readonly tsTools: TSTools | null;

	private readonly urls = new Map<TSESTree.Node, Url[]>();

	private readonly variables = new Map<TSESTree.Node, Variable | null>();

	private readonly sources = new Map<Variable, Source[]>();

	private readonly pathsExports = new Map<Variable, string | null>();

	private readonly literals = new Map<TSESTree.Node, (LiteralObject | null)[]>();

	private readonly neverChanged = new Map<Variable, boolean>();

	private readonly onlyRead = new Map<Variable, Map<number, boolean>>();

	private readonly properties = new Map<
		TSESTree.ObjectExpression,
		{ values: Map<string, Source>; complete: boolean }
	>();

	private resolvedPathname: TS.Type | null | undefined;

	public constructor(context: RuleContext) {
		this.context = context;
		this.tsTools = getTypeScriptTools(context);
		for (const scope of context.sourceCode.scopeManager.scopes) {
			for (const { identifier, resolved } of scope.references) {
				this.variables.set(identifier, resolved);
			}
		}
	}

	public evaluateAttribute(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): Url[] {
		if (attribute.type === 'SvelteShorthandAttribute') return this.evaluate(attribute.value);
		const parts = attribute.value.map((part) =>
			part.type === 'SvelteLiteral' ? [textOf(part.value)] : this.evaluate(part.expression)
		);
		return parts.length === 1 ? parts[0] : concat(parts);
	}

	public evaluate(node: TSESTree.Node): Url[] {
		let urls = this.urls.get(node);
		if (urls === undefined) {
			// For a value that depends on itself.
			this.urls.set(node, [UNKNOWN]);
			urls = this.hasResolvedPathnameType(node)
				? [{ kind: 'resolved', open: false }]
				: unique(this.evaluateNode(node));
			this.urls.set(node, urls);
		}
		return urls;
	}

	private evaluateNode(original: TSESTree.Node): Url[] {
		const node = this.unwrap(original);
		if (node !== original) return this.evaluate(node);
		switch (node.type) {
			case 'Literal':
				if (typeof node.value === 'string') return [textOf(node.value)];
				return [node.raw === 'null' ? NULLISH : UNKNOWN];
			case 'TemplateLiteral':
				return concat(
					node.quasis.flatMap((quasi, index) => [
						[textOf(quasi.value.cooked ?? '')],
						...(index < node.expressions.length ? [this.evaluate(node.expressions[index])] : [])
					])
				);
			case 'BinaryExpression':
				if (node.operator !== '+') return [UNKNOWN];
				return concat([this.evaluate(node.left), this.evaluate(node.right)]);
			case 'ConditionalExpression':
				return [...this.evaluate(node.consequent), ...this.evaluate(node.alternate)];
			case 'LogicalExpression': {
				const right = this.evaluate(node.right);
				if (node.operator === '&&') return [NULLISH, ...right];
				const left = this.evaluate(node.left).filter((url) => url.kind !== 'nullish');
				const isCertain = this.evaluate(node.left).every(
					(url) =>
						url.kind === 'resolved' ||
						(url.kind === 'text' && (url.text !== '' || node.operator === '??'))
				);
				return isCertain ? left : [...left, ...right];
			}
			case 'CallExpression': {
				const name = this.pathsExportOf(node.callee);
				const open = name === null ? undefined : PATHS_EXPORTS.get(name);
				if (open === undefined) return [UNKNOWN];
				// `resolve('/search?q=a') + '&page=2'`
				const hasQuery =
					node.arguments.length > 0 &&
					this.evaluate(node.arguments[0]).some(
						(url) => url.kind === 'text' && /[#?]/u.test(url.text)
					);
				return [{ kind: 'resolved', open: open || hasQuery }];
			}
			case 'Identifier':
			case 'MemberExpression': {
				if (node.type === 'Identifier' && node.name === 'undefined') return [NULLISH];
				const name = this.pathsExportOf(node);
				if (name === 'base' || name === 'assets') return [{ kind: 'resolved', open: true }];
				const sources = this.sourcesOf(node);
				if (sources.length === 0) return [NULLISH];
				const urls = sources.map((source) => (source === null ? [UNKNOWN] : this.evaluate(source)));
				// `link.external ? link.href : resolve(link.href)` handles each item in its own way.
				return urls.length === 1 || areAlike(urls.flat()) ? urls.flat() : [UNKNOWN];
			}
			default:
				return [UNKNOWN];
		}
	}

	/** Without TypeScript syntax, `?.` and the runes that keep a value. */
	private unwrap(node: TSESTree.Node): TSESTree.Node {
		switch (node.type) {
			case 'TSAsExpression':
			case 'TSSatisfiesExpression':
			case 'TSNonNullExpression':
			case 'TSTypeAssertion':
			case 'TSInstantiationExpression':
			case 'ChainExpression':
				return this.unwrap(node.expression);
			case 'CallExpression': {
				const { callee } = node;
				const rune =
					callee.type === 'MemberExpression' && getPropertyName(callee) === 'raw'
						? callee.object
						: callee;
				const isRune =
					rune.type === 'Identifier' &&
					(rune.name === '$state' || (rune.name === '$derived' && rune === callee)) &&
					this.variableOf(rune) === null;
				return isRune && node.arguments.length === 1 ? this.unwrap(node.arguments[0]) : node;
			}
			default:
				return node;
		}
	}

	/** The variable that the scope analysis found, which can differ from the one at the position. */
	private variableOf(node: TSESTree.Identifier): Variable | null {
		const variable = this.variables.get(node) ?? findVariable(this.context, node);
		// `$href` is the value of the store `href`. A global variable has no definition.
		return variable !== null && variable.name === node.name && variable.defs.length > 0
			? variable
			: null;
	}

	/** The name of the export of `$app/paths` that the expression is (`*` for all of them). */
	private pathsExportOf(expression: TSESTree.Expression): string | null {
		const node = this.unwrap(expression);
		if (node.type === 'MemberExpression') {
			return this.pathsExportOf(node.object) === '*' ? this.keyOf(node) : null;
		}
		const variable = node.type === 'Identifier' ? this.variableOf(node) : null;
		if (variable === null) return null;
		let name = this.pathsExports.get(variable);
		if (name === undefined) {
			this.pathsExports.set(variable, null);
			name = this.findPathsExport(variable);
			this.pathsExports.set(variable, name);
		}
		return name;
	}

	private findPathsExport(variable: Variable): string | null {
		const [definition] = variable.defs;
		if (definition.type === 'ImportBinding') {
			const { parent, node } = definition;
			if (parent?.type !== 'ImportDeclaration' || parent.source.value !== '$app/paths') return null;
			if (node.type === 'ImportNamespaceSpecifier') return '*';
			if (node.type !== 'ImportSpecifier') return null;
			return node.imported.type === 'Identifier' ? node.imported.name : node.imported.value;
		}
		const binding = bindingOf(variable);
		if (binding === null || binding.each) return null;
		const name = this.pathsExportOf(binding.init);
		if (binding.path.length === 0) return name;
		return name === '*' && binding.path.length === 1 ? binding.path[0] : null;
	}

	private keyOf(node: TSESTree.MemberExpression): string | null {
		return getPropertyName(node, getScope(this.context, node));
	}

	/** The expressions that the value of a variable or a property comes from. */
	private sourcesOf(node: TSESTree.Identifier | TSESTree.MemberExpression): Source[] {
		if (node.type === 'MemberExpression') {
			const key = this.keyOf(node);
			return key === null ? [null] : this.propertiesOf(node.object, key);
		}
		const variable = this.variableOf(node);
		if (variable === null) return [null];
		let sources = this.sources.get(variable);
		if (sources === undefined) {
			this.sources.set(variable, [null]);
			const binding = bindingOf(variable);
			if (binding === null) return [null];
			sources = binding.each ? this.itemsOf(binding.init) : [binding.init];
			for (const key of binding.path) {
				sources = sources.flatMap((source) =>
					source === null ? [null] : this.propertiesOf(source, key)
				);
			}
			this.sources.set(variable, sources);
		}
		return sources;
	}

	/** The object and array literals that an expression can be. */
	private literalsOf(expression: TSESTree.Expression): (LiteralObject | null)[] {
		let literals = this.literals.get(expression);
		if (literals === undefined) {
			this.literals.set(expression, [null]);
			literals = [...new Set(this.findLiterals(this.unwrap(expression)))];
			this.literals.set(expression, literals);
		}
		return literals;
	}

	private findLiterals(node: TSESTree.Node): (LiteralObject | null)[] {
		switch (node.type) {
			case 'ObjectExpression':
			case 'ArrayExpression':
				return [node];
			case 'ConditionalExpression':
				return [...this.literalsOf(node.consequent), ...this.literalsOf(node.alternate)];
			case 'Identifier':
			case 'MemberExpression': {
				const variable = node.type === 'Identifier' ? this.variableOf(node) : null;
				if (variable !== null && !this.isNeverChanged(variable)) return [null];
				return this.sourcesOf(node).flatMap((source) =>
					source === null ? [null] : this.literalsOf(source)
				);
			}
			default:
				return [null];
		}
	}

	private itemsOf(expression: TSESTree.Expression): Source[] {
		return this.literalsOf(expression).flatMap((literal) =>
			literal?.type === 'ArrayExpression'
				? literal.elements.map((item) => (item?.type === 'SpreadElement' ? null : item))
				: [null]
		);
	}

	private propertiesOf(expression: TSESTree.Expression, key: string): Source[] {
		return this.literalsOf(expression).flatMap((literal): Source[] => {
			if (literal === null) return [null];
			if (literal.type === 'ArrayExpression') {
				const hasSpread = literal.elements.some((item) => item?.type === 'SpreadElement');
				return [(!hasSpread && (literal.elements[Number(key)] as TSESTree.Expression)) || null];
			}
			const { values, complete } = this.valuesOf(literal);
			return values.has(key) ? [values.get(key)!] : complete ? [] : [null];
		});
	}

	/** The last value of each property. Anything before a spread or an unknown key is not known. */
	private valuesOf(object: TSESTree.ObjectExpression): {
		values: Map<string, Source>;
		complete: boolean;
	} {
		let result = this.properties.get(object);
		if (result === undefined) {
			result = { values: new Map(), complete: true };
			for (const property of object.properties) {
				const key =
					property.type === 'Property'
						? getPropertyName(property, getScope(this.context, property))
						: null;
				if (key === null) {
					result.values.clear();
					result.complete = false;
				} else {
					const { kind, value } = property as TSESTree.Property;
					result.values.set(key, kind === 'init' ? (value as TSESTree.Expression) : null);
				}
			}
			this.properties.set(object, result);
		}
		return result;
	}

	/** Whether the object in the variable, and each object in it, is only read. */
	private isNeverChanged(variable: Variable): boolean {
		let result = this.neverChanged.get(variable);
		if (result === undefined) {
			const binding = bindingOf(variable);
			result = binding !== null && this.isOnlyRead(variable, this.depthOf(binding.init));
			this.neverChanged.set(variable, result);
		}
		return result;
	}

	/** How many levels of object and array literals an expression has. */
	private depthOf(expression: TSESTree.Node | null): number {
		const node = expression && this.unwrap(expression);
		switch (node?.type) {
			case 'ObjectExpression':
				return (
					1 +
					Math.max(
						0,
						...node.properties.map((property) =>
							property.type === 'Property' ? this.depthOf(property.value) : 0
						)
					)
				);
			case 'ArrayExpression':
				return 1 + Math.max(0, ...node.elements.map((item) => this.depthOf(item)));
			case 'ConditionalExpression':
				return Math.max(this.depthOf(node.consequent), this.depthOf(node.alternate));
			default:
				return 0;
		}
	}

	/** `depth` is the number of levels of objects in the value. Only objects can change. */
	private isOnlyRead(variable: Variable, depth: number): boolean {
		let results = this.onlyRead.get(variable);
		if (results === undefined) this.onlyRead.set(variable, (results = new Map()));
		let result = results.get(depth);
		if (result === undefined) {
			results.set(depth, true);
			result = variable.references.every(
				(reference) =>
					reference.init === true ||
					(!reference.isWrite() && this.isRead(reference.identifier, depth))
			);
			results.set(depth, result);
		}
		return result;
	}

	private isRead(value: TSESTree.Node, depth: number): boolean {
		if (depth === 0) return true;
		const node = withWrappers(value);
		const parent = node.parent as TSESTree.Node | AST.SvelteNode;
		switch (parent.type) {
			case 'MemberExpression':
				if (parent.object !== node) return true;
				if (isWritten(parent)) return false;
				return getPropertyName(parent) === 'length' || this.isRead(parent, depth - 1);
			case 'SvelteEachBlock':
				return parent.expression !== node || this.areOnlyRead(parent.context, depth - 1);
			case 'VariableDeclarator':
				return this.areOnlyRead(parent.id, depth);
			case 'SvelteMustacheTag':
				return parent.parent.type !== 'SvelteAttribute' || isOfHtmlElement(parent.parent);
			case 'SvelteShorthandAttribute':
				return isOfHtmlElement(parent);
			case 'SvelteDirective':
				return parent.kind === 'Class';
			case 'SvelteIfBlock':
			case 'TemplateLiteral':
			case 'BinaryExpression':
			case 'TSTypeQuery':
				return true;
			default:
				return false;
		}
	}

	private areOnlyRead(pattern: TSESTree.DestructuringPattern | null, depth: number): boolean {
		return [...(pattern ? iterateIdentifiers(pattern) : [])].every((name) => {
			const variable = findVariable(this.context, name);
			// `...rest` has as many levels as the object.
			const isPart = name !== pattern && name.parent.type !== 'RestElement';
			return (
				variable !== null && this.isOnlyRead(variable, Math.max(0, isPart ? depth - 1 : depth))
			);
		});
	}

	/** Whether TypeScript says that the value is `ResolvedPathname` from `$app/types`. */
	private hasResolvedPathnameType(node: TSESTree.Node): boolean {
		if (this.tsTools === null) return false;
		const { service, ts } = this.tsTools;
		const checker = service.program.getTypeChecker();
		if (this.resolvedPathname === undefined) {
			const types = checker.getAmbientModules().find(({ name }) => name === '"$app/types"');
			const symbol =
				types && checker.getExportsOfModule(types).find(({ name }) => name === 'ResolvedPathname');
			const type = symbol ? checker.getDeclaredTypeOfSymbol(symbol) : null;
			// Before `svelte-kit sync`, it is any string.
			this.resolvedPathname =
				type && !checker.isTypeAssignableTo(checker.getStringType(), type) ? type : null;
		}
		const tsNode = service.esTreeNodeToTSNodeMap.get(node as never);
		if (this.resolvedPathname === null || tsNode === undefined) return false;
		const type = checker.getNonNullableType(checker.getTypeAtLocation(tsNode));
		// `Pathname` is assignable to `ResolvedPathname`, but not the other way around.
		return (
			(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Never)) === 0 &&
			checker.isTypeAssignableTo(type, this.resolvedPathname) &&
			checker.isTypeAssignableTo(this.resolvedPathname, type)
		);
	}
}

type LiteralObject = TSESTree.ObjectExpression | TSESTree.ArrayExpression;

function isOfHtmlElement(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): boolean {
	const element = attribute.parent.parent;
	return element.type === 'SvelteElement' && element.kind === 'html';
}

/** `value` in `value!`, `value as T` and so on gives the whole expression. */
function withWrappers(value: TSESTree.Node): TSESTree.Node {
	let node = value;
	while (
		node.parent?.type === 'TSAsExpression' ||
		node.parent?.type === 'TSSatisfiesExpression' ||
		node.parent?.type === 'TSNonNullExpression' ||
		node.parent?.type === 'TSTypeAssertion' ||
		node.parent?.type === 'ChainExpression'
	) {
		node = node.parent;
	}
	return node;
}

function isWritten(member: TSESTree.MemberExpression): boolean {
	const node = withWrappers(member);
	const parent = node.parent as TSESTree.Node | AST.SvelteDirective;
	switch (parent.type) {
		case 'AssignmentExpression':
		case 'ForInStatement':
		case 'ForOfStatement':
			return parent.left === node;
		case 'CallExpression':
			return parent.callee === node;
		case 'UnaryExpression':
			return parent.operator === 'delete';
		case 'Property':
			return parent.parent.type === 'ObjectPattern';
		case 'SvelteDirective':
			return parent.kind === 'Binding';
		default:
			return ['UpdateExpression', 'ArrayPattern', 'AssignmentPattern', 'RestElement'].includes(
				parent.type
			);
	}
}

/** Finds where the value of a variable is written, or null if it can have another value. */
function bindingOf(variable: Variable): Binding | null {
	if (variable.defs.length !== 1) return null;
	const [{ name }] = variable.defs;
	const path: string[] = [];
	let pattern: TSESTree.Node = name;
	while (pattern.parent) {
		const parent = pattern.parent as TSESTree.Node | AST.SvelteEachBlock;
		if (parent.type === 'SvelteEachBlock') {
			return parent.context === pattern && isNeverReassigned(variable)
				? { init: parent.expression, each: true, path }
				: null;
		}
		if (parent.type === 'VariableDeclarator') {
			const isConstant = parent.parent.kind === 'const' || isNeverReassigned(variable);
			return parent.init !== null && isConstant ? { init: parent.init, each: false, path } : null;
		}
		if (parent.type === 'ArrayPattern') {
			path.unshift(String(parent.elements.indexOf(pattern as TSESTree.DestructuringPattern)));
			pattern = parent;
		} else if (parent.type === 'Property' && parent.parent.type === 'ObjectPattern') {
			const key = getPropertyName(parent);
			if (key === null) return null;
			path.unshift(key);
			pattern = parent.parent;
		} else {
			// A default value, a rest element or a parameter.
			return null;
		}
	}
	return null;
}

/** The parent component can change `export let`. */
function isNeverReassigned(variable: Variable): boolean {
	const declaration = variable.defs[0].parent;
	return (
		declaration?.parent?.type !== 'ExportNamedDeclaration' &&
		variable.references.every(
			(reference) =>
				reference.init === true ||
				(!reference.isWrite() && reference.identifier.parent.type !== 'ExportSpecifier')
		)
	);
}

// ----------------------------------------------------------------------------
// Rule
// ----------------------------------------------------------------------------

const CALLS = {
	goto: 'gotoWithoutResolve',
	pushState: 'pushStateWithoutResolve',
	replaceState: 'replaceStateWithoutResolve'
} as const;

export default createRule('no-navigation-without-resolve', {
	meta: {
		docs: {
			description:
				'disallow internal navigation (links, `goto()`, `pushState()`, `replaceState()`) without a `resolve()`',
			category: 'SvelteKit',
			recommended: true
		},
		schema: [
			{
				type: 'object',
				properties: {
					ignoreGoto: {
						type: 'boolean'
					},
					ignoreLinks: {
						type: 'boolean'
					},
					ignorePushState: {
						type: 'boolean'
					},
					ignoreReplaceState: {
						type: 'boolean'
					},
					strict: {
						type: 'boolean'
					}
				},
				additionalProperties: false
			}
		],
		messages: {
			gotoWithoutResolve: "Unexpected goto() call without resolve() from '$app/paths'.",
			linkWithoutResolve:
				'Unexpected link without resolve() from \'$app/paths\'. Use asset() for a static file, or add rel="external" if the URL is not part of this app.',
			pushStateWithoutResolve: "Unexpected pushState() call without resolve() from '$app/paths'.",
			replaceStateWithoutResolve:
				"Unexpected replaceState() call without resolve() from '$app/paths'.",
			pathAfterResolve:
				'Unexpected path after resolve(). Pass the whole path to resolve(). Only a query or a hash can follow it.',
			unverified: 'Cannot verify that this URL uses resolve().'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteKitVersions: ['1.0.0-next', '1', '2', '3']
			}
		]
	},
	create(context) {
		const options = context.options[0] ?? {};
		const strict: boolean = options.strict ?? false;
		const evaluator = new UrlEvaluator(context);

		function findProblem(urls: Url[], isLink: boolean): Problem | null {
			const problems = new Set(urls.map((url) => problemOf(url, isLink)));
			if (problems.has('missing')) return 'missing';
			if (problems.has('appended')) return 'appended';
			return strict && problems.has('unverified') ? 'unverified' : null;
		}

		function report(
			node: TSESTree.Node | AST.SvelteAttribute | AST.SvelteShorthandAttribute,
			problem: Problem | null,
			missing: (typeof CALLS)[keyof typeof CALLS] | 'linkWithoutResolve'
		) {
			if (problem === null) return;
			const messageId = {
				missing,
				appended: 'pathAfterResolve',
				unverified: 'unverified'
			} as const;
			context.report({ loc: node.loc, messageId: messageId[problem] });
		}

		function checkLink(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute) {
			const element = attribute.parent.parent;
			if (
				attribute.key.name !== 'href' ||
				element.type !== 'SvelteElement' ||
				element.kind !== 'html' ||
				element.name.type !== 'SvelteName' ||
				element.name.name !== 'a'
			) {
				return;
			}
			const external = isExternal(attribute.parent);
			if (external === true || (external === null && !strict)) return;
			const problem = findProblem(evaluator.evaluateAttribute(attribute), true);
			report(
				attribute,
				problem && external === null ? 'unverified' : problem,
				'linkWithoutResolve'
			);
		}

		/** Whether the element has `rel="external"`, or null if that is not known. The last one wins. */
		function isExternal(startTag: AST.SvelteStartTag): boolean | null {
			let result: boolean | null = false;
			for (const attribute of startTag.attributes) {
				if (attribute.type === 'SvelteSpreadAttribute') {
					result = null;
				} else if (
					(attribute.type === 'SvelteAttribute' || attribute.type === 'SvelteShorthandAttribute') &&
					attribute.key.name === 'rel'
				) {
					const values = new Set(evaluator.evaluateAttribute(attribute).map(hasExternalToken));
					result = values.size === 1 ? [...values][0] : null;
				}
			}
			return result;
		}

		return {
			Program() {
				const tracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
				const ignored = {
					goto: options.ignoreGoto,
					pushState: options.ignorePushState,
					replaceState: options.ignoreReplaceState
				};
				const call = { [ReferenceTracker.CALL]: true };
				for (const { node, path } of tracker.iterateEsmReferences({
					'$app/navigation': {
						[ReferenceTracker.ESM]: true,
						goto: call,
						pushState: call,
						replaceState: call
					}
				})) {
					const name = path[path.length - 1] as keyof typeof CALLS;
					const [url] = (node as TSESTree.CallExpression).arguments;
					if (url === undefined || ignored[name]) continue;
					report(url, findProblem(evaluator.evaluate(url), false), CALLS[name]);
				}
			},
			...(!options.ignoreLinks && {
				SvelteAttribute: checkLink,
				SvelteShorthandAttribute: checkLink
			})
		};
	}
});
