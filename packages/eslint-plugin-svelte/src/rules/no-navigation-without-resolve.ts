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

/** A possible value. A string can contain the marks below, and null is null or undefined. */
type Url = string | number | boolean | null;

/** Text that is not known. */
const UNKNOWN = '\uE000';
/** The same, but it is not empty. A `?` follows if it can have a query or a hash. */
const UNKNOWN_TEXT = '\uE000\uE000';
/** The result of `resolve()`. Only a query or a hash can follow it. */
const RESOLVED = '\uE001';
/** The same, but it is not known if it has a query or a hash. */
const RESOLVED_PATH_OR_QUERY = '\uE006';
/** Another base path or URL from `$app/paths`. Any text can follow it. */
const OPEN = '\uE002';
/** The result of a function that is `resolve()` or `asset()` only in some cases. */
const SOMETIMES_RESOLVED = '\uE003';
/** The falsy value of an unknown left side of `&&`. A link with this value is not checked. */
const FALSY = '\uE004';
/** The same, but it is not null or undefined. */
const FALSY_TEXT = '\uE004\uE004';
/** An array item can be missing, but the type does not show that. Only `??`, `||` and `&&` use this. */
const MISSING = '\uE005';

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

function problemOf(url: Url, isLink: boolean): (typeof PROBLEMS)[number] | null {
	if (url === MISSING) return null;
	if (url === null || url === FALSY || url === FALSY_TEXT) return isLink ? null : 'unverified';
	// Browsers ignore these characters.
	// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
	const text = String(url).replace(/^[\u0000-\u0020]+|[\t\n\r]/gu, '');
	if (/^(?:$|[#?])/u.test(text) || text.startsWith(OPEN)) return null;
	if (text.startsWith(SOMETIMES_RESOLVED)) return 'missing';
	const isPath = text.startsWith(RESOLVED);
	if (isPath || text.startsWith(RESOLVED_PATH_OR_QUERY)) {
		const suffix = text.slice(1);
		if (suffix.trim() === '' || /^[#?]/u.test(suffix)) return null;
		const isWrong = isPath ? !suffix.trim().startsWith(UNKNOWN) : suffix.startsWith('/');
		return isWrong ? 'pathAfterResolve' : 'unverified';
	}
	if (/^(?:[a-z][\d+\-.a-z]*:|[/\\]{2})/iu.test(text)) return isLink ? null : 'unverified';
	return /^[/\\]/u.test(text) ? 'missing' : 'unverified';
}

function hasExternalToken(rel: Url): boolean | null {
	const tokens = String(rel).split(/\s+/u);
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

/** `nullish` is the text that null and undefined give. */
function concat(parts: Url[][], nullish: string): Url[] {
	let texts = [''];
	for (const urls of parts) {
		const values = urls.filter((url) => url !== MISSING);
		const part = values.map((url) => String(url ?? nullish).replace(/\ue004+/u, UNKNOWN));
		const isTooMany = texts.length > 1 && texts.length * part.length > MAX_COMBINATIONS;
		const followers = isTooMany ? [`${UNKNOWN_TEXT}?`] : part;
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
	if (url === null || url === MISSING || url === FALSY) return undefined;
	return url === UNKNOWN ? null : Boolean(url) && url !== FALSY_TEXT;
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
type Source = TSESTree.Expression | TSESTree.RestElement | string | null | undefined;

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
	/^(?:(?:DoWhile|Expression|For|ForIn|If|Switch|While)Statement|SwitchCase|(?:Binary|Unary)Expression|TemplateLiteral|ExportSpecifier|TSQualifiedName|TSTypeQuery|Svelte(?:DebugTag|EachBlock|IfBlock|KeyBlock|MemberExpressionName))$/u;

/** Functions that only read or copy their arguments. */
const READING_FUNCTIONS = /^(?:\$inspect|\$state\.snapshot|JSON\.stringify|console\.[a-z]+)$/u;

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
				const urls = this.applyType(attribute.argument, this.evaluateSources(known), name);
				const isKnown = known.every(Boolean);
				const node = (!isKnown && candidates[0]?.node) || attribute;
				const isOptional = known.length < sources.length;
				// Something unknown may not set it, so the value before it is also an alternative.
				const canBeMissing =
					!isKnown && urls.some((url) => [null, UNKNOWN, MISSING].includes(url as never));
				if (!isOptional && !canBeMissing) candidates = [];
				else if (candidates.length === 0) candidates = [{ url: null, node }];
				const others = isOptional ? [null] : candidates.map(({ url }) => url);
				const all = settle([...others, ...urls]);
				if (!isOptional) candidates = candidates.map((it, index) => ({ ...it, url: all[index] }));
				candidates.push(...urls.map((_, index) => ({ url: all[others.length + index], node })));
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
		return sources.flatMap((source) => {
			if (source === undefined) return [null];
			if (source === 'base' || source === 'assets') return [OPEN];
			return source === null || typeof source === 'string' ? [UNKNOWN] : this.evaluate(source);
		});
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
			case 'ObjectExpression':
			case 'ArrayExpression':
				return [UNKNOWN_TEXT];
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
					if (operator === '&&') return [FALSY, FALSY_TEXT];
					return operator === '||' ? [UNKNOWN_TEXT] : [UNKNOWN_TEXT, FALSY_TEXT];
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
				const isKnown = !paths.some((url) => String(url).includes(UNKNOWN));
				const resolved = hasQuery ? OPEN : isKnown ? RESOLVED : RESOLVED_PATH_OR_QUERY;
				return [...marks.map((mark) => (mark === RESOLVED ? resolved : mark)), ...missing];
			}
			case 'Identifier':
			case 'MemberExpression': {
				const sources = this.sourcesOf(node, 'urls');
				const urls = this.evaluateSources(sources);
				// The branches of `const href = active ? … : …` are checked one by one.
				const { type } = ((sources[0] as TSESTree.Node | null)?.parent ?? node) as TSESTree.Node;
				return /^(?:Assignment|Variable)/u.test(type) && sources.length === 1 ? urls : settle(urls);
			}
			default:
				return [UNKNOWN];
		}
	}

	/** Without the outer TypeScript syntax, `?.` or rune that keeps a value. */
	private unwrap(node: TSESTree.Node): TSESTree.Node {
		if (WRAPPERS.test(node.type)) return (node as TSESTree.ChainExpression).expression;
		if (node.type !== 'CallExpression' || node.arguments.length !== 1) return node;
		const isRune = RUNES.test(this.context.sourceCode.getText(node.callee));
		return isRune ? node.arguments[0] : node;
	}

	private definitionsOf(node: TSESTree.Identifier): Definition[] {
		return this.definitions.get(node) ?? visibleDefinitions(findVariable(this.context, node), node);
	}

	private referencesOf(definition: Definition): Reference[] {
		return this.references.get(definition) ?? [];
	}

	/** Whether other code gives the value: a parameter, `$props()`, or `export let` in the instance. */
	private isProp(definition: Definition): boolean {
		// The items of `{#each}` are also defined as parameters.
		if (definition.type === 'Parameter') {
			return (definition.node as TSESTree.Node | AST.SvelteNode).type !== 'SvelteEachBlock';
		}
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
		const values = unique(this.findValues(expression, purpose));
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
			default: {
				const inner = this.unwrap(node) as TSESTree.Expression;
				return inner === node ? [inner] : this.valuesOf(inner, purpose);
			}
		}
	}

	private expand(sources: Source[], purpose: Purpose): Source[] {
		return sources.flatMap((source) =>
			source && typeof source !== 'string' ? this.valuesOf(source, purpose) : [source]
		);
	}

	/** The expressions that a variable or a property gets its value from, or `...attrs` of a pattern. */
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
			const parent = (definition.name as TSESTree.Node).parent!;
			if (parent.type === 'RestElement') {
				const names = this.referencesOf(definition).map(({ identifier }) => identifier);
				return [purpose === 'urls' && this.areOnlyRead(parent, names) ? parent : null];
			}
			if (this.isProp(definition)) return [''];
			const writes = this.referencesOf(definition).filter((reference) => reference.isWrite());
			// `let href: string; $: href = …`
			const statement = writes[0]?.identifier.parent.parent?.parent as AST.SvelteNode | undefined;
			const { init } = definition.node as TSESTree.VariableDeclarator;
			if (writes.length === 1 && init === null && statement?.type === 'SvelteReactiveStatement') {
				return this.sourcesOfPattern(writes[0].identifier, purpose);
			}
			if (writes.length > 0 && purpose !== 'functions') return [null];
			const names = [definition.name, ...writes.map(({ identifier }) => identifier)];
			return names.flatMap((name) => this.sourcesOfPattern(name, purpose));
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
				const object = parent.type === 'ArrayPattern' ? parent : parent.parent;
				const sources = this.sourcesOfPattern(object, purpose);
				return this.propertiesOf(sources, this.keyInPattern(pattern), purpose);
			}
			case 'AssignmentPattern': {
				return this.sourcesOfPattern(parent, purpose).flatMap((source) => {
					const values = this.expand([source], purpose);
					// An unknown value can also be undefined.
					const isUnknown = values.some((value) => isTruthySource(value) === null);
					if (purpose === 'objects' && isUnknown) values.push(undefined);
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

	/** The property or the index of a part of a pattern. */
	private keyInPattern(part: TSESTree.Node): string | null {
		const pattern = part.parent!;
		if (pattern.type === 'Property') return this.keyOf(pattern);
		return pattern.type === 'ArrayPattern' ? String(pattern.elements.indexOf(part as never)) : null;
	}

	private propertiesOf(objects: Source[], key: Key, purpose: Purpose): Source[] {
		return this.expand(objects, purpose).flatMap((object): Source[] => {
			// `{...false}` sets nothing.
			const isTruthy = isTruthySource(object);
			if (!isTruthy && isTruthy !== null) return key === ITEMS ? [] : [undefined];
			if (object === null) return [null];
			if (object === '*') return [typeof key === 'string' ? key : null];
			if (typeof object === 'object' && object.type === 'RestElement') {
				const { properties = [] } = object.parent as Partial<TSESTree.ObjectPattern>;
				const isTaken = properties.some((it) => it.type === 'Property' && this.keyOf(it) === key);
				return [key !== null && isTaken ? undefined : null];
			}
			if (!isLiteralObject(object)) return [''];
			if (purpose !== 'objects' && !this.isUnchanged(object)) return [null];
			return this.propertiesOfLiteral(object, key, purpose);
		});
	}

	private propertiesOfLiteral(object: LiteralObject, key: Key, purpose: Purpose): Source[] {
		if (object.type === 'ArrayExpression') {
			const items = object.elements.map(itemOf);
			if (key === ITEMS) return items;
			// `links[i]` can be each item.
			if (key === null) return purpose === 'objects' ? [undefined, ...items] : [null];
			// `length` and the methods.
			if (!/^\d+$/u.test(key)) return [''];
			// A spread moves the items after it.
			return [items.slice(0, Number(key)).includes(null) ? null : items[Number(key)]];
		}
		const values = object.properties.map((it) =>
			'value' in it && it.kind === 'init' ? (it.value as TSESTree.Expression) : null
		);
		if (key === null && purpose === 'objects') return [undefined, ...values];
		if (typeof key !== 'string') return [null];
		const names = object.properties.map((it) => (it.type === 'Property' ? this.keyOf(it) : null));
		const index = Math.max(names.lastIndexOf(key), names.lastIndexOf(null));
		if (index === -1) return [undefined];
		return [names[index] === key ? values[index] : null];
	}

	/** Whether the code only reads the object, and everything that contains it. */
	private isUnchanged(object: LiteralObject): boolean {
		let root: TSESTree.Node = object;
		while (['ArrayExpression', 'ObjectExpression', 'Property'].includes(root.parent!.type)) {
			root = root.parent!;
		}
		return this.areOnlyRead(root, [root]);
	}

	/** Whether the code only reads the object, which has these uses. */
	private areOnlyRead(object: TSESTree.Node, uses: TSESTree.Node[]): boolean {
		const isRead = this.unchanged.get(object) ?? uses.every((it) => this.isOnlyRead(it, new Set()));
		this.unchanged.set(object, isRead);
		return isRead;
	}

	/** Whether all uses of a value are known to only read it, also after it gets another name. */
	private isOnlyRead(node: TSESTree.Node, seen: Set<Definition>): boolean {
		const parent = node.parent as TSESTree.Node | AST.SvelteNode;
		// `$state(links)`, `links as Link[]` and so on.
		if (this.unwrap(node.parent!) !== node.parent) return this.isOnlyRead(node.parent!, seen);
		if (isWritten(node, parent)) return false;
		const callee = parent.type === 'CallExpression' ? this.unwrap(parent.callee) : null;
		const isReading =
			callee?.type === 'MemberExpression' && READING_METHODS.has(this.keyOf(callee) ?? '');
		if (callee && (parent as TSESTree.CallExpression).callee === node) {
			// `label()` does not get the object that `label` is from.
			return isReading || callee.type === 'Identifier';
		}
		if (callee && READING_FUNCTIONS.test(this.context.sourceCode.getText(callee))) return true;
		// A text can be used in any way.
		const values = this.valuesOf(node, 'objects');
		if (!values.some((it) => it === null || isLiteralObject(it))) return true;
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
						// `current = link` does not change the object, but Svelte 4 changes the list of `{#each}`.
						(reference.isWrite() &&
							parent.type !== 'SvelteEachBlock' &&
							reference.identifier.parent.type === 'AssignmentExpression') ||
						this.isOnlyRead(reference.identifier, seen)
				);
			});
		}
		if (READERS.test(parent.type)) return true;
		switch (parent.type) {
			case 'Property':
				return parent.key === node || this.isOnlyRead(parent.parent, seen);
			case 'MemberExpression':
				return parent.property === node || this.isOnlyRead(parent, seen);
			case 'ConditionalExpression':
				return parent.test === node || this.isOnlyRead(parent, seen);
			case 'ArrayExpression':
			case 'LogicalExpression':
				return this.isOnlyRead(parent, seen);
			case 'SpreadElement':
				return parent.parent.type !== 'CallExpression' && this.isOnlyRead(parent.parent, seen);
			case 'SvelteMustacheTag':
				return (
					parent.parent.type !== 'SvelteAttribute' ||
					// `title="Tags: {link.tags}"` is always a text.
					parent.parent.value.length > 1 ||
					isTextAttribute(parent.parent)
				);
			case 'SvelteShorthandAttribute':
				return isTextAttribute(parent);
			case 'SvelteDirective':
				return parent.kind === 'Class';
			case 'SvelteSpreadAttribute':
				return isHtmlElement(
					parent.parent.parent,
					/^(?:audio|input|option|select|textarea|video)$/u
				);
			default:
				return false;
		}
	}

	/** Uses the type for what the code does not show, or if the author wrote the type. */
	private applyType(node: TSESTree.Node, urls: Url[], key: string | null = null): Url[] {
		const { checker } = this;
		const tsNode = this.tsNodeOf(node);
		if (!checker || !tsNode) return urls;

		const ownSymbol = this.symbolOf(node, tsNode);
		const symbol = key === null ? ownSymbol : this.propertyOf(tsNode, key);
		if (key !== null && !symbol) return urls;
		const ownType = checker.getTypeAtLocation(tsNode);
		const type = key === null ? ownType : checker.getTypeOfSymbol(symbol!);
		// `{...attrs}` sets nothing if `attrs` is undefined.
		const isNullable = this.isNullable(type) || this.isNullable(ownType);
		// `path` in `path ? resolve(path) : path`
		const { Never } = this.tsTools!.ts.TypeFlags;
		if (isNullable && checker.getNonNullableType(type).flags & Never) return [null];
		// A constant has a narrower type where it is used.
		const isWritten =
			this.hasWrittenType(node, symbol) &&
			this.isResolvedPathname(symbol ? checker.getTypeOfSymbol(symbol) : type);
		const isResolved = isWritten || this.isResolvedPathname(type);
		const falsy = this.falsyOf(type);
		const isUnchecked = this.isUnchecked(node, ownSymbol);
		// Without `strictNullChecks`, types do not show null.
		const isLoose = checker.isTypeAssignableTo(checker.getNullType(), checker.getStringType());
		const isInferred = node.type === 'LogicalExpression' && !isLoose;
		const missing = isNullable ? [null] : isUnchecked || isLoose ? [MISSING] : [];
		return urls.flatMap((url): Url[] => {
			switch (url) {
				case null:
					return isLoose || (isUnchecked && !symbol) ? [null, ...missing] : missing;
				case UNKNOWN:
					// The type does not show if there is a query.
					if (isResolved) return [RESOLVED_PATH_OR_QUERY, ...missing];
					if (isNullable) return [UNKNOWN];
					return [UNKNOWN_TEXT, falsy[0] ?? FALSY_TEXT, ...missing];
				case FALSY:
					return [...falsy, ...missing];
				case FALSY_TEXT:
					// `(count && '?a') as string` can still be 0.
					return isInferred || falsy.length === 0 ? falsy : [FALSY_TEXT];
				default:
					if (!isWritten || !isTruthyUrl(url) || url === RESOLVED) return [url];
					return [String(url).startsWith(OPEN) ? url : RESOLVED_PATH_OR_QUERY];
			}
		});
	}

	/**
	 * Whether the author wrote the type. TypeScript also infers `ResolvedPathname` for
	 * `href ?? '/about'`, so the type of a variable or a property must be in its declaration.
	 */
	private hasWrittenType(node: TSESTree.Node, symbol: TS.Symbol | undefined): boolean {
		const { ts } = this.tsTools!;
		let declaration = symbol?.valueDeclaration;
		// `nav.home` can be a destructured export of another file.
		if (declaration && ts.isBindingElement(declaration) && node.type === 'Identifier') {
			// The items of an array and of a record have no declaration.
			declaration = this.propertyOfPart(node, declaration)?.valueDeclaration;
		}
		if (!declaration) {
			const isAssertion = /^(?:TSAsExpression|TSTypeAssertion|MemberExpression)$/u.test(node.type);
			return isAssertion || Boolean(symbol ?? (node as TSESTree.CallExpression).typeArguments);
		}
		const { type, parent } = declaration as TS.VariableDeclaration;
		const isItem = parent?.parent?.kind === ts.SyntaxKind.ForOfStatement;
		return isItem || Boolean(type) || ts.isParameter(declaration);
	}

	private symbolOf(node: TSESTree.Node, tsNode: TS.Node): TS.Symbol | undefined {
		const name = node.type === 'MemberExpression' ? this.keyOf(node) : null;
		if (name !== null)
			return this.propertyOf(this.tsNodeOf((node as TSESTree.MemberExpression).object)!, name);
		// `{href}` is a property and a variable.
		const variable = this.checker!.getShorthandAssignmentValueSymbol(tsNode.parent);
		return variable ?? this.checker!.getSymbolAtLocation(tsNode);
	}

	private objectTypeOf(node: TS.Node): TS.Type {
		return this.checker!.getNonNullableType(this.checker!.getTypeAtLocation(node));
	}

	private propertyOf(object: TS.Node, name: string): TS.Symbol | undefined {
		return this.checker!.getPropertyOfType(this.objectTypeOf(object), name);
	}

	/** The property that a destructured variable gets its value from. */
	private propertyOfPart(
		node: TSESTree.Identifier,
		{ parent }: TS.BindingElement
	): TS.Symbol | undefined {
		const name = this.definitionsOf(node)[0].name as TSESTree.Node;
		const key = this.keyInPattern(name.parent!.type === 'AssignmentPattern' ? name.parent! : name);
		return key === null ? undefined : this.propertyOf(parent, key);
	}

	/**
	 * Whether it is like `links[0]`, `links[0]?.href` or `first` of `const [first] = links`: the type
	 * does not show that it can be missing.
	 */
	private isUnchecked(node: TSESTree.Node, symbol: TS.Symbol | undefined): boolean {
		if (node.type === 'MemberExpression') {
			if (!symbol) return this.hasIndexType(this.tsNodeOf(node.object)!);
			const isOptional = this.context.sourceCode.getText(node).includes('?.');
			return isOptional && this.evaluate(node.object).includes(MISSING);
		}
		const declaration = symbol?.valueDeclaration;
		if (!declaration || !this.tsTools!.ts.isBindingElement(declaration)) return false;
		if (node.type !== 'Identifier' || declaration.initializer) return false;
		return !this.propertyOfPart(node, declaration) && this.hasIndexType(declaration.parent);
	}

	private hasIndexType(node: TS.Node): boolean {
		const type = this.objectTypeOf(node);
		return Boolean(type.getNumberIndexType() ?? type.getStringIndexType());
	}

	/** The falsy values of a type, without null and undefined. */
	private falsyOf(type: TS.Type): Url[] {
		const names = (type.isUnion() ? type.types : [type]).map((it) => {
			if (!it.isLiteral()) return (it as { intrinsicName?: string }).intrinsicName;
			if (typeof it.value === 'object') return 'bigint';
			return it.value ? undefined : typeof it.value;
		});
		const others = ['number', 'bigint', 'false', 'any', 'unknown', 'error'];
		if (names.some((name) => others.includes(name ?? ''))) return [FALSY_TEXT];
		return names.includes('string') ? [''] : [];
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

function itemOf(item: TSESTree.ArrayExpression['elements'][number]): Source {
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

/** Components, `<slot>` and custom elements can give an object to other code. */
function isHtmlElement(node: AST.SvelteNode, except = /^$/u): boolean {
	if (node.type !== 'SvelteElement' || node.kind !== 'html') return false;
	const isCustom = node.startTag.attributes.some(
		(it) => it.type === 'SvelteAttribute' && it.key.name === 'is'
	);
	return !isCustom && !/-|^slot$/u.test(node.name.name) && !except.test(node.name.name);
}

/** Whether it is an attribute of an HTML element that does not keep the object. */
function isTextAttribute(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): boolean {
	const keepsObject = /^(?:on.*|(?:__)?value|srcobject)$/iu.test(attribute.key.name);
	return !keepsObject && isHtmlElement(attribute.parent.parent);
}

function pathsExportOf({ parent, node }: Definition): string {
	if (parent?.type !== 'ImportDeclaration' || parent.source.value !== '$app/paths') return '';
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
	// `items = []`
	if (parent.type === 'AssignmentPattern') return parent.left;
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
	return (
		(/^(?:Assignment|ForIn|ForOf)/u.test(parent.type) &&
			'left' in parent &&
			parent.left === node) ||
		/^(?:UpdateExpression|ArrayPattern|RestElement)$/u.test(parent.type) ||
		(parent.type === 'UnaryExpression' && parent.operator === 'delete') ||
		(parent.type === 'Property' &&
			parent.parent.type === 'ObjectPattern' &&
			!(parent.computed && parent.key === node)) ||
		(parent.type === 'SvelteDirective' && parent.kind === 'Binding')
	);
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
				const calls = { goto: call, pushState: call, replaceState: call };
				for (const { node, path } of tracker.iterateEsmReferences({
					'$app/navigation': { [ReferenceTracker.ESM]: true, ...calls }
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
