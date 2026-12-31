import type { TSESTree } from '@typescript-eslint/types';
import type {
	Definition,
	DefinitionType,
	Reference,
	Variable
} from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type * as TS from 'typescript';
import { getPropertyName, ReferenceTracker } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { findVariable, getScope, isModuleScript, iterateIdentifiers } from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import { type TSTools, getTypeScriptTools } from '../utils/ts-utils/index.js';
import type { RuleContext } from '../types.js';

/** A possible value. A string can contain the marks below, and null is null or undefined. */
type Url = string | number | boolean | null;

/** Text that is not known. */
const UNKNOWN = '\uE000';
/** The same, but it is not empty. A `?` follows if it can have a query or a hash. */
const UNKNOWN_TEXT = '\uE000\uE000';
/** An unknown value that is not null or undefined. */
const NOT_NULLISH = [UNKNOWN_TEXT, ''];
/** The result of `resolve()`. Only a query or a hash can follow it. */
const RESOLVED = '\uE001';
/** Another base path or URL from `$app/paths`. Any text can follow it. */
const OPEN = '\uE002';
/** The result of a function that is `resolve()` or `asset()` only in some cases. */
const SOMETIMES_RESOLVED = '\uE003';
/** The falsy value of an unknown left side of `&&`. It is not checked. */
const FALSY = '\uE004';

const PATHS_EXPORTS = new Map([
	['resolve', RESOLVED],
	['resolveRoute', RESOLVED],
	['asset', OPEN],
	['base', OPEN],
	['assets', OPEN]
]);

/** More combinations of values than this are not followed. */
const MAX_COMBINATIONS = 100;

/** From the most important one. */
const PROBLEMS = ['missing', 'pathAfterResolve', 'unverified'] as const;

type Problem = (typeof PROBLEMS)[number];

function problemOf(url: Url, isLink: boolean): Problem | null {
	if (url === null || url === FALSY) return isLink ? null : 'unverified';
	// Browsers ignore these characters.
	// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
	const text = String(url).replace(/^[\u0000-\u0020]+|[\t\n\r]/gu, '');
	if (text === '' || /^[#?]/u.test(text) || text.startsWith(OPEN)) return null;
	if (text.startsWith(SOMETIMES_RESOLVED)) return 'missing';
	if (text.startsWith(RESOLVED)) {
		const suffix = text.slice(1);
		if (suffix.trim() === '' || /^[#?]/u.test(suffix)) return null;
		return suffix.trim().startsWith(UNKNOWN) ? 'unverified' : 'pathAfterResolve';
	}
	if (/^(?:[a-z][\d+\-.a-z]*:|[/\\]{2})/iu.test(text)) return isLink ? null : 'unverified';
	return /^[/\\]/u.test(text) ? 'missing' : 'unverified';
}

/** `nullish` is the text that null and undefined give. */
function textOf(url: Url, nullish: string): string {
	return url === null || url === FALSY ? nullish : String(url);
}

function hasExternalToken(rel: Url): boolean | null {
	const tokens = textOf(rel, '').split(/\s+/u);
	if (tokens.includes('external')) return true;
	return tokens.some((token) => token.includes(UNKNOWN)) ? null : false;
}

// ----------------------------------------------------------------------------
// Values
// ----------------------------------------------------------------------------

function unique<T>(values: T[]): T[] {
	return [...new Set(values)];
}

/** Only some of the alternatives may be used, so all texts are unknown if only some are reported. */
function settle(urls: Url[]): Url[] {
	const reported = urls.map((url) => (problemOf(url, true) ?? 'unverified') !== 'unverified');
	if (unique(reported).length < 2) return urls;
	return urls.map((url) => {
		if (!isTruthyUrl(url)) return url;
		return /[#?]/u.test(String(url)) ? `${UNKNOWN_TEXT}?` : UNKNOWN_TEXT;
	});
}

function concat(parts: Url[][], nullish: string): Url[] {
	let texts = [''];
	for (const part of parts) {
		const isTooMany = texts.length > 1 && texts.length * part.length > MAX_COMBINATIONS;
		const followers = isTooMany ? [`${UNKNOWN_TEXT}?`] : part.map((url) => textOf(url, nullish));
		texts = unique(
			texts.flatMap((start) =>
				followers.map((text) => (text === UNKNOWN && start.endsWith(text) ? start : start + text))
			)
		);
	}
	return settle(texts);
}

/** null if it is not known, and undefined if it is or can be nullish. */
type Truthiness = boolean | null | undefined;

function isTruthyUrl(url: Url): Truthiness {
	if (url === null || url === FALSY) return undefined;
	return url === UNKNOWN ? null : Boolean(url);
}

/** What `&&`, `||` and `??` give. `decide` gives what an unknown left side can be in the result. */
function combine<T>(
	operator: TSESTree.LogicalExpression['operator'],
	left: T[],
	right: T[],
	isTruthy: (value: T) => Truthiness,
	decide: (operator: string, value: T) => T[]
): T[] {
	const kept = left.filter((value) => {
		if (operator === '??') return isTruthy(value) !== undefined;
		return operator === '&&' ? !isTruthy(value) : isTruthy(value) || isTruthy(value) === null;
	});
	const isUnknown = kept.some((value) => isTruthy(value) === null);
	return [
		...kept.flatMap((value) => (isTruthy(value) === null ? decide(operator, value) : value)),
		...(kept.length < left.length || isUnknown ? right : [])
	];
}

/**
 * Where a value comes from: an expression, or the name of an export of `$app/paths` (`*` is all of
 * them, '' is a value from other code). null is not known, and undefined is no value.
 */
type Source = TSESTree.Expression | string | null | undefined;

/** `functions` has all values of a variable that is reassigned. `objects` can also be changed. */
type Purpose = 'urls' | 'functions' | 'objects';

/** A URL, and what gives it. */
type Candidate = { url: Url; node: TSESTree.Node | AST.SvelteStartTag['attributes'][number] };

type LiteralObject = TSESTree.ObjectExpression | TSESTree.ArrayExpression;

/** Methods of arrays that only compare or read the items. */
const READING_METHODS = new Set(['includes', 'indexOf', 'lastIndexOf', 'join']);

const WRAPPERS =
	/^(?:TS(?:As|Instantiation|NonNull|Satisfies)Expression|TSTypeAssertion|ChainExpression)$/u;

/** The runes that keep a value. */
const RUNES = /^\$(?:state(?:\.raw)?|derived)$/u;

/** Nodes that only read the value of their expression. */
const READERS =
	/^(?:(?:DoWhile|Expression|For|ForIn|If|Switch|While)Statement|SwitchCase|(?:Binary|Unary)Expression|TemplateLiteral|ExportSpecifier|TSQualifiedName|TSTypeQuery|Svelte(?:DebugTag|EachBlock|IfBlock|KeyBlock))$/u;

/** The key for all items of an array. */
const ITEMS = Symbol('items');

/** null is a key that is not known. */
type Key = string | null | typeof ITEMS;

/** Reads the values of expressions, through constants and objects that the code only reads. */
class UrlEvaluator {
	private readonly context: RuleContext;

	private readonly tsTools: TSTools | null;

	private readonly checker: TS.TypeChecker | undefined;

	/** The text that null and undefined give in `href="{a}{b}"`. */
	private readonly nullishText: string;

	private readonly urls = new Map<TSESTree.Node, Url[]>();

	/** The definitions that each identifier can refer to. */
	private readonly definitions = new Map<TSESTree.Node, Definition[]>();

	private readonly references = new Map<Definition, Reference[]>();

	private readonly values: Record<Purpose, Map<TSESTree.Node, Source[]>> = {
		urls: new Map(),
		functions: new Map(),
		objects: new Map()
	};

	private readonly unchanged = new Map<TSESTree.Node, boolean>();

	private resolvedPathname: TS.Type | null | undefined;

	public constructor(context: RuleContext) {
		this.context = context;
		this.tsTools = getTypeScriptTools(context);
		this.checker = this.tsTools?.service.program.getTypeChecker();
		this.nullishText = getSvelteContext(context)?.svelteVersion === '3/4' ? UNKNOWN : '';
		const references = context.sourceCode.scopeManager.scopes.flatMap((scope) => scope.references);
		for (const reference of references) {
			if (!reference.resolved) continue;
			const definitions = visibleDefinitions(reference.resolved, reference.identifier);
			this.definitions.set(reference.identifier, definitions);
			for (const definition of definitions) {
				// The parser also adds a reference to each exported variable.
				if (reference.identifier === definition.name || 'sveltePropReference' in reference)
					continue;
				const others = this.references.get(definition);
				if (others) others.push(reference);
				else this.references.set(definition, [reference]);
			}
		}
	}

	/** What sets the last value of an attribute, in the order of the attributes and the spreads. */
	public evaluateLast(startTag: AST.SvelteStartTag, name: string): Candidate[] {
		let candidates: Candidate[] = [];
		for (const attribute of startTag.attributes) {
			if (attribute.type === 'SvelteSpreadAttribute') {
				const sources = unique(this.propertiesOf([attribute.argument], name, 'urls'));
				const known = sources.filter((source) => source !== undefined);
				// Something unknown may not set it.
				const node = known.some(Boolean) ? attribute : (candidates[0]?.node ?? attribute);
				const urls = this.applyType(attribute.argument, this.evaluateSources(known), name);
				// The objects that do not set it are also alternatives.
				const all = known.length < sources.length ? settle([...urls, null]) : urls;
				if (known.length === sources.length) candidates = [];
				else if (candidates.length === 0) candidates = [{ url: null, node: attribute }];
				candidates.push(...urls.map((_, index) => ({ url: all[index], node })));
			} else if (
				(attribute.type === 'SvelteAttribute' || attribute.type === 'SvelteShorthandAttribute') &&
				attribute.key.name === name
			) {
				candidates = this.evaluateAttribute(attribute).map((url) => ({ url, node: attribute }));
			}
		}
		return candidates;
	}

	private evaluateAttribute(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): Url[] {
		if (attribute.type === 'SvelteShorthandAttribute') return this.evaluate(attribute.value);
		const parts = attribute.value.map((part) =>
			part.type === 'SvelteLiteral' ? [part.value] : this.evaluate(part.expression)
		);
		return parts.length === 1 ? parts[0] : concat(parts, this.nullishText);
	}

	private evaluateSources(sources: Source[]): Url[] {
		const urls = sources.flatMap((source) => {
			if (source === undefined) return [null];
			if (source === 'base' || source === 'assets') return [OPEN];
			return source === null || typeof source === 'string' ? [UNKNOWN] : this.evaluate(source);
		});
		return sources.length > 1 ? settle(urls) : urls;
	}

	public evaluate(node: TSESTree.Node): Url[] {
		const cached = this.urls.get(node);
		if (cached) return cached;
		// For a value that depends on itself.
		this.urls.set(node, [UNKNOWN]);
		const urls = unique(this.applyType(node, this.evaluateNode(node)));
		this.urls.set(node, urls);
		return urls;
	}

	private evaluateNode(original: TSESTree.Node): Url[] {
		const node = this.unwrap(original);
		if (node !== original) return this.evaluate(node);
		switch (node.type) {
			case 'Literal':
				if (typeof node.value === 'object' || typeof node.value === 'bigint') {
					return [isNullLiteral(node) ? null : UNKNOWN];
				}
				return [node.value];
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
				const [left, right] = [node.left, node.right].map((it) => this.evaluate(it));
				return combine(node.operator, left, right, isTruthyUrl, (operator) => {
					if (operator === '&&') return [FALSY];
					return operator === '||' ? [UNKNOWN_TEXT] : NOT_NULLISH;
				});
			}
			case 'CallExpression': {
				const values = this.valuesOf(node.callee, 'functions');
				const functions = values.filter((value) => value !== undefined && !isNullLiteral(value));
				const marks = functions.flatMap((name) => PATHS_EXPORTS.get(name as string) ?? []);
				if (marks.length === 0) return [UNKNOWN];
				const isOptional =
					node.optional || this.context.sourceCode.getText(node.callee).includes('?.');
				const missing = functions.length < values.length && isOptional ? [null] : [];
				if (marks.length < functions.length) return [SOMETIMES_RESOLVED, ...missing];
				const [path] = node.arguments;
				const paths = path ? this.evaluate(path) : [''];
				// `resolve('/search?q=a') + '&page=2'`
				const hasQuery = paths.some((url) => /[#?]/u.test(String(url)));
				return [...marks.map((mark) => (hasQuery ? OPEN : mark)), ...missing];
			}
			case 'Identifier':
			case 'MemberExpression':
				return this.evaluateSources(this.sourcesOf(node, 'urls'));
			default:
				return [UNKNOWN];
		}
	}

	/** Without TypeScript syntax, `?.` and the runes that keep a value. */
	private unwrap(node: TSESTree.Node): TSESTree.Node {
		if (WRAPPERS.test(node.type)) return this.unwrap((node as TSESTree.ChainExpression).expression);
		if (node.type !== 'CallExpression' || node.arguments.length !== 1) return node;
		const isRune = RUNES.test(this.context.sourceCode.getText(node.callee));
		return isRune ? this.unwrap(node.arguments[0]) : node;
	}

	private definitionsOf(node: TSESTree.Identifier): Definition[] {
		return this.definitions.get(node) ?? visibleDefinitions(findVariable(this.context, node), node);
	}

	private referencesOf(definition: Definition): Reference[] {
		return this.references.get(definition) ?? [];
	}

	/** Whether it is from `$props()`, or `export let` in the instance script. */
	private isProp(definition: Definition): boolean {
		if (definition.type !== 'Variable') return false;
		const { name, node, parent } = definition;
		if (node.init && /^\$props[(<]/u.test(this.context.sourceCode.getText(node.init))) return true;
		const isExported =
			parent.parent.type === 'ExportNamedDeclaration' ||
			this.referencesOf(definition).some((it) => it.identifier.parent.type === 'ExportSpecifier');
		return isExported && parent.kind !== 'const' && isInModule(name) === false;
	}

	/** All values that an expression can have, through variables and properties. */
	private valuesOf(expression: TSESTree.Node, purpose: Purpose): Source[] {
		const cache = this.values[purpose];
		const cached = cache.get(expression);
		if (cached) return cached;
		// `a = b; b = a` adds nothing.
		cache.set(expression, purpose === 'functions' ? [] : [null]);
		const values = unique(this.findValues(this.unwrap(expression), purpose));
		cache.set(expression, values);
		return values;
	}

	private findValues(node: TSESTree.Node, purpose: Purpose): Source[] {
		switch (node.type) {
			case 'ConditionalExpression':
				return [node.consequent, node.alternate].flatMap((it) => this.valuesOf(it, purpose));
			case 'LogicalExpression': {
				const [left, right] = [node.left, node.right].map((it) => this.valuesOf(it, purpose));
				return combine(node.operator, left, right, isTruthySource, (operator, value) => [
					operator === '&&' ? undefined : value
				]);
			}
			case 'Identifier':
			case 'MemberExpression':
				return this.expand(this.sourcesOf(node, purpose), purpose);
			default:
				return [node as TSESTree.Expression];
		}
	}

	private expand(sources: Source[], purpose: Purpose): Source[] {
		return sources.flatMap((source) =>
			source && typeof source !== 'string' ? this.valuesOf(source, purpose) : [source]
		);
	}

	/** The expressions that a variable or a property gets its value from. */
	private sourcesOf(
		node: TSESTree.Identifier | TSESTree.MemberExpression,
		purpose: Purpose
	): Source[] {
		if (node.type === 'MemberExpression') {
			return this.propertiesOf([node.object], this.keyOf(node), purpose);
		}
		if (node.name === 'undefined') return [undefined];
		const definitions = this.definitionsOf(node);
		if (definitions.length === 0) return [''];
		if (definitions.length > 1 && purpose !== 'functions') return [null];
		return definitions.flatMap((definition) => {
			if (definition.type === 'ImportBinding') return [pathsExportOf(definition)];
			// The function of a parameter or a prop is not known, also if there is a default value.
			// The items of `{#each}` are also defined as parameters.
			const { type } = definition.node as TSESTree.Node | AST.SvelteNode;
			const isParameter = definition.type === 'Parameter' && type !== 'SvelteEachBlock';
			if (isParameter || this.isProp(definition)) return [''];
			const writes = this.referencesOf(definition).filter((reference) => reference.isWrite());
			// `let href: string; $: href = …`
			const statement = writes[0]?.identifier.parent.parent?.parent as AST.SvelteNode | undefined;
			if (writes.length === 1 && statement?.type === 'SvelteReactiveStatement') {
				const { init } = definition.node as TSESTree.VariableDeclarator;
				if (init === null) return this.sourcesOfPattern(writes[0].identifier, purpose);
			}
			if (writes.length > 0 && purpose !== 'functions') return [null];
			return [definition.name, ...writes.map(({ identifier }) => identifier)].flatMap((name) =>
				this.sourcesOfPattern(name, purpose)
			);
		});
	}

	/** The sources of a part of a declaration, of an assignment or of the items of `{#each}`. */
	private sourcesOfPattern(pattern: TSESTree.Node, purpose: Purpose): Source[] {
		const parent = pattern.parent as TSESTree.Node | AST.SvelteEachBlock;
		switch (parent.type) {
			case 'VariableDeclarator': {
				const loop = parent.parent.parent;
				if (loop.type === 'ForOfStatement') return this.propertiesOf([loop.right], ITEMS, purpose);
				return [parent.init ?? (purpose === 'functions' ? undefined : null)];
			}
			case 'AssignmentExpression':
				return [parent.right];
			case 'SvelteEachBlock':
				if (parent.context !== pattern) return [''];
				return this.propertiesOf([parent.expression], ITEMS, purpose);
			case 'Property':
			case 'ArrayPattern': {
				const [object, key] =
					parent.type === 'Property'
						? [parent.parent, this.keyOf(parent)]
						: [parent, String(parent.elements.indexOf(pattern as TSESTree.DestructuringPattern))];
				return this.propertiesOf(this.sourcesOfPattern(object, purpose), key, purpose);
			}
			case 'AssignmentPattern': {
				const sources = this.sourcesOfPattern(parent, purpose);
				return sources.flatMap((source) => {
					const values = this.expand([source], purpose);
					if (!values.includes(undefined)) return [source];
					return values.map((value) => (value === undefined ? parent.right : value));
				});
			}
			default:
				return [null];
		}
	}

	private keyOf(node: TSESTree.MemberExpression | TSESTree.Property): string | null {
		return getPropertyName(node, node.computed ? getScope(this.context, node) : undefined);
	}

	private propertiesOf(objects: Source[], key: Key, purpose: Purpose): Source[] {
		return this.expand(objects, purpose).flatMap((object): Source[] => {
			// `{...false}` sets nothing.
			const isTruthy = isTruthySource(object);
			if (!isTruthy && isTruthy !== null) return key === ITEMS ? [] : [undefined];
			if (object === null) return [null];
			if (object === '*') return [typeof key === 'string' ? key : null];
			if (!isLiteralObject(object)) return [''];
			if (purpose !== 'objects' && !this.isUnchanged(object)) return [null];
			return this.propertiesOfLiteral(object, key);
		});
	}

	private propertiesOfLiteral(object: LiteralObject, key: Key): Source[] {
		if (object.type === 'ArrayExpression') {
			const items = object.elements;
			if (key === ITEMS) return items.map(itemOf);
			if (key === null) return [null];
			// `length` and the methods.
			if (!/^\d+$/u.test(key)) return [''];
			// A spread moves the items after it.
			const isMoved = items.slice(0, Number(key)).some((item) => item?.type === 'SpreadElement');
			return [isMoved ? null : itemOf(items[Number(key)])];
		}
		if (typeof key !== 'string') return [null];
		const names = object.properties.map((it) => (it.type === 'Property' ? this.keyOf(it) : null));
		const index = Math.max(names.lastIndexOf(key), names.lastIndexOf(null));
		if (index === -1) return [undefined];
		const { kind, value } = object.properties[index] as TSESTree.Property;
		return [names[index] === key && kind === 'init' ? (value as TSESTree.Expression) : null];
	}

	/** Whether the code only reads the object, and everything that contains it. */
	private isUnchanged(object: LiteralObject): boolean {
		let root: TSESTree.Node = object;
		while (['ArrayExpression', 'ObjectExpression', 'Property'].includes(root.parent!.type)) {
			root = root.parent!;
		}
		const isUnchanged = this.unchanged.get(root) ?? this.isOnlyRead(root, new Set());
		this.unchanged.set(root, isUnchanged);
		return isUnchanged;
	}

	/** Whether all uses of a value are known to only read it, also after it gets another name. */
	private isOnlyRead(node: TSESTree.Node, seen: Set<Definition>): boolean {
		const parent = node.parent as TSESTree.Node | AST.SvelteNode;
		// `$state(links)`, `links as Link[]` and so on.
		const wrapper = node.parent!;
		if (this.unwrap(wrapper) !== wrapper) return this.isOnlyRead(wrapper, seen);
		if (isWritten(node, parent)) return false;
		const callee = parent.type === 'CallExpression' ? this.unwrap(parent.callee) : null;
		const isReading =
			callee?.type === 'MemberExpression' && READING_METHODS.has(this.keyOf(callee) ?? '');
		if (callee && (parent as TSESTree.CallExpression).callee === node) return isReading;
		// A text can be used in any way.
		const canBeObject = this.valuesOf(node, 'objects').some(
			(value) => value === null || isLiteralObject(value)
		);
		if (!canBeObject) return true;
		// `links.indexOf(link)`
		if (isReading) {
			const arrays = this.valuesOf(callee.object, 'objects');
			return arrays.every((it) => isLiteralObject(it) && it.type === 'ArrayExpression');
		}
		const pattern = patternOf(node, parent);
		if (pattern) {
			return [...iterateIdentifiers(pattern)].every((name) => {
				const definitions = this.definitionsOf(name);
				if (definitions.length !== 1 || this.isProp(definitions[0])) return false;
				if (seen.has(definitions[0])) return true;
				seen.add(definitions[0]);
				return this.referencesOf(definitions[0]).every(
					(reference) =>
						reference.identifier === name ||
						// `current = link` does not change the object.
						(reference.isWrite() && reference.identifier.parent.type === 'AssignmentExpression') ||
						this.isOnlyRead(reference.identifier, seen)
				);
			});
		}
		if (READERS.test(parent.type)) return true;
		switch (parent.type) {
			case 'Property':
				return parent.key === node || this.isOnlyRead(parent.parent, seen);
			case 'MemberExpression':
			case 'ConditionalExpression':
			case 'ArrayExpression':
			case 'LogicalExpression':
				return (
					('property' in parent && parent.property === node) ||
					('test' in parent && parent.test === node) ||
					this.isOnlyRead(parent, seen)
				);
			case 'SpreadElement':
				return parent.parent.type !== 'CallExpression' && this.isOnlyRead(parent.parent, seen);
			case 'SvelteMustacheTag':
				return (
					parent.parent.type !== 'SvelteAttribute' ||
					(parent.parent.key.name === 'class' && isHtmlElement(parent.parent.parent.parent))
				);
			case 'SvelteDirective':
				return parent.kind === 'Class';
			case 'SvelteSpreadAttribute':
				return isHtmlElement(parent.parent.parent);
			default:
				return false;
		}
	}

	/** Uses the type for what the code does not show, or if the author wrote the type. */
	private applyType(node: TSESTree.Node, urls: Url[], key: string | null = null): Url[] {
		const { checker } = this;
		const tsNode = this.tsNodeOf(node);
		if (!checker || !tsNode) return urls;

		function propertyOf(object: TS.Node, name: string): TS.Symbol | undefined {
			const type = checker!.getNonNullableType(checker!.getTypeAtLocation(object));
			return checker!.getPropertyOfType(type, name);
		}

		const isMember = key === null && node.type === 'MemberExpression';
		const name = isMember ? this.keyOf(node) : key;
		// `{href}` is a property and a variable.
		const symbol =
			name === null
				? (checker.getShorthandAssignmentValueSymbol(tsNode.parent) ??
					checker.getSymbolAtLocation(tsNode))
				: propertyOf(isMember ? this.tsNodeOf(node.object)! : tsNode, name);
		if (key !== null && !symbol) return urls;
		const type =
			key === null ? checker.getTypeAtLocation(tsNode) : checker.getTypeOfSymbol(symbol!);
		const isNullable = this.isNullable(type);
		// TypeScript also infers `ResolvedPathname` for `href ?? '/about'`, so the type of a variable or
		// a property must be in its declaration. A constant has a narrower type where it is used.
		const { ts } = this.tsTools!;
		let declaration = symbol?.valueDeclaration;
		// `nav.home` can be a destructured export of another file.
		if (declaration && ts.isBindingElement(declaration) && node.type === 'Identifier') {
			const { parent } = this.definitionsOf(node)[0].name as TSESTree.Node;
			const property = parent!.type === 'AssignmentPattern' ? parent!.parent : parent!;
			const source = property.type === 'Property' ? this.keyOf(property) : '';
			// The items of an array and of a record have no declaration.
			if (source !== null) {
				declaration = propertyOf(declaration.parent, source)?.valueDeclaration;
			}
		}
		const isInferred = declaration
			? !ts.isParameter(declaration) && !(declaration as TS.VariableDeclaration).type
			: !symbol &&
				!/^(?:TSAsExpression|TSTypeAssertion|MemberExpression)$/u.test(node.type) &&
				!('typeArguments' in node && node.typeArguments);
		const isWritten =
			!isInferred && this.isResolvedPathname(symbol ? checker.getTypeOfSymbol(symbol) : type);
		const isResolved = isWritten || this.isResolvedPathname(type);
		return urls.flatMap((url): Url[] => {
			if (url === null) return isNullable ? [null] : [];
			if (url === FALSY) return [isNullable ? FALSY : ''];
			if (url === UNKNOWN && isResolved) return isNullable ? [RESOLVED, null] : [RESOLVED];
			if (url === UNKNOWN && !isNullable) return NOT_NULLISH;
			return [isWritten && url && !String(url).startsWith(OPEN) ? RESOLVED : url];
		});
	}

	private tsNodeOf(node: TSESTree.Node): TS.Node | undefined {
		return this.tsTools?.service.esTreeNodeToTSNodeMap.get(node as never);
	}

	private isNullable(type: TS.Type): boolean {
		const { Any, Unknown } = this.tsTools!.ts.TypeFlags;
		return (type.flags & (Any | Unknown)) !== 0 || this.checker!.getNonNullableType(type) !== type;
	}

	/** Whether the type is `ResolvedPathname` from `$app/types`, without null and undefined. */
	private isResolvedPathname(nullable: TS.Type): boolean {
		const checker = this.checker!;
		const { Any, Never } = this.tsTools!.ts.TypeFlags;
		if (this.resolvedPathname === undefined) {
			const types = checker.getAmbientModules().find(({ name }) => name === '"$app/types"');
			const symbol =
				types && checker.getExportsOfModule(types).find(({ name }) => name === 'ResolvedPathname');
			const resolved = symbol ? checker.getDeclaredTypeOfSymbol(symbol) : null;
			// Before `svelte-kit sync`, it is any string.
			const isAny = resolved && checker.isTypeAssignableTo(checker.getStringType(), resolved);
			this.resolvedPathname = isAny ? null : resolved;
		}
		const type = checker.getNonNullableType(nullable);
		// `Pathname` is assignable to `ResolvedPathname`, but not the other way around.
		return (
			this.resolvedPathname !== null &&
			(type.flags & (Any | Never)) === 0 &&
			checker.isTypeAssignableTo(type, this.resolvedPathname) &&
			checker.isTypeAssignableTo(this.resolvedPathname, type)
		);
	}
}

function itemOf(item: TSESTree.ArrayExpression['elements'][number] | undefined): Source {
	return item?.type === 'SpreadElement' ? null : (item ?? undefined);
}

function isNullLiteral(value: unknown): boolean {
	return (value as TSESTree.Literal | null | undefined)?.raw === 'null';
}

function isTruthySource(source: Source): Truthiness {
	if (source === undefined || isNullLiteral(source)) return undefined;
	if (typeof source === 'object' && source?.type === 'Literal') return Boolean(source.value);
	return isLiteralObject(source) || (typeof source === 'string' && source !== '') || null;
}

function isLiteralObject(value: Source): value is LiteralObject {
	return typeof value === 'object' && /^(?:Array|Object)Expression$/u.test(value?.type ?? '');
}

function isHtmlElement(node: AST.SvelteNode): boolean {
	return node.type === 'SvelteElement' && node.kind === 'html';
}

function pathsExportOf({
	parent,
	node
}: Extract<Definition, { type: DefinitionType.ImportBinding }>): string {
	if (parent.type !== 'ImportDeclaration' || parent.source.value !== '$app/paths') return '';
	if (node.type === 'ImportNamespaceSpecifier') return '*';
	if (node.type !== 'ImportSpecifier') return '';
	return node.imported.type === 'Identifier' ? node.imported.name : node.imported.value;
}

/** The variables that get the value or its items. */
function patternOf(
	node: TSESTree.Node,
	parent: TSESTree.Node | AST.SvelteNode
): TSESTree.DestructuringPattern | null {
	if (parent.type === 'VariableDeclarator') return parent.id;
	if (parent.type === 'SvelteEachBlock' && parent.expression === node) return parent.context;
	if (parent.type === 'ForOfStatement') {
		return 'declarations' in parent.left ? parent.left.declarations[0].id : null;
	}
	// `$: links = []`. Something else can change the value of `current = link`.
	const isUnused = /^(?:ExpressionStatement|ArrowFunctionExpression)$/u.test(parent.parent!.type);
	return parent.type === 'AssignmentExpression' && parent.left.type === 'Identifier' && isUnused
		? parent.left
		: null;
}

/** Whether the parent writes to the node. */
function isWritten(node: TSESTree.Node, parent: TSESTree.Node | AST.SvelteNode): boolean {
	if (/^(?:Assignment|ForIn|ForOf)/u.test(parent.type))
		return 'left' in parent && parent.left === node;
	switch (parent.type) {
		case 'UnaryExpression':
			return parent.operator === 'delete';
		case 'Property':
			return parent.parent.type === 'ObjectPattern';
		case 'SvelteDirective':
			return parent.kind === 'Binding';
		default:
			return ['UpdateExpression', 'ArrayPattern', 'RestElement'].includes(parent.type);
	}
}

/** The operands of `a + b + c`. */
function addends(node: TSESTree.Node): TSESTree.Node[] {
	return node.type === 'BinaryExpression' && node.operator === '+'
		? [...addends(node.left), node.right]
		: [node];
}

/**
 * The definitions of a value that a node can see. TypeScript allows a type with the same name. With
 * the TypeScript parser, a name in both `<script module>` and `<script>` is a single variable.
 */
function visibleDefinitions(variable: Variable | null, node: TSESTree.Node): Definition[] {
	// `$href` is the value of the store `href`.
	if (variable === null || variable.name !== (node as TSESTree.Identifier).name) return [];
	const definitions = variable.defs.filter(
		({ type, parent, node: definition }) =>
			type !== 'Type' &&
			![parent, definition].some((it) => it && 'importKind' in it && it.importKind === 'type')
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

// ----------------------------------------------------------------------------
// Rule
// ----------------------------------------------------------------------------

const CALLS = {
	goto: { ignore: 'ignoreGoto', missing: 'gotoWithoutResolve' },
	pushState: { ignore: 'ignorePushState', missing: 'pushStateWithoutResolve' },
	replaceState: { ignore: 'ignoreReplaceState', missing: 'replaceStateWithoutResolve' }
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
					ignoreGoto: { type: 'boolean' },
					ignoreLinks: { type: 'boolean' },
					ignorePushState: { type: 'boolean' },
					ignoreReplaceState: { type: 'boolean' },
					strict: { type: 'boolean' }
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
		conditions: [{ svelteKitVersions: ['1.0.0-next', '1', '2', '3'] }]
	},
	create(context) {
		const options = context.options[0] ?? {};
		const strict: boolean = options.strict ?? false;
		const evaluator = new UrlEvaluator(context);

		function report(
			candidates: Candidate[],
			missing: (typeof CALLS)[keyof typeof CALLS]['missing'] | 'linkWithoutResolve',
			isCertain = true
		) {
			const isLink = missing === 'linkWithoutResolve';
			const problems = candidates.map(({ url }) => problemOf(url, isLink));
			const problem = PROBLEMS.find((it) => problems.includes(it));
			if (!problem || (!strict && (problem === 'unverified' || !isCertain))) return;
			const { loc } = candidates[problems.indexOf(problem)].node;
			const messageId = problem === 'missing' ? missing : problem;
			context.report({ loc, messageId: isCertain ? messageId : 'unverified' });
		}

		function checkLink({ kind, name, startTag }: AST.SvelteElement) {
			if (kind !== 'html' || name.type !== 'SvelteName' || name.name !== 'a') return;
			// Whether the link has `rel="external"`, or null if that is not known.
			const rels = evaluator.evaluateLast(startTag, 'rel').map(({ url }) => hasExternalToken(url));
			const external = unique(rels).length > 1 ? null : rels[0];
			if (external === true) return;
			report(evaluator.evaluateLast(startTag, 'href'), 'linkWithoutResolve', external !== null);
		}

		return {
			Program() {
				const tracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
				const call = { [ReferenceTracker.CALL]: true };
				for (const { node, path } of tracker.iterateEsmReferences({
					'$app/navigation': {
						[ReferenceTracker.ESM]: true,
						goto: call,
						pushState: call,
						replaceState: call
					}
				})) {
					const { ignore, missing } = CALLS[path[path.length - 1] as keyof typeof CALLS];
					const [url] = (node as TSESTree.CallExpression).arguments;
					if (url === undefined || options[ignore]) continue;
					const candidates = evaluator.evaluate(url).map((it) => ({ url: it, node: url }));
					report(candidates, missing);
				}
			},
			...(!options.ignoreLinks && { SvelteElement: checkLink })
		};
	}
});
