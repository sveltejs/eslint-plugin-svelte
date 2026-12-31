import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type * as TS from 'typescript';
import { getPropertyName, ReferenceTracker } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, getScope, iterateIdentifiers } from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import { type TSTools, getTypeScriptTools } from '../utils/ts-utils/index.js';
import type { RuleContext } from '../types.js';

/**
 * What an expression can be, as far as the code shows it. A string can contain the marks below.
 * `null` is null or undefined, and `false` is the left side of `&&`.
 */
type Url = string | null | false;

/** Text that is not known. */
const UNKNOWN = '\uE000';
/** The result of `resolve()`. Only a query or a hash can follow it. */
const RESOLVED = '\uE001';
/** Another base path or URL from `$app/paths`. Any text can follow it. */
const OPEN = '\uE002';

const PATHS_EXPORTS = new Map([
	['resolve', RESOLVED],
	['resolveRoute', RESOLVED],
	['asset', OPEN],
	['base', OPEN],
	['assets', OPEN]
]);

/** More combinations of values than this are not followed. */
const MAX_COMBINATIONS = 100;

type Problem = 'missing' | 'appended' | 'unverified';

function problemOf(url: Url, isLink: boolean): Problem | null {
	// Svelte omits the attribute. The functions make a URL from the text `null`.
	if (url === null || url === false) return isLink ? null : 'unverified';
	// Browsers ignore these characters.
	// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
	const text = url.replace(/^[\u0000-\u0020]+|[\t\n\r]/gu, '');
	if (text === '' || /^[#?]/u.test(text) || text.startsWith(OPEN)) return null;
	if (text.startsWith(RESOLVED)) {
		const suffix = text.slice(1);
		if (suffix.trim() === '' || /^[#?]/u.test(suffix)) return null;
		return suffix.trim().startsWith(UNKNOWN) ? 'unverified' : 'appended';
	}
	if (/^(?:[a-z][\d+\-.a-z]*:|[/\\]{2})/iu.test(text)) return isLink ? null : 'unverified';
	return /^[/\\]/u.test(text) ? 'missing' : 'unverified';
}

/** Whether all of the URLs that do not use `resolve()` need it, or none of them. */
function areAlike(urls: Url[]): boolean {
	const others = urls.filter((url) => url && !url.startsWith(RESOLVED) && !url.startsWith(OPEN));
	return new Set(others.map((url) => problemOf(url, true))).size <= 1;
}

function hasExternalToken(rel: Url): boolean | null {
	const tokens = (rel || '').split(/\s+/u);
	if (tokens.includes('external')) return true;
	return tokens.some((token) => token.includes(UNKNOWN)) ? null : false;
}

// ----------------------------------------------------------------------------
// Values
// ----------------------------------------------------------------------------

function unique<T>(values: T[]): T[] {
	return [...new Set(values)];
}

/** `nullish` is the text that null and undefined give. */
function concat(parts: Url[][], nullish: string): Url[] {
	return parts.reduce<string[]>(
		(left, right) => {
			const isTooMany = left.length > 1 && left.length * right.length > MAX_COMBINATIONS;
			const followers = isTooMany
				? [UNKNOWN]
				: right.map((url) => (url === false ? UNKNOWN : (url ?? nullish)));
			return unique(
				left.flatMap((start) =>
					followers.map((text) => (text === UNKNOWN && start.endsWith(text) ? start : start + text))
				)
			);
		},
		['']
	);
}

/** Where the value of a variable is written: `init`, each item of it if `each`, then the `path`. */
type Binding = { init: TSESTree.Expression; each: boolean; path: string[] };

/** An expression that a value can come from, null if not known, or undefined if there is none. */
type Source = TSESTree.Expression | null | undefined;

type LiteralObject = TSESTree.ObjectExpression | TSESTree.ArrayExpression;

/** In these, the code can choose what to do with each item of a list, or use the value later. */
const GUARDS = new Set([
	'ConditionalExpression',
	'LogicalExpression',
	'SvelteIfBlock',
	'BlockStatement',
	'VariableDeclarator'
]);

/**
 * Reads the values of expressions. It follows only what cannot change: variables without a
 * reassignment, and object and array literals that are only read.
 */
class UrlEvaluator {
	private readonly context: RuleContext;

	private readonly tsTools: TSTools | null;

	/** The text that null and undefined give in `href="{a}{b}"`. */
	private readonly nullishText: string;

	private readonly urls = new Map<TSESTree.Node, Url[]>();

	private readonly variables = new Map<TSESTree.Node, Variable | null>();

	private readonly pathsExports = new Map<Variable, string | null>();

	private readonly sources = new Map<Variable, Source[]>();

	private readonly literals = new Map<TSESTree.Node, (LiteralObject | null | undefined)[]>();

	/** The object and array literals that the code may change. */
	private readonly changed = new Set<LiteralObject>();

	private readonly withChangedParts = new Set<LiteralObject>();

	private readonly properties = new Map<
		TSESTree.ObjectExpression,
		{ values: Map<string, Source>; missing: Source }
	>();

	private resolvedPathname: TS.Type | null | undefined;

	public constructor(context: RuleContext) {
		this.context = context;
		this.tsTools = getTypeScriptTools(context);
		this.nullishText = getSvelteContext(context)?.svelteVersion === '3/4' ? UNKNOWN : '';
		const references = context.sourceCode.scopeManager.scopes.flatMap((scope) => scope.references);
		for (const { identifier, resolved } of references) {
			this.variables.set(identifier, resolved);
		}
		for (const { identifier, init } of references) {
			if (init !== true) this.findChange(identifier);
		}
		// These were read without knowing all of the changes.
		this.sources.clear();
		this.literals.clear();
	}

	public evaluateAttribute(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): Url[] {
		if (attribute.type === 'SvelteShorthandAttribute') return this.evaluate(attribute.value);
		const parts = attribute.value.map((part) =>
			part.type === 'SvelteLiteral' ? [part.value] : this.evaluate(part.expression)
		);
		return parts.length === 1 ? parts[0] : concat(parts, this.nullishText);
	}

	public evaluate(node: TSESTree.Node): Url[] {
		let urls = this.urls.get(node);
		if (urls === undefined) {
			// For a value that depends on itself.
			this.urls.set(node, [UNKNOWN]);
			// The author can say it, as in `'/handled-in-hook' as ResolvedPathname`.
			urls = this.hasWrittenType(node) ? this.evaluateType(node) : [UNKNOWN];
			if (urls.includes(UNKNOWN)) urls = this.evaluateNode(node);
			if (urls.includes(UNKNOWN)) {
				const typed = this.evaluateType(node);
				urls = urls.flatMap((url) => (url === UNKNOWN ? typed : [url]));
			}
			urls = unique(urls);
			this.urls.set(node, urls);
		}
		return urls;
	}

	private hasWrittenType(node: TSESTree.Node): boolean {
		if (node.type === 'TSAsExpression' || node.type === 'TSTypeAssertion') return true;
		const variable = node.type === 'Identifier' ? this.variableOf(node) : null;
		const name = variable && (valueOf(variable)?.name as TSESTree.Node);
		return name?.type === 'Identifier' && name.typeAnnotation !== undefined;
	}

	private evaluateNode(original: TSESTree.Node): Url[] {
		const node = this.unwrap(original);
		if (node !== original) return this.evaluate(node);
		switch (node.type) {
			case 'Literal':
				if (typeof node.value === 'string') return [node.value];
				if (node.value === false) return [false];
				return [node.raw === 'null' ? null : UNKNOWN];
			case 'TemplateLiteral':
				return concat(
					node.quasis.flatMap((quasi, index) => [
						[quasi.value.cooked ?? ''],
						...(index < node.expressions.length ? [this.evaluate(node.expressions[index])] : [])
					]),
					UNKNOWN
				);
			case 'BinaryExpression':
				if (node.operator !== '+') return [UNKNOWN];
				return concat([this.evaluate(node.left), this.evaluate(node.right)], UNKNOWN);
			case 'ConditionalExpression':
				return [...this.evaluate(node.consequent), ...this.evaluate(node.alternate)];
			case 'LogicalExpression': {
				const right = this.evaluate(node.right);
				if (node.operator === '&&') return [false, ...right];
				const left = this.evaluate(node.left);
				const kept = left.filter((url) => (node.operator === '||' ? url : url !== null));
				const usesRight =
					kept.length < left.length || kept.some((url) => url === false || url === UNKNOWN);
				return usesRight ? [...kept, ...right] : kept;
			}
			case 'CallExpression': {
				const mark = PATHS_EXPORTS.get(this.pathsExportOf(node.callee) ?? '');
				if (mark === undefined) return [UNKNOWN];
				if (node.arguments.length === 0) return [mark];
				// `resolve('/search?q=a') + '&page=2'`
				return this.evaluate(node.arguments[0]).map((url) =>
					url && /[#?]/u.test(url) ? OPEN : mark
				);
			}
			case 'Identifier':
			case 'MemberExpression': {
				if (node.type === 'Identifier' && node.name === 'undefined') return [null];
				const name = this.pathsExportOf(node);
				if (name === 'base' || name === 'assets') return [OPEN];
				const sources = this.sourcesOf(node);
				const urls = sources.flatMap((source) => {
					if (source === undefined) return [null];
					return source === null ? [UNKNOWN] : this.evaluate(source);
				});
				const isClear = sources.length === 1 || areAlike(urls) || !this.isGuarded(node);
				return isClear ? urls : [UNKNOWN];
			}
			default:
				return [UNKNOWN];
		}
	}

	/** Whether the code may use only some items, as in `link.external ? link.href : …`. */
	private isGuarded(node: TSESTree.Identifier | TSESTree.MemberExpression): boolean {
		let object: TSESTree.Node = node;
		while (object.type === 'MemberExpression') object = this.unwrap(object.object);
		const variable = object.type === 'Identifier' ? this.variableOf(object) : null;
		let parent = node.parent as TSESTree.Node | undefined;
		while (parent && parent !== variable?.scope.block) {
			if (GUARDS.has(parent.type)) return true;
			parent = parent.parent;
		}
		return false;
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
		return variable !== null && variable.name === node.name && valueOf(variable) ? variable : null;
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
		const definition = valueOf(variable);
		if (definition?.type === 'ImportBinding') {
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
				sources = sources.flatMap((source) => (source ? this.propertiesOf(source, key) : [source]));
			}
			this.sources.set(variable, sources);
		}
		return sources;
	}

	/** The object and array literals that an expression can be. */
	private literalsOf(expression: TSESTree.Expression): (LiteralObject | null | undefined)[] {
		let literals = this.literals.get(expression);
		if (literals === undefined) {
			this.literals.set(expression, [null]);
			literals = unique(this.findLiterals(this.unwrap(expression)));
			this.literals.set(expression, literals);
		}
		return literals;
	}

	private findLiterals(node: TSESTree.Node): (LiteralObject | null | undefined)[] {
		switch (node.type) {
			case 'ObjectExpression':
			case 'ArrayExpression':
				return [this.changed.has(node) ? null : node];
			case 'ConditionalExpression':
				return [...this.literalsOf(node.consequent), ...this.literalsOf(node.alternate)];
			case 'LogicalExpression':
				return [...this.literalsOf(node.left), ...this.literalsOf(node.right)];
			case 'Identifier':
			case 'MemberExpression':
				return this.sourcesOf(node).flatMap((source) =>
					source ? this.literalsOf(source) : [source]
				);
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
		return this.literalsOf(expression).map((literal) => {
			if (!literal) return literal;
			if (literal.type === 'ObjectExpression') {
				const { values, missing } = this.valuesOf(literal);
				return values.has(key) ? values.get(key) : missing;
			}
			const items = literal.elements.slice(0, Number(key) + 1);
			const item = items[Number(key)];
			// A spread moves the items after it.
			return !item || items.some((other) => other?.type === 'SpreadElement')
				? null
				: (item as TSESTree.Expression);
		});
	}

	/** The last value of each property. Anything before a spread or an unknown key is not known. */
	private valuesOf(object: TSESTree.ObjectExpression): {
		values: Map<string, Source>;
		missing: Source;
	} {
		let result = this.properties.get(object);
		if (result === undefined) {
			result = { values: new Map(), missing: undefined };
			for (const property of object.properties) {
				const key =
					property.type === 'Property'
						? getPropertyName(property, getScope(this.context, property))
						: null;
				if (key === null) {
					result.values.clear();
					result.missing = null;
				} else {
					const { kind, value } = property as TSESTree.Property;
					result.values.set(key, kind === 'init' ? (value as TSESTree.Expression) : null);
				}
			}
			this.properties.set(object, result);
		}
		return result;
	}

	/** Marks the literals that a use of a variable may change. */
	private findChange(identifier: TSESTree.Node): void {
		let node = identifier;
		while (this.literalsOf(node as TSESTree.Expression).some(Boolean)) {
			const parent = node.parent as TSESTree.Node | AST.SvelteEachBlock;
			if (parent.type === 'SvelteEachBlock') {
				if (parent.expression === node) this.findChangeByPattern(parent.context, node, true);
				return;
			}
			if (parent.type === 'VariableDeclarator') {
				this.findChangeByPattern(parent.id, node, false);
				return;
			}
			const givesValue =
				// `$state(node)`, `node as T` and so on.
				this.unwrap(parent) !== parent ||
				['ArrayExpression', 'ConditionalExpression', 'LogicalExpression', 'Property'].includes(
					parent.type
				) ||
				(parent.type === 'MemberExpression' && parent.object === node && !this.isWritten(parent));
			if (isOnlyRead(node, parent)) return;
			if (!givesValue) {
				this.markChanged(node);
				return;
			}
			node = parent.type === 'Property' ? parent.parent : parent;
		}
	}

	/** The uses of a new variable are checked on their own, if the rule can follow it. */
	private findChangeByPattern(
		pattern: TSESTree.DestructuringPattern | null,
		node: TSESTree.Node,
		each: boolean
	): void {
		for (const name of pattern ? iterateIdentifiers(pattern) : []) {
			const variable = findVariable(this.context, name);
			if (variable !== null && bindingOf(variable) !== null) continue;
			// `const { a = b } = node` only gives the parts. A write to an item changes the list.
			const isPart = name !== pattern && !(each && variable && !isNeverReassigned(variable));
			this.markChanged(node, isPart);
		}
	}

	/** Marks the literals in the value, and the literals in them. */
	private markChanged(node: TSESTree.Node, onlyParts = false): void {
		for (const literal of this.literalsOf(node as TSESTree.Expression)) {
			if (!literal) continue;
			if (!onlyParts) this.changed.add(literal);
			if (this.withChangedParts.has(literal)) continue;
			this.withChangedParts.add(literal);
			for (const part of literal.type === 'ArrayExpression'
				? literal.elements
				: literal.properties) {
				if (part && part.type !== 'SpreadElement') {
					this.markChanged(part.type === 'Property' ? part.value : part);
				}
			}
		}
	}

	private isWritten(member: TSESTree.MemberExpression): boolean {
		let node: TSESTree.Node = member;
		while (node.parent && this.unwrap(node.parent) === member) node = node.parent;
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

	/** With type information, a value of the type `ResolvedPathname` from `$app/types` is resolved. */
	private evaluateType(node: TSESTree.Node): Url[] {
		if (this.tsTools === null) return [UNKNOWN];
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
		if (this.resolvedPathname === null || tsNode === undefined) return [UNKNOWN];
		const nullable = checker.getTypeAtLocation(tsNode);
		const type = checker.getNonNullableType(nullable);
		// `Pathname` is assignable to `ResolvedPathname`, but not the other way around.
		const isResolved =
			(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Never)) === 0 &&
			checker.isTypeAssignableTo(type, this.resolvedPathname) &&
			checker.isTypeAssignableTo(this.resolvedPathname, type);
		if (!isResolved) return [UNKNOWN];
		return type === nullable ? [RESOLVED] : [RESOLVED, null];
	}
}

/** Whether the parent only reads the object. */
function isOnlyRead(node: TSESTree.Node, parent: TSESTree.Node | AST.SvelteNode): boolean {
	switch (parent.type) {
		case 'SvelteMustacheTag':
			return parent.parent.type !== 'SvelteAttribute' || isOfHtmlElement(parent.parent);
		case 'SvelteShorthandAttribute':
			return isOfHtmlElement(parent);
		case 'SvelteDirective':
			return parent.kind === 'Class';
		case 'ConditionalExpression':
		case 'IfStatement':
			return parent.test === node;
		case 'LogicalExpression':
			return parent.operator === '&&' && parent.left === node;
		case 'MemberExpression':
			return parent.property === node;
		case 'SvelteIfBlock':
		case 'UnaryExpression':
		case 'TemplateLiteral':
		case 'BinaryExpression':
		case 'TSTypeQuery':
			return true;
		default:
			return false;
	}
}

function isOfHtmlElement(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): boolean {
	const element = attribute.parent.parent;
	return element.type === 'SvelteElement' && element.kind === 'html';
}

/** The only definition of the value. TypeScript allows a type with the same name. */
function valueOf(variable: Variable): Variable['defs'][number] | null {
	const values = variable.defs.filter((definition) => definition.type !== 'Type');
	return values.length === 1 ? values[0] : null;
}

/** Finds where the value of a variable is written, or null if it can have another value. */
function bindingOf(variable: Variable): Binding | null {
	const path: string[] = [];
	let pattern = valueOf(variable)?.name as TSESTree.Node | undefined;
	while (pattern?.parent) {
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
	const declaration = valueOf(variable)?.parent;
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
