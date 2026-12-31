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

/**
 * What an expression can be, as far as the code shows it. A string can contain the marks below.
 * `null` is null or undefined.
 */
type Url = string | null;

/** Text that is not known. */
const UNKNOWN = '\uE000';
/** The result of `resolve()`. Only a query or a hash can follow it. */
const RESOLVED = '\uE001';
/** Another base path or URL from `$app/paths`. Any text can follow it. */
const OPEN = '\uE002';
/** The result of a function that is `resolve()` or `asset()` only in some cases. */
const SOMETIMES_RESOLVED = '\uE003';
/** At the end of a value from one of several items or objects. */
const PICKED = '\uE004';
/** The same if a condition may select the items. */
const SELECTED = '\uE005';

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
	if (url === null) return isLink ? null : 'unverified';
	// Browsers ignore these characters.
	// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
	const text = url.replace(/^[\u0000-\u0020]+|[\t\n\r\ue004\ue005]/gu, '');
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

function hasExternalToken(rel: Url): boolean | null {
	const tokens = (rel ?? '').replace(/[\ue004\ue005]/gu, '').split(/\s+/u);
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
			const followers = isTooMany ? [UNKNOWN] : right.map((url) => url ?? nullish);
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

/** What `&&`, `||` and `??` give. `isTruthy` returns null if that is not known. */
function combine<T>(
	operator: TSESTree.LogicalExpression['operator'],
	left: T[],
	right: T[],
	nullish: T,
	isTruthy: (value: T) => boolean | null
): T[] {
	if (operator === '&&') {
		// The falsy value of an unknown left side is not checked.
		const falsy = left.filter((value) => !isTruthy(value));
		return [
			...falsy.map((value) => (isTruthy(value) === null ? nullish : value)),
			...(left.some((value) => isTruthy(value) !== false) ? right : [])
		];
	}
	const kept = left.filter((value) =>
		operator === '||' ? isTruthy(value) !== false : value !== nullish
	);
	const usesRight = kept.length < left.length || kept.some((value) => isTruthy(value) === null);
	return usesRight ? [...kept, ...right] : kept;
}

/**
 * Where a value comes from: an expression, or the name of an export of `$app/paths` (`*` is all of
 * them, and '' is another value from outside of this code). It is null if the code does not show
 * it, and undefined if there is no value.
 */
type Source = TSESTree.Expression | string | null | undefined;

/**
 * What the sources are for. `urls` and `functions` use only objects that never change. `functions`
 * also has all of the values of a variable that is reassigned.
 */
type Purpose = 'urls' | 'functions' | 'objects';

/** A URL, and what gives it. */
type Candidate = { url: Url; node: TSESTree.Node | AST.SvelteStartTag['attributes'][number] };

type ImportDefinition = Extract<Definition, { type: DefinitionType.ImportBinding }>;

type LiteralObject = TSESTree.ObjectExpression | TSESTree.ArrayExpression;

/** Methods of arrays that only compare or read the items. */
const READING_METHODS = new Set(['includes', 'indexOf', 'lastIndexOf', 'join']);

/** The key for all items of an array. */
const ITEMS = Symbol('items');

/** null is a key that is not known. */
type Key = string | null | typeof ITEMS;

/** Inside these, the code may use only some of the items of a list. */
const GUARD =
	/^(?:(?:Conditional|Logical)Expression|(?:If|Block)Statement|SwitchCase|SvelteIfBlock)$/u;

/** Reads the values of expressions, through constants and objects that the code only reads. */
class UrlEvaluator {
	private readonly context: RuleContext;

	private readonly tsTools: TSTools | null;

	/** The text that null and undefined give in `href="{a}{b}"`. */
	private readonly nullishText: string;

	private readonly urls = new Map<TSESTree.Node, Url[]>();

	/** The definitions that each identifier can refer to. */
	private readonly definitions = new Map<TSESTree.Node, Definition[]>();

	private readonly references = new Map<Definition, Reference[]>();

	private readonly values = {
		urls: new Map(),
		functions: new Map(),
		objects: new Map()
	} satisfies Record<Purpose, Map<TSESTree.Node, Source[]>>;

	private readonly unchanged = new Map<TSESTree.Node, boolean>();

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
				const { argument } = attribute;
				const sources = unique(this.propertiesOf([argument], name, 'urls'));
				const known = sources.filter((source) => source !== undefined);
				// Something unknown may not set it.
				const node = known.some(Boolean) ? attribute : (candidates[0]?.node ?? attribute);
				const values = this.applyType(argument, this.evaluateSources(known), name);
				const own = values.map((url) => ({ url, node }));
				if (known.length === sources.length) candidates = [];
				else if (candidates.length === 0) candidates = [{ url: null, node: attribute }];
				candidates.push(...own);
				const urls = candidates.map(({ url }) => url);
				const marked = this.markPicked(urls, argument, sources.length > 1);
				candidates = candidates.map((candidate, index) => ({ ...candidate, url: marked[index] }));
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

	/** Marks the URLs that the code may not use, as `link.href` in `link.external ? link.href : …`. */
	private markPicked(urls: Url[], node: TSESTree.Node, isPicked: boolean): Url[] {
		const picked = urls.map((url) => (isPicked && url && url !== UNKNOWN ? url + PICKED : url));
		if (!picked.some((url) => url?.includes(PICKED)) || !this.isGuarded(node)) return picked;
		return picked.map((url) =>
			picked.includes(UNKNOWN) ? UNKNOWN : url && url.split(PICKED).join(SELECTED)
		);
	}

	public evaluate(node: TSESTree.Node): Url[] {
		let urls = this.urls.get(node);
		if (urls === undefined) {
			// For a value that depends on itself.
			this.urls.set(node, [UNKNOWN]);
			urls = unique(this.applyType(node, this.evaluateNode(node)));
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
				if (node.value === false) return ['false'];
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
			case 'LogicalExpression':
				return combine(
					node.operator,
					this.evaluate(node.left),
					this.evaluate(node.right),
					null,
					// `false` is also a text here.
					(url) => (url === UNKNOWN ? null : Boolean(url) && url !== 'false')
				);
			case 'CallExpression': {
				const values = this.valuesOf(node.callee, 'functions');
				const functions = values.filter((value) => value !== undefined);
				const marks = functions.flatMap((name) => PATHS_EXPORTS.get(name as string) ?? []);
				if (marks.length === 0) return [UNKNOWN];
				const isOptional =
					node.optional || this.context.sourceCode.getText(node.callee).includes('?.');
				const missing = functions.length < values.length && isOptional ? [null] : [];
				if (marks.length < functions.length) return [SOMETIMES_RESOLVED, ...missing];
				const [path] = node.arguments;
				const paths = path ? this.evaluate(path) : [''];
				// `resolve('/search?q=a') + '&page=2'`
				const urls = paths.map((url) => url && /[#?]/u.test(url));
				return [
					...marks.flatMap((mark) => urls.map((hasQuery) => (hasQuery ? OPEN : mark))),
					...missing
				];
			}
			case 'Identifier':
			case 'MemberExpression': {
				const sources = this.sourcesOf(node, 'urls');
				return this.markPicked(this.evaluateSources(sources), node, sources.length > 1);
			}
			default:
				return [UNKNOWN];
		}
	}

	/** Whether a condition may select the items that a value comes from. */
	private isGuarded(node: TSESTree.Node): boolean {
		let isConditional = false;
		let isInList = false;
		for (let current = node; current.parent; current = current.parent) {
			const parent = current.parent as TSESTree.Node | AST.SvelteNode;
			if (parent.type === 'SvelteEachBlock' || parent.type === 'ForOfStatement') {
				if (isConditional) return true;
				isInList = true;
			}
			// `link.href ?? '#'` uses all items.
			const isFirst =
				parent.type === 'LogicalExpression' && parent.operator !== '&&' && parent.left === current;
			if (!GUARD.test(parent.type) || isFirst) continue;
			// A condition around the whole list does not select items, unless it is in another list.
			if (!isInList) return true;
			isConditional = true;
		}
		return this.isSelection(node);
	}

	/** Whether it is a value like `link.external ? link : null`. */
	private isSelection(node: TSESTree.Node, seen = new Set<Definition>()): boolean {
		let root = this.unwrap(node);
		while (root.type === 'MemberExpression') root = this.unwrap(root.object);
		if (root.type === 'ConditionalExpression' || root.type === 'LogicalExpression') {
			const branches = 'test' in root ? [root.consequent, root.alternate] : [root.left, root.right];
			return branches.some((it) => this.valuesOf(it, 'objects').filter(Boolean).length > 1);
		}
		const definition = root.type === 'Identifier' ? this.definitionsOf(root)[0] : undefined;
		if (!definition || definition.type !== 'Variable' || seen.has(definition)) return false;
		seen.add(definition);
		return definition.node.init !== null && this.isSelection(definition.node.init, seen);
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
				const isRune = /^\$(?:state(?:\.raw)?|derived)$/u.test(
					this.context.sourceCode.getText(node.callee)
				);
				return isRune && node.arguments.length === 1 ? this.unwrap(node.arguments[0]) : node;
			}
			default:
				return node;
		}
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
		const callee = node.init?.type === 'CallExpression' ? node.init.callee : null;
		if (callee?.type === 'Identifier' && callee.name === '$props') return true;
		const isExported =
			parent.parent.type === 'ExportNamedDeclaration' ||
			this.referencesOf(definition).some(
				({ identifier }) => identifier.parent.type === 'ExportSpecifier'
			);
		return isExported && parent.kind !== 'const' && isInModule(name) === false;
	}

	/** All values that an expression can have, through variables and properties. */
	private valuesOf(expression: TSESTree.Node, purpose: Purpose): Source[] {
		const cache = this.values[purpose] as Map<TSESTree.Node, Source[]>;
		let values = cache.get(expression);
		if (values === undefined) {
			// `a = b; b = a` adds nothing.
			cache.set(expression, purpose === 'functions' ? [] : [null]);
			values = unique(this.findValues(this.unwrap(expression), purpose));
			cache.set(expression, values);
		}
		return values;
	}

	private findValues(node: TSESTree.Node, purpose: Purpose): Source[] {
		switch (node.type) {
			case 'ConditionalExpression':
				return [
					...this.valuesOf(node.consequent, purpose),
					...this.valuesOf(node.alternate, purpose)
				];
			case 'LogicalExpression':
				return combine(
					node.operator,
					this.valuesOf(node.left, purpose),
					this.valuesOf(node.right, purpose),
					undefined,
					isTruthySource
				);
			case 'Identifier':
			case 'MemberExpression':
				return this.expand(this.sourcesOf(node, purpose), purpose);
			default:
				return [
					node.type === 'Literal' && node.raw === 'null' ? undefined : (node as TSESTree.Expression)
				];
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
			const isReactive =
				writes.length === 1 &&
				definition.type === 'Variable' &&
				definition.node.init === null &&
				(writes[0].identifier.parent.parent?.parent as AST.SvelteNode | undefined)?.type ===
					'SvelteReactiveStatement';
			if (isReactive) return this.sourcesOfPattern(writes[0].identifier, purpose);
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
				return sources.map((source) => (source === undefined ? parent.right : source));
			}
			case 'RestElement':
				return [null];
			default:
				return [''];
		}
	}

	private keyOf(node: TSESTree.MemberExpression | TSESTree.Property): string | null {
		return getPropertyName(node, node.computed ? getScope(this.context, node) : undefined);
	}

	private propertiesOf(objects: Source[], key: Key, purpose: Purpose): Source[] {
		return this.expand(objects, purpose).flatMap((object): Source[] => {
			if (object === undefined) return key === ITEMS ? [] : [undefined];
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
		let isUnchanged = this.unchanged.get(root);
		if (isUnchanged === undefined) {
			isUnchanged = this.isOnlyRead(root, new Set());
			this.unchanged.set(root, isUnchanged);
		}
		return isUnchanged;
	}

	/** Whether all uses of a value are known to only read it, also after it gets another name. */
	private isOnlyRead(node: TSESTree.Node, seen: Set<Definition>): boolean {
		const parent = node.parent as TSESTree.Node | AST.SvelteNode;
		// `$state(links)`, `links as Link[]` and so on.
		const wrapper = node.parent!;
		if (this.unwrap(wrapper) !== wrapper) return this.isOnlyRead(wrapper, seen);
		if (isWritten(node, parent)) return false;
		if (parent.type === 'CallExpression' && parent.callee === node) {
			const callee = this.unwrap(node);
			return callee.type === 'MemberExpression' && READING_METHODS.has(this.keyOf(callee) ?? '');
		}
		// A text can be used in any way.
		const canBeObject = this.valuesOf(node, 'objects').some(
			(value) => value === null || isLiteralObject(value)
		);
		if (!canBeObject) return true;
		// The variables that get the value or its items. An assignment is `$: links = []`.
		let pattern: TSESTree.Node | null = null;
		if (parent.type === 'VariableDeclarator') pattern = parent.id;
		else if (parent.type === 'SvelteEachBlock' && parent.expression === node)
			pattern = parent.context;
		else if (parent.type === 'AssignmentExpression' && parent.left.type === 'Identifier')
			pattern = parent.left;
		else if (parent.type === 'ForOfStatement' && parent.left.type === 'VariableDeclaration') {
			pattern = parent.left.declarations[0].id;
		}
		if (pattern) {
			return [...iterateIdentifiers(pattern as TSESTree.DestructuringPattern)].every((name) => {
				const definitions = this.definitionsOf(name);
				if (definitions.length !== 1 || this.isProp(definitions[0])) return false;
				if (seen.has(definitions[0])) return true;
				seen.add(definitions[0]);
				return this.referencesOf(definitions[0]).every(
					(reference) =>
						reference.identifier === name ||
						(!reference.isWrite() && this.isOnlyRead(reference.identifier, seen))
				);
			});
		}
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
			case 'ForInStatement':
			case 'IfStatement':
			case 'SvelteEachBlock':
			case 'SvelteIfBlock':
			case 'UnaryExpression':
			case 'TemplateLiteral':
			case 'BinaryExpression':
			case 'ExportSpecifier':
			case 'TSQualifiedName':
			case 'TSTypeQuery':
				return true;
			default:
				return false;
		}
	}

	/** Uses the type for what the code does not show, or if the author wrote the type. */
	private applyType(node: TSESTree.Node, urls: Url[], key: string | null = null): Url[] {
		const tsNode = this.tsTools?.service.esTreeNodeToTSNodeMap.get(node as never);
		if (!this.tsTools || !tsNode) return urls;
		const { service, ts } = this.tsTools;
		const checker = service.program.getTypeChecker();
		const [object, name] =
			node.type === 'MemberExpression' ? [node.object, this.keyOf(node)] : [node, key];
		const objectNode = service.esTreeNodeToTSNodeMap.get(object as never) ?? tsNode;
		const symbol =
			name === null
				? // `{href}` is a property and a variable.
					(checker.getShorthandAssignmentValueSymbol(tsNode.parent) ??
					checker.getSymbolAtLocation(tsNode))
				: checker.getPropertyOfType(
						checker.getNonNullableType(checker.getTypeAtLocation(objectNode)),
						name
					);
		if (key !== null && !symbol) return urls;
		const type =
			key === null ? checker.getTypeAtLocation(tsNode) : checker.getTypeOfSymbol(symbol!);
		const isNullable =
			checker.getNonNullableType(type) !== type ||
			(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0;
		// TypeScript also infers `ResolvedPathname` for `href ?? '/about'`, so the type of a variable or
		// a property must be in its declaration. A constant has a narrower type where it is used.
		const declaration = symbol?.valueDeclaration;
		const isInferred = declaration
			? (ts.isVariableDeclaration(declaration) && !declaration.type) ||
				ts.isPropertyAssignment(declaration) ||
				ts.isShorthandPropertyAssignment(declaration)
			: !/^(?:TSAsExpression|TSTypeAssertion|MemberExpression)$/u.test(node.type) &&
				!('typeArguments' in node && node.typeArguments);
		const isWritten =
			!isInferred && this.isResolvedPathname(declaration ? checker.getTypeOfSymbol(symbol) : type);
		const isResolved = isWritten || this.isResolvedPathname(type);
		return urls.flatMap((url): Url[] => {
			if (url === null) return isNullable ? [null] : [];
			if (url === UNKNOWN && isResolved) return isNullable ? [RESOLVED, null] : [RESOLVED];
			return [isWritten && url && !url.startsWith(OPEN) ? RESOLVED : url];
		});
	}

	/** Whether the type is `ResolvedPathname` from `$app/types`, without null and undefined. */
	private isResolvedPathname(nullable: TS.Type): boolean {
		const { service, ts } = this.tsTools!;
		const checker = service.program.getTypeChecker();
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
			(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Never)) === 0 &&
			checker.isTypeAssignableTo(type, this.resolvedPathname) &&
			checker.isTypeAssignableTo(this.resolvedPathname, type)
		);
	}
}

function itemOf(item: TSESTree.ArrayExpression['elements'][number] | undefined): Source {
	return item?.type === 'SpreadElement' ? null : (item ?? undefined);
}

/** null if it is not known. */
function isTruthySource(source: Source): boolean | null {
	if (source === undefined) return false;
	return isLiteralObject(source) || (typeof source === 'string' && source !== '') || null;
}

function isLiteralObject(value: Source): value is LiteralObject {
	return (
		typeof value === 'object' &&
		(value?.type === 'ObjectExpression' || value?.type === 'ArrayExpression')
	);
}

function isHtmlElement(node: AST.SvelteNode): boolean {
	return node.type === 'SvelteElement' && node.kind === 'html';
}

function pathsExportOf({ parent, node }: ImportDefinition): string {
	if (parent.type !== 'ImportDeclaration' || parent.source.value !== '$app/paths') return '';
	if (node.type === 'ImportNamespaceSpecifier') return '*';
	if (node.type !== 'ImportSpecifier') return '';
	return node.imported.type === 'Identifier' ? node.imported.name : node.imported.value;
}

/** Whether the parent writes to the node. */
function isWritten(node: TSESTree.Node, parent: TSESTree.Node | AST.SvelteNode): boolean {
	switch (parent.type) {
		case 'AssignmentExpression':
		case 'AssignmentPattern':
		case 'ForInStatement':
		case 'ForOfStatement':
			return parent.left === node;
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
			missing: (typeof CALLS)[keyof typeof CALLS] | 'linkWithoutResolve',
			isCertain = true
		) {
			const isLink = missing === 'linkWithoutResolve';
			const problems = candidates.map(({ url }) => problemOf(url, isLink) ?? 'none');
			// If only some of the items need a change, the condition may select the others.
			const selected = problems.filter((_, index) => candidates[index].url?.includes(SELECTED));
			const isMixed = unique(selected.map((it) => /^(?:none|unverified)$/u.test(it))).length > 1;
			const found = problems.map((it, index) =>
				isMixed && candidates[index].url?.includes(SELECTED) ? 'unverified' : it
			);
			const problem = PROBLEMS.find((it) => found.includes(it));
			if (!problem || (!strict && (problem === 'unverified' || !isCertain))) return;
			const known = problem === 'missing' ? missing : problem;
			const { loc } = candidates[found.indexOf(problem)].node;
			context.report({ loc, messageId: isCertain ? known : 'unverified' });
		}

		function checkLink({ kind, name, startTag }: AST.SvelteElement) {
			if (kind !== 'html' || name.type !== 'SvelteName' || name.name !== 'a') return;
			// Whether the link has `rel="external"`, or null if that is not known.
			const rels = unique(
				evaluator.evaluateLast(startTag, 'rel').map(({ url }) => hasExternalToken(url))
			);
			const external = rels.length > 1 ? null : rels[0];
			if (external === true) return;
			report(evaluator.evaluateLast(startTag, 'href'), 'linkWithoutResolve', external !== null);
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
					report(
						evaluator.evaluate(url).map((it) => ({ url: it, node: url })),
						CALLS[name]
					);
				}
			},
			...(!options.ignoreLinks && { SvelteElement: checkLink })
		};
	}
});
