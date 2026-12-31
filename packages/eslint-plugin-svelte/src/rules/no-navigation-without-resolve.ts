import type { TSESTree } from '@typescript-eslint/types';
import type { Definition, Reference, Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type * as TS from 'typescript';
import { getPropertyName, ReferenceTracker } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, getScope, isModuleScript, iterateIdentifiers } from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import { type TSTools, getTypeScriptTools } from '../utils/ts-utils/index.js';
import type { RuleContext } from '../types.js';

/**
 * What an expression can be, as far as the code shows it. A string can contain the marks below.
 * `null` is null or undefined, and `false` is another falsy value from the left side of `&&`.
 */
type Url = string | null | false;

/** Text that is not known. */
const UNKNOWN = '\uE000';
/** The result of `resolve()`. Only a query or a hash can follow it. */
const RESOLVED = '\uE001';
/** Another base path or URL from `$app/paths`. Any text can follow it. */
const OPEN = '\uE002';

/** The result of a function that is `resolve()` or `asset()` only in some cases. */
const SOMETIMES_RESOLVED = '\uE003';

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
	// Svelte omits the attribute only for null. Otherwise, the URL is the text `null` or `false`.
	if (url === null && isLink) return null;
	if (url === null || url === false) return 'unverified';
	// Browsers ignore these characters.
	// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
	const text = url.replace(/^[\u0000-\u0020]+|[\t\n\r]/gu, '');
	if (text === '' || /^[#?]/u.test(text) || text.startsWith(OPEN)) return null;
	if (text.startsWith(SOMETIMES_RESOLVED)) return 'missing';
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
	const texts = parts.reduce<string[]>(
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
	// `link.origin + link.path` has no parts from different items, so a combination may not exist.
	const isCertain =
		parts.filter((urls) => urls.length > 1).length <= 1 ||
		unique(texts.map((text) => problemOf(text, true))).length === 1;
	return isCertain ? texts : [UNKNOWN];
}

/**
 * Where the value of a variable is written: `init`, each item of it if `each`, then the `path`. A
 * key is null if it is not known. If not `isConstant`, the variable can also have another value.
 */
type Binding = {
	init: TSESTree.Expression;
	each: boolean;
	path: (string | null)[];
	isConstant: boolean;
};

/** An expression that a value can come from, null if not known, or undefined if there is none. */
type Source = TSESTree.Expression | null | undefined;

type LiteralObject = TSESTree.ObjectExpression | TSESTree.ArrayExpression;

type Properties = { values: Map<string, Source>; missing: Source };

/** Methods of arrays that only compare or read the items. */
const READING_METHODS = new Set(['includes', 'indexOf', 'lastIndexOf', 'join']);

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

	/** The definitions that each identifier can refer to. */
	private readonly definitions = new Map<TSESTree.Node, Definition[]>();

	private readonly references = new Map<Definition, Reference[]>();

	private readonly pathsExports = new Map<Definition, (string | null)[]>();

	private readonly sources = new Map<Definition, Source[]>();

	private readonly literals = new Map<TSESTree.Node, (LiteralObject | null | undefined)[]>();

	/** The object and array literals that the code may change. */
	private readonly changed = new Set<LiteralObject>();

	private readonly withChangedParts = new Set<LiteralObject>();

	private readonly parts = new Map<LiteralObject, TSESTree.Node[]>();

	private readonly properties = new Map<TSESTree.ObjectExpression, Properties>();

	/** While looking for changes, a value that is not known can be any part of the object. */
	private readonly isFindingChanges: boolean = true;

	private resolvedPathname: TS.Type | null | undefined;

	public constructor(context: RuleContext) {
		this.context = context;
		this.tsTools = getTypeScriptTools(context);
		this.nullishText = getSvelteContext(context)?.svelteVersion === '3/4' ? UNKNOWN : '';
		const references = context.sourceCode.scopeManager.scopes.flatMap((scope) => scope.references);
		for (const reference of references) {
			if (!reference.resolved) continue;
			const definitions = visibleDefinitions(reference.resolved, reference.identifier);
			this.definitions.set(reference.identifier, definitions);
			for (const definition of definitions) {
				const others = this.references.get(definition);
				if (others) others.push(reference);
				else this.references.set(definition, [reference]);
			}
		}
		for (const reference of references) {
			if (reference.init !== true) this.findChange(reference);
		}
		// These were read without knowing all of the changes.
		this.isFindingChanges = false;
		for (const cache of [this.sources, this.literals]) cache.clear();
	}

	/** The last value of an attribute, in the order of the attributes and the spreads. */
	public evaluateLast(startTag: AST.SvelteStartTag, name: string): Url[] {
		let urls: Url[] = [null];
		for (const attribute of startTag.attributes) {
			if (attribute.type === 'SvelteSpreadAttribute') {
				const previous = urls;
				urls = this.propertiesOf(attribute.argument, name).flatMap((source) =>
					source === undefined ? previous : this.evaluateSource(source)
				);
			} else if (
				(attribute.type === 'SvelteAttribute' || attribute.type === 'SvelteShorthandAttribute') &&
				attribute.key.name === name
			) {
				urls = this.evaluateAttribute(attribute);
			}
		}
		return urls;
	}

	private evaluateSource(source: Source): Url[] {
		if (source === undefined) return [null];
		return source === null ? [UNKNOWN] : this.evaluate(source);
	}

	private evaluateAttribute(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): Url[] {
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
			urls = this.applyType(node, this.evaluateNode(node));
			this.urls.set(node, urls);
		}
		return urls;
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
				return concat(
					addends(node).map((addend) => this.evaluate(addend)),
					UNKNOWN
				);
			case 'ConditionalExpression':
				return [...this.evaluate(node.consequent), ...this.evaluate(node.alternate)];
			case 'LogicalExpression': {
				const right = this.evaluate(node.right);
				const left = this.evaluate(node.left);
				if (node.operator === '&&') {
					const falsy = left.map((url) => (url === UNKNOWN ? false : url)).filter((url) => !url);
					return [...falsy, ...right];
				}
				const kept = left.filter((url) => (node.operator === '||' ? url : url !== null));
				const usesRight =
					kept.length < left.length || kept.some((url) => url === false || url === UNKNOWN);
				return usesRight ? [...kept, ...right] : kept;
			}
			case 'CallExpression': {
				const functions = this.pathsExportsOf(node.callee);
				const marks = functions.flatMap((name) => PATHS_EXPORTS.get(name ?? '') ?? []);
				if (marks.length === 0) return [UNKNOWN];
				if (functions.includes(null)) return [SOMETIMES_RESOLVED];
				const [path] = node.arguments;
				return marks.flatMap((mark) =>
					// `resolve('/search?q=a') + '&page=2'`
					(path ? this.evaluate(path) : ['']).map((url) => (url && /[#?]/u.test(url) ? OPEN : mark))
				);
			}
			case 'Identifier':
			case 'MemberExpression': {
				if (node.type === 'Identifier' && node.name === 'undefined') return [null];
				const names = this.pathsExportsOf(node);
				if (names.length > 0 && names.every((name) => name === 'base' || name === 'assets')) {
					return [OPEN];
				}
				const urls = this.sourcesOf(node).flatMap((source) => this.evaluateSource(source));
				return areAlike(urls) || !this.isGuarded(node) ? urls : [UNKNOWN];
			}
			default:
				return [UNKNOWN];
		}
	}

	/** Whether the code may use only some items, as in `link.external ? link.href : …`. */
	private isGuarded(node: TSESTree.Identifier | TSESTree.MemberExpression): boolean {
		let object: TSESTree.Node = node;
		while (object.type === 'MemberExpression') object = this.unwrap(object.object);
		const variable = object.type === 'Identifier' ? findVariable(this.context, object) : null;
		let parent = node.parent as TSESTree.Node | undefined;
		while (parent && parent !== variable?.scope.block) {
			switch ((parent as TSESTree.Node | AST.SvelteIfBlock).type) {
				case 'ConditionalExpression':
				case 'LogicalExpression':
				case 'IfStatement':
				case 'SwitchStatement':
				case 'SvelteIfBlock':
					return true;
				default:
			}
			// `if (link.external) return;`
			if (
				parent.type === 'BlockStatement' &&
				parent.body.some(({ type }) => type === 'IfStatement' || type === 'SwitchStatement')
			) {
				return true;
			}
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
					this.definitionOf(rune) === null;
				return isRune && node.arguments.length === 1 ? this.unwrap(node.arguments[0]) : node;
			}
			default:
				return node;
		}
	}

	private definitionsOf(node: TSESTree.Identifier): Definition[] {
		return this.definitions.get(node) ?? visibleDefinitions(findVariable(this.context, node), node);
	}

	private definitionOf(node: TSESTree.Identifier): Definition | null {
		const definitions = this.definitionsOf(node);
		return definitions.length === 1 ? definitions[0] : null;
	}

	/**
	 * The names of the exports of `$app/paths` that the expression can be: `*` is all of them, and
	 * null is something else. A missing value (null or undefined) is left out.
	 */
	private pathsExportsOf(expression: TSESTree.Expression): (string | null)[] {
		const node = this.unwrap(expression);
		switch (node.type) {
			case 'MemberExpression':
				return unique(
					this.pathsExportsOf(node.object).map((name) => (name === '*' ? this.keyOf(node) : null))
				);
			case 'ConditionalExpression':
				return unique([
					...this.pathsExportsOf(node.consequent),
					...this.pathsExportsOf(node.alternate)
				]);
			case 'LogicalExpression':
				return unique([...this.pathsExportsOf(node.left), ...this.pathsExportsOf(node.right)]);
			case 'Literal':
				return node.raw === 'null' ? [] : [null];
			case 'Identifier': {
				if (node.name === 'undefined') return [];
				const definitions = this.definitionsOf(node);
				if (definitions.length === 0) return [null];
				return unique(
					definitions.flatMap((definition) => {
						let names = this.pathsExports.get(definition);
						if (names === undefined) {
							// `a = b; b = a` adds nothing.
							this.pathsExports.set(definition, []);
							names = this.findPathsExports(definition);
							this.pathsExports.set(definition, names);
						}
						return names;
					})
				);
			}
			default:
				return [null];
		}
	}

	private findPathsExports(definition: Definition): (string | null)[] {
		if (definition.type === 'ImportBinding') {
			const { parent, node } = definition;
			if (parent.type !== 'ImportDeclaration' || parent.source.value !== '$app/paths') {
				return [null];
			}
			if (node.type === 'ImportNamespaceSpecifier') return ['*'];
			if (node.type !== 'ImportSpecifier') return [null];
			return [node.imported.type === 'Identifier' ? node.imported.name : node.imported.value];
		}
		// With a parameter or a prop, the function is not known, also if there is a default value.
		if (definition.type !== 'Variable' || this.isProp(definition)) return [null];
		const writes = this.referencesOf(definition).filter(isReassignment);
		return unique(
			[definition.name, ...writes.map(({ identifier }) => identifier)].flatMap((name) =>
				this.pathsExportsOfPattern(name)
			)
		);
	}

	/** The same for the value that a part of a declaration or an assignment gets. */
	private pathsExportsOfPattern(pattern: TSESTree.Node): (string | null)[] {
		const { parent } = pattern;
		switch (parent?.type) {
			case 'VariableDeclarator':
				return parent.init ? this.pathsExportsOf(parent.init) : [];
			case 'AssignmentExpression':
				return this.pathsExportsOf(parent.right);
			case 'AssignmentPattern':
				return [...this.pathsExportsOfPattern(parent), ...this.pathsExportsOf(parent.right)];
			case 'Property':
				return this.pathsExportsOfPattern(parent.parent).map((name) =>
					name === '*' ? getPropertyName(parent) : null
				);
			default:
				return [null];
		}
	}

	private referencesOf(definition: Definition): Reference[] {
		return this.references.get(definition) ?? [];
	}

	/** Whether it is from `$props()`, or `export let` in the instance script. */
	private isProp(definition: Definition): boolean {
		if (definition.type !== 'Variable') return false;
		const { name, node, parent } = definition;
		const callee = node.init?.type === 'CallExpression' ? node.init.callee : null;
		if (callee?.type === 'Identifier' && callee.name === '$props') return true;
		const isExported =
			parent.parent.type === 'ExportNamedDeclaration' ||
			this.referencesOf(definition).some(
				({ identifier }) => identifier.parent.type === 'ExportSpecifier'
			);
		return isExported && parent.kind !== 'const' && isInModule(name) === false;
	}

	/** Finds where the value of a variable is written. */
	private bindingOf(definition: Definition): Binding | null {
		const path: Binding['path'] = [];
		let isConstant =
			!this.referencesOf(definition).some(isReassignment) && !this.isProp(definition);
		let pattern: TSESTree.Node | undefined = definition.name;
		while (pattern?.parent) {
			const parent = pattern.parent as TSESTree.Node | AST.SvelteEachBlock;
			if (parent.type === 'SvelteEachBlock') {
				return parent.context === pattern
					? { init: parent.expression, each: true, path, isConstant }
					: null;
			}
			if (parent.type === 'VariableDeclarator') {
				return parent.init && { init: parent.init, each: false, path, isConstant };
			}
			if (parent.type === 'ArrayPattern') {
				path.unshift(String(parent.elements.indexOf(pattern as TSESTree.DestructuringPattern)));
			} else if (parent.type === 'Property') {
				path.unshift(getPropertyName(parent));
			} else if (parent.type === 'AssignmentPattern' || parent.type === 'RestElement') {
				isConstant = false;
				// The items or properties that are left.
				if (parent.type === 'RestElement') {
					pattern = parent.parent;
					continue;
				}
			} else if (parent.type !== 'ObjectPattern') {
				return null;
			}
			pattern = parent;
		}
		return null;
	}

	private keyOf(node: TSESTree.MemberExpression): string | null {
		return getPropertyName(node, getScope(this.context, node));
	}

	/** The expressions that the value of a variable or a property comes from. */
	private sourcesOf(node: TSESTree.Identifier | TSESTree.MemberExpression): Source[] {
		if (node.type === 'MemberExpression') {
			return this.propertiesOf(node.object, this.keyOf(node));
		}
		const definition = this.definitionOf(node);
		if (definition === null) return [null];
		let sources = this.sources.get(definition);
		if (sources === undefined) {
			this.sources.set(definition, [null]);
			const binding = this.bindingOf(definition);
			if (!binding || !(binding.isConstant || this.isFindingChanges)) return [null];
			sources = binding.each ? this.itemsOf(binding.init) : [binding.init];
			for (const key of binding.path) {
				sources = sources.flatMap((source) => (source ? this.propertiesOf(source, key) : [source]));
			}
			this.sources.set(definition, sources);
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
				return [!this.isFindingChanges && this.changed.has(node) ? null : node];
			case 'ConditionalExpression':
				return [...this.literalsOf(node.consequent), ...this.literalsOf(node.alternate)];
			case 'LogicalExpression': {
				const right = this.literalsOf(node.right);
				// An object is truthy.
				if (node.operator === '&&') return [undefined, ...right];
				const left = this.literalsOf(node.left);
				return left.every(Boolean)
					? left
					: [...left.filter((literal) => literal !== undefined), ...right];
			}
			case 'Literal':
				return [node.raw === 'null' ? undefined : null];
			case 'Identifier':
			case 'MemberExpression':
				if (node.type === 'Identifier' && node.name === 'undefined') return [undefined];
				return this.sourcesOf(node).flatMap((source) =>
					source ? this.literalsOf(source) : [source]
				);
			default:
				return [null];
		}
	}

	private itemsOf(expression: TSESTree.Expression): Source[] {
		return this.literalsOf(expression).flatMap((literal) =>
			literal?.type === 'ArrayExpression' ? elementsOf(literal) : [null]
		);
	}

	private propertiesOf(expression: TSESTree.Expression, key: string | null): Source[] {
		return this.literalsOf(expression).flatMap((literal) => {
			if (!literal) return [literal];
			const value = key === null ? null : this.propertyOf(literal, key);
			return value === null && this.isFindingChanges
				? (this.partsOf(literal) as TSESTree.Expression[])
				: [value];
		});
	}

	private propertyOf(literal: LiteralObject, key: string): Source {
		if (literal.type === 'ObjectExpression') {
			const { values, missing } = this.valuesOf(literal);
			return values.has(key) ? values.get(key) : missing;
		}
		const items = elementsOf(literal);
		// A spread moves the items after it.
		return !/^\d+$/u.test(key) || items.slice(0, Number(key) + 1).includes(null)
			? null
			: items[Number(key)];
	}

	/** The last value of each property. Anything before a spread or an unknown key is not known. */
	private valuesOf(object: TSESTree.ObjectExpression): Properties {
		let result = this.properties.get(object);
		if (result === undefined) {
			result = { values: new Map(), missing: undefined };
			for (const property of object.properties) {
				const key =
					property.type === 'Property'
						? getPropertyName(property, getScope(this.context, property))
						: null;
				if (key === null) {
					result = { values: new Map(), missing: null };
				} else {
					const { kind, value } = property as TSESTree.Property;
					result.values.set(key, kind === 'init' ? (value as TSESTree.Expression) : null);
				}
			}
			this.properties.set(object, result);
		}
		return result;
	}

	/** The expressions in a literal. A spread shares the objects of the original. */
	private partsOf(literal: LiteralObject): TSESTree.Node[] {
		let parts = this.parts.get(literal);
		if (parts === undefined) {
			this.parts.set(literal, []);
			const entries = literal.type === 'ArrayExpression' ? literal.elements : literal.properties;
			parts = unique(
				entries.flatMap((entry): TSESTree.Node[] => {
					if (entry === null) return [];
					if (entry.type === 'Property') return [entry.value];
					if (entry.type !== 'SpreadElement') return [entry];
					return this.literalsOf(entry.argument).flatMap((other) =>
						other ? this.partsOf(other) : []
					);
				})
			);
			this.parts.set(literal, parts);
		}
		return parts;
	}

	/** Marks the literals that a use of a variable may change. */
	private findChange(reference: Reference): void {
		let node: TSESTree.Node = reference.identifier;
		const definition = this.definitionOf(reference.identifier as TSESTree.Identifier);
		const binding = reference.isWrite() && definition ? this.bindingOf(definition) : null;
		// A write to the item of `{#each}` changes the list.
		if (binding?.each) this.markChanged(binding.init);
		while (this.literalsOf(node as TSESTree.Expression).some(Boolean)) {
			const parent = node.parent as TSESTree.Node | AST.SvelteEachBlock | AST.SvelteSpreadAttribute;
			if (isOnlyRead(node, parent)) return;
			if (parent.type === 'SvelteEachBlock' || parent.type === 'VariableDeclarator') {
				const pattern = parent.type === 'SvelteEachBlock' ? parent.context : parent.id;
				// The uses of the new variables are checked on their own.
				const isFollowed = [...(pattern ? iterateIdentifiers(pattern) : [])].every(
					(name) => this.definitionOf(name) !== null
				);
				if (!isFollowed) this.markChanged(node);
				return;
			}
			if (parent.type === 'SpreadElement' || parent.type === 'SvelteSpreadAttribute') {
				// It copies the object, but not the objects in it.
				if (
					parent.parent?.type !== 'ArrayExpression' &&
					parent.parent?.type !== 'ObjectExpression'
				) {
					this.markPartsChanged(node);
					return;
				}
				node = parent.parent;
			} else if (parent.type === 'Property') {
				node = parent.parent;
			} else if (
				// `$state(node)`, `node as T` and so on.
				this.unwrap(parent) !== parent ||
				parent.type === 'ArrayExpression' ||
				parent.type === 'ConditionalExpression' ||
				parent.type === 'LogicalExpression' ||
				(parent.type === 'MemberExpression' && parent.object === node && !this.isWritten(parent))
			) {
				node = parent;
			} else {
				this.markChanged(node);
				return;
			}
		}
	}

	/** Marks the literals in the value, and the literals in them. */
	private markChanged(node: TSESTree.Node): void {
		for (const literal of this.literalsOf(node as TSESTree.Expression)) {
			if (literal) this.changed.add(literal);
		}
		this.markPartsChanged(node);
	}

	private markPartsChanged(node: TSESTree.Node): void {
		for (const literal of this.literalsOf(node as TSESTree.Expression)) {
			if (!literal || this.withChangedParts.has(literal)) continue;
			this.withChangedParts.add(literal);
			for (const part of this.partsOf(literal)) this.markChanged(part);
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
				return (
					parent.callee === node &&
					!(
						READING_METHODS.has(this.keyOf(member) ?? '') &&
						this.literalsOf(member.object).every((literal) => literal?.type === 'ArrayExpression')
					)
				);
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

	/** Uses the type information for what the code does not show. */
	private applyType(node: TSESTree.Node, urls: Url[]): Url[] {
		const tsNode = this.tsTools?.service.esTreeNodeToTSNodeMap.get(node as never);
		if (!this.tsTools || !tsNode) return unique(urls);
		const { service, ts } = this.tsTools;
		const checker = service.program.getTypeChecker();
		const type = checker.getTypeAtLocation(tsNode);

		// The author can say it, as in `'/handled-in-hook' as ResolvedPathname`.
		let writtenType =
			node.type === 'TSAsExpression' || node.type === 'TSTypeAssertion' ? type : null;
		if (node.type === 'MemberExpression') {
			const declaration = checker.getSymbolAtLocation(tsNode)?.valueDeclaration;
			if (declaration && 'type' in declaration && declaration.type) {
				writtenType = checker.getTypeAtLocation(declaration);
			}
		} else if (node.type === 'Identifier') {
			const name = this.definitionOf(node)?.name as TSESTree.Node | undefined;
			// A type of a constant is narrowed where it is used.
			if (name && (name.parent!.type === 'Property' || 'typeAnnotation' in name)) {
				const declared = service.esTreeNodeToTSNodeMap.get(name as never);
				if (declared) writtenType = checker.getTypeAtLocation(declared);
			}
		}
		const isWritten = writtenType !== null && this.isResolvedPathname(writtenType);
		const isResolved =
			isWritten ||
			((urls.includes(UNKNOWN) || urls.includes(SOMETIMES_RESOLVED)) &&
				this.isResolvedPathname(type));

		const { strict, strictNullChecks = strict } = service.program.getCompilerOptions();
		const members = type.isUnion() ? type.types : [type];
		const anything = ts.TypeFlags.Any | ts.TypeFlags.Unknown;
		const nullish = ts.TypeFlags.Null | ts.TypeFlags.Undefined | anything;
		const isNullable = !strictNullChecks || members.some(({ flags }) => flags & nullish);
		const isBoolean =
			!strictNullChecks ||
			members.some(({ flags }) => flags & (ts.TypeFlags.BooleanLike | anything));
		const typed = unique(
			urls.flatMap((url): Url[] => {
				if (url === null) return isNullable ? [null] : [];
				if (url === false) return isBoolean ? [false] : isNullable ? [null] : [];
				const isUnknown = url === UNKNOWN || url === SOMETIMES_RESOLVED;
				if (!isResolved || url.startsWith(OPEN) || !(isWritten || isUnknown)) return [url];
				return isNullable && strictNullChecks ? [RESOLVED, null] : [RESOLVED];
			})
		);
		return typed.length === 0 ? urls : typed;
	}

	/** Whether the type is `ResolvedPathname` from `$app/types`, without null and undefined. */
	private isResolvedPathname(nullable: TS.Type): boolean {
		const { service, ts } = this.tsTools!;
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
		const type = checker.getNonNullableType(nullable);
		// `Pathname` is assignable to `ResolvedPathname`, but not the other way around.
		return (
			this.resolvedPathname !== null &&
			(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Never)) === 0 &&
			checker.isTypeAssignableTo(type, this.resolvedPathname) &&
			checker.isTypeAssignableTo(this.resolvedPathname, type)
		);
	}
}

/** The items of an array, with null for a spread. */
function elementsOf(array: TSESTree.ArrayExpression): Source[] {
	return array.elements.map((item) =>
		item?.type === 'SpreadElement' ? null : (item ?? undefined)
	);
}

/** The operands of `a + b + c`. */
function addends(node: TSESTree.BinaryExpression): TSESTree.Node[] {
	const result: TSESTree.Node[] = [];
	let left: TSESTree.Node = node;
	while (left.type === 'BinaryExpression' && left.operator === '+') {
		result.unshift(left.right);
		left = left.left;
	}
	return [left, ...result];
}

/** Whether the parent only reads the object. */
function isOnlyRead(node: TSESTree.Node, parent: TSESTree.Node | AST.SvelteNode): boolean {
	switch (parent.type) {
		case 'SvelteMustacheTag':
			return parent.parent.type !== 'SvelteAttribute' || isOfHtmlElement(parent.parent);
		case 'SvelteShorthandAttribute':
		case 'SvelteSpreadAttribute':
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
		case 'SvelteEachBlock':
			return parent.expression !== node;
		case 'SvelteIfBlock':
		case 'UnaryExpression':
		case 'TemplateLiteral':
		case 'BinaryExpression':
		case 'ExportSpecifier':
		case 'TSTypeQuery':
			return true;
		default:
			return false;
	}
}

function isOfHtmlElement(
	attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute | AST.SvelteSpreadAttribute
): boolean {
	const element = attribute.parent.parent;
	return element.type === 'SvelteElement' && element.kind === 'html';
}

/**
 * The definitions of a value that a node can see. TypeScript allows a type with the same name. With
 * the TypeScript parser, a name in both `<script module>` and `<script>` is a single variable.
 */
function visibleDefinitions(variable: Variable | null, node: TSESTree.Node): Definition[] {
	// `$href` is the value of the store `href`.
	if (variable === null || variable.name !== (node as TSESTree.Identifier).name) return [];
	const definitions = variable.defs.filter(
		(definition) =>
			definition.type !== 'Type' &&
			!(
				definition.type === 'ImportBinding' &&
				[definition.parent, definition.node].some(
					(imported) => 'importKind' in imported && imported.importKind === 'type'
				)
			)
	);
	if (definitions.length < 2) return definitions;
	const inModule = definitions.filter(({ name }) => isInModule(name));
	const others = definitions.filter((definition) => !inModule.includes(definition));
	return isInModule(node) || others.length === 0 ? inModule : others;
}

/** Whether the node is in `<script module>`, or null if it is not in a script of a component. */
function isInModule(node: TSESTree.Node): boolean | null {
	let current = node as TSESTree.Node | AST.SvelteScriptElement | null | undefined;
	while (current && current.type !== 'SvelteScriptElement') {
		current = current.parent as TSESTree.Node | AST.SvelteScriptElement | null | undefined;
	}
	return current ? isModuleScript(current) : null;
}

/** Whether the code gives another value. The parser adds a reference to each exported variable. */
function isReassignment(reference: Reference): boolean {
	return reference.init !== true && reference.isWrite() && !('sveltePropReference' in reference);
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
			// Whether the link has `rel="external"`, or null if that is not known.
			const values = unique(evaluator.evaluateLast(attribute.parent, 'rel').map(hasExternalToken));
			const external = values.length === 1 ? values[0] : null;
			if (external === true || (external === null && !strict)) return;
			const problem = findProblem(evaluator.evaluateLast(attribute.parent, 'href'), true);
			report(
				attribute,
				problem && external === null ? 'unverified' : problem,
				'linkWithoutResolve'
			);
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
