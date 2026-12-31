import type { TSESTree } from '@typescript-eslint/types';
import type { Reference, Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type * as TS from 'typescript';
import {
	ReferenceTracker,
	findVariable as findVariableInScope,
	getInnermostScope,
	getPropertyName,
	getStaticValue
} from '@eslint-community/eslint-utils';
import semver from 'semver';
import { createRule } from '../utils/index.js';
import {
	findVariable as findVariableByPosition,
	getScope,
	isModuleScript,
	iterateIdentifiers
} from '../utils/ast-utils.js';
import {
	getDeclaredSvelteKitVersionRange,
	getInstalledSvelteKitVersion,
	getSvelteContext
} from '../utils/svelte-context.js';
import {
	type TSTools,
	getTypeScriptTools,
	isAnyType,
	isNullType,
	isUndefinedType,
	isUnknownType,
	isVoidType
} from '../utils/ts-utils/index.js';
import type { RuleContext, RuleFixer, SuggestionReportDescriptor } from '../types.js';

// ---------------------------------------------------------------------------
// Abstract URL values
//
// A URL expression is evaluated to a list of alternatives (one per possible
// branch). Each alternative is a sequence of parts, or `null` / `undefined`
// for no URL. Keep those distinct: only `undefined` triggers destructuring defaults.
// ---------------------------------------------------------------------------

type Part =
	/**
	 * A known piece of text. `truthy` is set for a value that is not a string, such as `false`, `0`
	 * or `true`, until it becomes a part of a string.
	 */
	| { readonly type: 'text'; readonly value: string; readonly truthy?: boolean }
	/**
	 * The result of `resolve()` / `asset()`. Only `?…` or `#…` may follow `resolve()`; anything
	 * may follow `asset()`.
	 */
	| {
			readonly type: 'resolved';
			readonly label: string;
			/**
			 * The URL already has a `?` or `#`, so whatever follows is not a path. `'maybe'` means that
			 * the query or the hash was changed.
			 */
			readonly query?: true | 'maybe';
	  }
	/** A value that already starts with the base path and may be extended, e.g. `base` or `page.url`. */
	| { readonly type: 'based'; readonly label: string }
	/**
	 * Marks the start of an absolute URL, such as `new URL('/a', page.url).href`. The parts after it
	 * are the path. `sameOrigin` means that it has the origin of the page, and `browser` that it
	 * comes from `location`, which exists only in the browser.
	 */
	| { readonly type: 'absolute'; readonly sameOrigin?: true; readonly browser?: true }
	/**
	 * Anything else. `string` means it is known not to be nullish, and `origin` that it is the
	 * origin of the page (never empty), or of `location` with `browser`. `falsy` is what remains of
	 * an unknown `x` in `x && y`: `false`, `0`, `''`, `null` or `undefined`.
	 */
	| {
			readonly type: 'unknown';
			readonly string?: true;
			readonly origin?: true;
			readonly browser?: true;
			readonly truncated?: true;
			readonly falsy?: true;
			/** The result of `$props.id()`, which is the same in the whole component. */
			readonly id?: true;
	  };
type Alt = readonly Part[] | null | undefined;
type Value = readonly Alt[];

const UNKNOWN_PART: Part = { type: 'unknown' };
const STRING_PART: Part = { type: 'unknown', string: true };
const UNKNOWN: Value = [[UNKNOWN_PART]];
/** An unknown string (never nullish). */
const UNKNOWN_STRING: Value = [[STRING_PART]];
const BOOLEAN: Value = [
	[{ type: 'text', value: 'true', truthy: true }],
	[{ type: 'text', value: 'false', truthy: false }]
];
/** An analysis limit must not invent a reachable fallback. */
const TRUNCATED: Value = [[{ type: 'unknown', string: true, truncated: true }]];
/** `location` and `location.href`. */
const LOCATION: Value = [[{ type: 'absolute', sameOrigin: true, browser: true }, STRING_PART]];
const LOCATION_ORIGIN: Value = [[{ type: 'unknown', string: true, origin: true, browser: true }]];
const PAGE_ORIGIN: Value = [[{ type: 'unknown', string: true, origin: true }]];
const RESOLVED: Value = [[{ type: 'resolved', label: 'resolve()' }]];

function resolved(label: string): Value {
	return [[{ type: 'resolved', label }]];
}

function based(label: string): Value {
	return [[{ type: 'based', label }]];
}

/** The number of combinations of the values in a string concatenation. */
const MAX_COMBINATIONS = 64;
/** The number of values, items or candidates of an expression, such as the links of a long list. */
const MAX_SOURCES = 1000;
/** The number of steps to evaluate one URL, to stop on code that is too complex. */
const MAX_COMPUTATIONS = 5000;
const OUT_OF_BUDGET = new Error('out of budget');
const MAX_DEPTH = 64;

function text(value: string): Value {
	return [normalize([{ type: 'text', value }])];
}

/** A value that is known when the rule runs. */
function known(value: unknown): Value {
	if (typeof value === 'string') return text(value);
	if (value === null || value === undefined) return [value];
	return ['number', 'boolean', 'bigint'].includes(typeof value)
		? [[{ type: 'text', value: String(value), truthy: Boolean(value) }]]
		: UNKNOWN;
}

function normalize(parts: readonly Part[]): Part[] {
	const result: Part[] = [];
	for (const part of parts) {
		const last = result[result.length - 1];
		if (part.type === 'text') {
			if (part.value === '') continue;
			if (last?.type === 'text') {
				result[result.length - 1] = { type: 'text', value: last.value + part.value };
				continue;
			}
			// `page.url.origin + '/docs'` is a URL of this origin. Other text may change the host.
			if (result.length === 1 && isOrigin(result) && /^[/\\]/u.test(part.value)) {
				const { browser } = last as Extract<Part, { type: 'unknown' }>;
				result[0] = { type: 'absolute', sameOrigin: true, ...(browser && { browser }) };
			}
		} else if (part.type === 'absolute') {
			if (result.length > 0) continue;
		} else if (part.type === 'unknown' && last?.type === 'unknown') {
			// It is not exactly the origin or the ID any more.
			if (last.origin || last.id) result[result.length - 1] = STRING_PART;
			continue;
		}
		result.push(part);
	}
	return result;
}

const altKeys = new WeakMap<readonly Part[], string>();

/** The same text for the same alternative. */
function keyOf(alt: Alt): string {
	if (alt == null) return String(alt);
	let key = altKeys.get(alt);
	if (key === undefined) altKeys.set(alt, (key = JSON.stringify(alt)));
	return key;
}

function union(...values: Value[]): Value {
	const result: Alt[] = [];
	const seen = new Set<string>();
	for (const value of values) {
		for (const alt of value) {
			const key = keyOf(alt);
			if (seen.has(key)) continue;
			if (result.length >= MAX_SOURCES) return [...result, ...TRUNCATED];
			seen.add(key);
			result.push(alt);
		}
	}
	return result;
}

/** The part when the value becomes a part of a string. */
function asString(part: Part): Part {
	if (part.type === 'text') return { type: 'text', value: part.value };
	return part.type === 'unknown' && part.falsy ? UNKNOWN_PART : part;
}

function concat(values: Value[]): Value {
	let result: Part[][] = [[]];
	for (const value of values) {
		const next: Part[][] = [];
		// In a string concatenation, a nullish value becomes `"null"` / `"undefined"`.
		// It is kept as unknown: `let q; if (a) q = '?a';` is rarely read before it has a value.
		const right = value.map((alt) => (alt ?? [UNKNOWN_PART]).map(asString));
		if (result.length > 1 && right.length > 1 && result.length * right.length > MAX_COMBINATIONS) {
			// Too many combinations: keep the heads, which decide the classification.
			for (const left of result) next.push(normalize([...left, UNKNOWN_PART]));
		} else {
			for (const left of result) {
				for (const r of right) next.push(normalize([...left, ...r]));
			}
		}
		result = union(next) as Part[][];
	}
	// `${page.url.origin}` is still exactly the origin.
	const operands = values.filter((value) => value.length !== 1 || value[0]?.length !== 0);
	if (operands.length === 1 && operands[0].every((alt) => alt != null && isOrigin(alt))) {
		return operands[0];
	}
	// The result of a concatenation is always a string.
	return union(
		result.map((alt) => (alt.length === 1 && alt[0].type === 'unknown' ? [STRING_PART] : alt))
	);
}

/** Whether the value is a string, not a number or an unknown value. */
function isStringAlt(alt: Alt): boolean {
	return (
		alt != null &&
		(alt.length !== 1 ||
			(alt[0].type === 'text'
				? alt[0].truthy === undefined
				: alt[0].type !== 'unknown' || alt[0].string === true))
	);
}

/** `left + right`: a sum, unless one of them is a string. */
function add(left: Value, right: Value): Value {
	if (left.every(isStringAlt) || right.every(isStringAlt)) return concat([left, right]);
	if (left.length * right.length > MAX_COMBINATIONS) return UNKNOWN;
	return union(
		...left.flatMap((a) =>
			right.map((b) => {
				if (isStringAlt(a) || isStringAlt(b)) return concat([[a], [b]]);
				const [x, y] = [textOf(a), textOf(b)];
				const isNumeric = ![x, y].some((value) => [null, 'true', 'false'].includes(value));
				return isNumeric ? known(Number(x) + Number(y)) : UNKNOWN;
			})
		)
	);
}

/** The parts without the mark of an absolute URL. */
function pathOf(alt: readonly Part[]): readonly Part[] {
	return alt[0]?.type === 'absolute' ? alt.slice(1) : alt;
}

/** Exactly the origin of the page. */
function isOrigin(alt: readonly Part[]): boolean {
	return alt.length === 1 && alt[0].type === 'unknown' && alt[0].origin === true;
}

/** Forget the literal values learned from types. */
function untrustLiterals(value: Value): Value {
	return union(
		value.map((alt) =>
			alt?.length === 1 && alt[0].type === 'text' && alt[0].truthy === undefined
				? [STRING_PART]
				: alt
		)
	);
}

/** Whether the value may be `null` / `undefined`. */
function mayBeNullish(value: Value): boolean {
	return value.some(
		(alt) => alt == null || (alt.length === 1 && alt[0].type === 'unknown' && !alt[0].string)
	);
}

/** `base` / `assets` alone: empty only when the app has no base path. */
function isBasePathOnly(alt: Alt): boolean {
	return (
		alt != null &&
		alt.length === 1 &&
		alt[0].type === 'based' &&
		(alt[0].label === 'base' || alt[0].label === 'assets')
	);
}

/**
 * The values used only when `base` / `assets` is empty: there is no base path, so a root-relative
 * path already includes it.
 */
function whenBaseIsEmpty(value: Value): Value {
	return value.map((alt) => {
		const [first] = alt ? pathOf(alt) : [];
		return alt != null && first?.type === 'text' && /^\/(?![/\\])/u.test(first.value)
			? [{ type: 'based', label: 'base' }, ...pathOf(alt)]
			: alt;
	});
}

/** `false`, `0` or `0n` (the string `'0'` is truthy). */
function isFalsyLiteral(alt: Alt): boolean {
	return alt?.length === 1 && alt[0].type === 'text' && alt[0].truthy === false;
}

/** The values that are left when the value is falsy, e.g. for `x && y`. */
function falsyOf(value: Value): Value {
	return union(
		value.flatMap((alt): Value => {
			if (alt == null || alt.length === 0 || isFalsyLiteral(alt)) return [alt];
			if (!mayBeFalsy([alt])) return [];
			const [part] = alt;
			// `base` is an empty string, and so is an unknown string.
			const isString = part.type !== 'unknown' || part.string;
			return isString ? text('') : [[{ type: 'unknown', falsy: true }]];
		})
	);
}

/** The values that are left when the value is truthy, e.g. for `x || y`. */
function truthyOf(value: Value): Value {
	return value.filter(
		(alt) =>
			alt != null &&
			alt.length > 0 &&
			!isFalsyLiteral(alt) &&
			!(alt.length === 1 && alt[0].type === 'unknown' && alt[0].falsy)
	);
}

/** Whether the value may be falsy. */
function mayBeFalsy(value: Value): boolean {
	return value.some(
		(alt) =>
			alt == null ||
			isFalsyLiteral(alt) ||
			alt.every(
				(part) =>
					(part.type === 'unknown' && !part.origin && !part.truncated && !part.id) ||
					(part.type === 'based' && (part.label === 'base' || part.label === 'assets'))
			)
	);
}

function withoutNullish(value: Value): Value {
	return value.filter((alt) => alt != null);
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

type Finding =
	| { readonly kind: 'ok' }
	/** Nothing is known about the URL. */
	| { readonly kind: 'unknown' }
	/** `resolve()` followed by an unknown value. */
	| { readonly kind: 'unknownSuffix'; readonly name: string }
	| { readonly kind: 'external'; readonly value: string }
	| { readonly kind: 'rootRelative'; readonly value: string; readonly complete: boolean }
	| { readonly kind: 'pathRelative'; readonly value: string }
	| {
			readonly kind: 'prefix';
			/** `resolve()`, `base`, ... */
			readonly name: string;
			readonly relativeInSsr: boolean;
			readonly value: string;
			/**
			 * What comes before the anchor (`resolve()`, `base`, `page.url`...). `origin` is the
			 * origin of the page: absolute, but never empty.
			 */
			readonly head: 'text' | 'external' | 'origin' | 'unknown';
	  }
	| { readonly kind: 'appended'; readonly value: string; readonly name: string };

const OK: Finding = { kind: 'ok' };
const SCHEME = /^[a-z][\d+\-.a-z]*:/iu;
const SCHEME_PREFIX = /^[a-z][\d+\-.a-z]*$/iu;
const PROTOCOL_RELATIVE = /^[/\\]{2}/u;
// Browsers ignore leading C0 control characters and spaces in URLs.
// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
const LEADING_IGNORED = /^[\u0000-\u0020]+/u;
// eslint-disable-next-line no-control-regex -- U+0000 to U+0020 is intended
const TRAILING_IGNORED = /[\u0000-\u0020]+$/u;

function isExternalText(value: string): boolean {
	return SCHEME.test(value) || PROTOCOL_RELATIVE.test(value);
}

function render(parts: readonly Part[]): string {
	return parts
		.map((part) =>
			part.type === 'text'
				? part.value
				: part.type === 'resolved'
					? part.label.replace('()', '(…)')
					: part.type === 'based'
						? `{${part.label}}`
						: part.type === 'absolute'
							? ''
							: '…'
		)
		.join('');
}

/** Shorten a value for a message. */
function shorten(value: string): string {
	return value.length > 60 ? `${value.slice(0, 59)}…` : value;
}

function classify(alt: Alt): Finding {
	// `show && resolve('/a')`: a falsy value alone is not a URL in the code.
	if (alt == null || (isFalsyLiteral(alt) && textOf(alt) !== 'NaN')) return OK;
	if (alt.length === 1 && alt[0].type === 'unknown' && alt[0].falsy) return OK;
	// Browsers remove tabs and newlines anywhere, and spaces at the end.
	const url = pathOf(alt);
	const parts = url
		.map((part, index) =>
			part.type === 'text'
				? {
						type: 'text' as const,
						value:
							index === url.length - 1
								? part.value.replace(/[\t\n\r]/gu, '').replace(TRAILING_IGNORED, '')
								: part.value.replace(/[\t\n\r]/gu, '')
					}
				: part
		)
		.filter((part) => part.type !== 'text' || part.value !== '');
	while (parts.length > 0 && parts[0].type === 'text') {
		const value = parts[0].value.replace(LEADING_IGNORED, '');
		if (value !== '') {
			parts[0] = { type: 'text', value };
			break;
		}
		parts.shift();
	}
	// `''`: the current page.
	if (parts.length === 0) return OK;

	const value = render(parts);
	const anchorIndex = parts.findIndex((part) => part.type === 'resolved' || part.type === 'based');
	const anchor = parts[anchorIndex] as Extract<Part, { type: 'resolved' | 'based' }> | undefined;
	// `?next={resolve('/x')}`: an anchor inside the query or the hash does not decide the path.
	const insideQueryOrHash = parts
		.slice(0, Math.max(anchorIndex, 0))
		.some((part) => part.type === 'text' && /[#?]/u.test(part.value));
	if (anchor && anchorIndex > 0 && !insideQueryOrHash) {
		const head = parts[0];
		return {
			kind: 'prefix',
			value,
			name: anchor.label,
			// `page.url` is always absolute. `resolve()`, `asset()`, `base` and `assets` can be
			// relative during server rendering.
			relativeInSsr:
				anchor.type === 'resolved' || anchor.label === 'base' || anchor.label === 'assets',
			head:
				head.type === 'text'
					? isExternalText(head.value)
						? 'external'
						: 'text'
					: // `location` does not exist during server rendering, so nothing can break there.
						head.type === 'unknown' && head.origin && !head.browser
						? 'origin'
						: 'unknown'
		};
	}
	if (anchor && anchorIndex === 0) {
		if (anchor.type === 'based') {
			// `{base}{resolve('/x')}`: the base path is added twice.
			for (const part of parts.slice(1)) {
				if (part.type === 'text' && /[#?]/u.test(part.value)) break;
				if (part.type === 'resolved') {
					return { kind: 'prefix', value, name: part.label, relativeInSsr: false, head: 'text' };
				}
			}
			return OK;
		}
		const next = parts[1];
		if (next === undefined) return OK;
		// `asset()` only adds a prefix: there is no route check to bypass.
		if (anchor.label === 'asset()' || anchor.query === true) return OK;
		if (next.type === 'text') {
			if (/^[#?]/u.test(next.value)) return OK;
			return anchor.query === 'maybe'
				? { kind: 'unknownSuffix', name: anchor.label }
				: { kind: 'appended', value, name: anchor.label };
		}
		if (next.type === 'unknown') return { kind: 'unknownSuffix', name: anchor.label };
		return { kind: 'appended', value, name: anchor.label };
	}

	const head = parts[0];
	if (head.type !== 'text') return { kind: 'unknown' };
	const complete = parts.length === 1;
	if (/^[#?]/u.test(head.value)) return OK;
	if (isExternalText(head.value)) return { kind: 'external', value };
	if (/^[/\\]/u.test(head.value)) return { kind: 'rootRelative', value, complete };
	// `'http' + rest` may still become an absolute URL.
	if (!complete && SCHEME_PREFIX.test(head.value)) return { kind: 'unknown' };
	return { kind: 'pathRelative', value };
}

// ---------------------------------------------------------------------------
// URL objects
// ---------------------------------------------------------------------------

/** The labels of `based` values that are absolute URLs, not pathnames. */
const ABSOLUTE_LABELS = new Set(['page.url', 'page.url.href', 'URL']);

function hasQuery(parts: readonly Part[]): boolean {
	return parts.some((part) => part.type === 'text' && /[#?]/u.test(part.value));
}

/** The text if every part is known, or null. */
function textOf(alt: Alt): string | null {
	if (alt == null || !alt.every((part) => part.type === 'text')) return null;
	return alt.map((part) => part.value).join('');
}

function parseHttpUrl(value: string | null): URL | null {
	if (value === null || !URL.canParse(value)) return null;
	const url = new URL(value);
	return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
}

/** Whether the value is already an absolute URL: `https://…`, `page.url` or `new URL(...).href`. */
function isAbsolute(alt: readonly Part[]): boolean {
	const [first] = alt;
	return (
		first?.type === 'absolute' ||
		(first?.type === 'based' && ABSOLUTE_LABELS.has(first.label)) ||
		classify(alt).kind === 'external'
	);
}

/** Mark the value as an absolute URL, unless its text says so. */
function absolute(alt: Alt, sameOrigin = false): Alt {
	if (alt == null) return [{ type: 'absolute' }, UNKNOWN_PART];
	if (isAbsolute(alt)) return alt;
	return normalize([sameOrigin ? { type: 'absolute', sameOrigin } : { type: 'absolute' }, ...alt]);
}

/** Whether the value has the origin of the page. Text added to the origin may change the host. */
function isSameOrigin(alt: Alt): boolean {
	const first = alt?.[0];
	return (
		first?.type === 'based' ||
		(first?.type === 'absolute' && first.sameOrigin === true) ||
		(alt != null && isOrigin(alt))
	);
}

/** The URL without its query and hash. */
function withoutQuery(alt: readonly Part[]): readonly Part[] {
	const result: Part[] = [];
	for (const part of alt) {
		if (part.type === 'text' && /[#?]/u.test(part.value)) {
			result.push({ type: 'text', value: part.value.split(/[#?]/u)[0] });
			break;
		}
		if (part.type === 'resolved' && part.query) {
			result.push({ type: 'resolved', label: part.label });
			break;
		}
		result.push(part);
	}
	return normalize(result);
}

/** The URL after its query or hash is changed, e.g. by `url.searchParams.set(...)`. */
function withChangedQuery(alt: Alt): Alt {
	return (
		alt &&
		withoutQuery(alt).map((part) =>
			part.type === 'resolved' ? { type: 'resolved', label: part.label, query: 'maybe' } : part
		)
	);
}

/**
 * `new URL(input, base)`.
 * @param sameOrigin Whether every possible base has the origin of the page.
 */
function joinUrl(input: Alt, base: Alt, sameOrigin: boolean): Alt {
	if (input != null && isAbsolute(input)) return input;
	const unknown = absolute([UNKNOWN_PART], sameOrigin);
	if (input == null || base == null) return unknown;
	const { kind } = classify(input);
	const path = textOf(input);
	if (!sameOrigin) {
		// A base that is written out, such as `https://svelte.dev`.
		const start = base[0]?.type === 'text' ? base[0].value : '';
		const known = textOf(base);
		const origin = parseHttpUrl(
			known ?? /^https?:\/\/[^#/?\\]+(?=[#/?])/iu.exec(start)?.[0] ?? null
		);
		if (origin === null) return unknown;
		if (path !== null && known !== null) {
			return URL.canParse(path, known) ? text(new URL(path, known).href)[0] : unknown;
		}
		if (kind === 'rootRelative') return normalize([...text(origin.origin)[0]!, ...input]);
		return path === null ? unknown : normalize([...text(`${origin.origin}/`)[0]!, UNKNOWN_PART]);
	}
	// The path of the origin is `/`.
	const target = isOrigin(base) ? text('/')[0]! : base;
	const [first] = base;
	const start = input[0];
	if (start === undefined || (start.type === 'text' && /^[#?]/u.test(start.value))) {
		// `''` and `#a` keep the path and the query of the base, and `?a` keeps the path.
		const keepsQuery = start === undefined || start.value.startsWith('#');
		return absolute(normalize([...(keepsQuery ? target : withoutQuery(target)), ...input]), true);
	}
	if (first.type === 'based' || kind === 'rootRelative') return absolute(input, true);
	// `resolve()` may be relative during server rendering, where `location` does not exist.
	const isBrowser = (first.type === 'absolute' || first.type === 'unknown') && first.browser;
	if (isBrowser && start.type === 'resolved') return absolute(input, true);
	const basePath = textOf(pathOf(target));
	if (path === null || !basePath?.startsWith('/')) return unknown;
	const { pathname, search, hash } = new URL(path, new URL(basePath, 'http://localhost'));
	return absolute(text(pathname + search + hash)[0], true);
}

/** The `page.url` object. */
function isPageUrlValue(alt: Alt): boolean {
	return alt?.length === 1 && alt[0].type === 'based' && alt[0].label === 'page.url';
}

/** The value of a property of a URL object, or null if it is not known. */
function urlProperty(url: Value, key: string, changedQuery = false): Value | null {
	switch (key) {
		case 'href':
			return union(
				url.map((alt) => (isPageUrlValue(alt) ? [{ type: 'based', label: 'page.url.href' }] : alt))
			);
		case 'pathname':
			return union(url.map(pathnameOf));
		case 'origin':
			return union(
				url.flatMap((alt) => {
					const first = alt?.[0];
					if (first?.type === 'absolute' && first.browser) return LOCATION_ORIGIN;
					if (isSameOrigin(alt)) return PAGE_ORIGIN;
					const known = parseHttpUrl(textOf(alt));
					return known ? text(known.origin) : UNKNOWN_STRING;
				})
			);
		case 'search':
		case 'hash':
			return union(
				...url.map((alt) => {
					const path = changedQuery || alt == null ? null : textOf(pathOf(alt));
					if (path !== null && URL.canParse(path, 'http://localhost')) {
						return text(new URL(path, 'http://localhost')[key]);
					}
					// Empty or starting with `?` / `#`.
					const start: Part = { type: 'text', value: key === 'search' ? '?' : '#' };
					return union(text(''), [[start, STRING_PART]]);
				})
			);
		default:
			return null;
	}
}

function pathnameOf(alt: Alt): Alt {
	const known = parseHttpUrl(textOf(alt));
	if (known) return text(known.pathname)[0];
	if (alt == null || classify(alt).kind === 'external') return [STRING_PART];
	const path = withoutQuery(pathOf(alt)).map((part) =>
		part.type === 'based' && ABSOLUTE_LABELS.has(part.label)
			? ({ type: 'based', label: 'page.url.pathname' } as const)
			: part
	);
	// The pathname of a relative URL depends on the base.
	const [first] = path;
	return first === undefined || (first.type === 'text' && !first.value.startsWith('/'))
		? [STRING_PART]
		: path;
}

// ---------------------------------------------------------------------------
// Evaluator
// ---------------------------------------------------------------------------

/** `imported` is `'*'` for a namespace import and `'default'` for a default import. */
type ImportInfo = { source: string; imported: string };

type SourceRef =
	/** `defined` means that a destructuring default replaces `undefined`. */
	| {
			readonly type: 'node';
			readonly node: TSESTree.Expression;
			readonly defined?: true;
			/** The query or the hash of the URL object is changed. */
			readonly changedQuery?: true;
	  }
	/** A value that is already known, such as `href` of `page.url`. */
	| { readonly type: 'value'; readonly value: Value }
	/** `resolve`, `asset` or `resolveRoute` from `$app/paths`. */
	| { readonly type: 'paths'; readonly name: string }
	| { readonly type: 'absent' }
	/** `external` means that it comes from outside, so it is no object that is written in the code. */
	| { readonly type: 'unknown'; readonly external?: true };

const UNKNOWN_SOURCE: SourceRef = { type: 'unknown' };
const EXTERNAL_SOURCE: SourceRef = { type: 'unknown', external: true };
const ABSENT_SOURCE: SourceRef = { type: 'absent' };

const COMPARISONS = new Set(['==', '!=', '===', '!==', '<', '<=', '>', '>=', 'in', 'instanceof']);

const PATHS_FUNCTIONS = ['resolve', 'asset', 'resolveRoute'];

/** What the namespace of `$app/paths` has for `name`. */
function pathsSource(name: string): SourceRef {
	if (name === 'base' || name === 'assets') return { type: 'value', value: based(name) };
	return PATHS_FUNCTIONS.includes(name) ? { type: 'paths', name } : UNKNOWN_SOURCE;
}

/**
 * The items of an array. The position is certain for the first `exact` items. `complete` means that
 * there are no other items, and that every position is certain.
 */
type ItemList = {
	readonly items: readonly SourceRef[];
	readonly exact: number;
	readonly complete: boolean;
};

function exactList(items: readonly SourceRef[]): ItemList {
	return { items, exact: items.length, complete: true };
}

/** Some of the items, in any order. */
function looseList(items: readonly SourceRef[]): ItemList {
	return { items, exact: 0, complete: false };
}

/** `[...a, ...b]` */
function joinLists(lists: readonly ItemList[]): ItemList {
	const items: SourceRef[] = [];
	let exact = 0;
	let complete = true;
	for (const list of lists) {
		if (complete) exact += list.exact;
		complete &&= list.complete;
		for (const item of list.items) {
			if (items.length >= MAX_SOURCES) {
				items.push(UNKNOWN_SOURCE);
				return { items, exact: Math.min(exact, MAX_SOURCES), complete: false };
			}
			items.push(item);
		}
	}
	return { items, exact, complete };
}

/** `list[index]` or `list.at(index)`. `null` is an index that is not known. */
function itemsAt(list: ItemList, index: number | null): readonly SourceRef[] {
	const { items, exact, complete } = list;
	const at = index !== null && index < 0 && complete ? items.length + index : index;
	if (at !== null && at >= 0 && at < exact) return [items[at]];
	if (at !== null && complete) return [ABSENT_SOURCE];
	return [...(at !== null && at >= 0 ? items.slice(exact) : items), ABSENT_SOURCE];
}

/** The properties of an object. */
type Entries = {
	/** The last value for each name. It includes an absent source if the name may be missing. */
	readonly known: Map<string, SourceRef[]>;
	/** The values whose name is not known, or that may be overwritten. */
	others: SourceRef[];
	/** What any other name gives, if there is a spread or a name that is not known. */
	rest: SourceRef | null;
	/** Whether the object contains itself, as in `x = { ...x, a: 1 }`. Its own names are not new. */
	partial: boolean;
};

const UNKNOWN_ENTRIES: Entries = {
	known: new Map(),
	others: [],
	rest: UNKNOWN_SOURCE,
	partial: false
};
const PARTIAL_ENTRIES: Entries = { known: new Map(), others: [], rest: null, partial: true };

/** Add properties whose names are not known: they may overwrite anything before. */
function addUnknown(entries: Entries, sources: SourceRef[], rest: SourceRef): void {
	entries.others = uniqueSources([
		...entries.others,
		...[...entries.known.values()].flat(),
		...sources
	]);
	entries.known.clear();
	if (entries.rest === null || !isExternal(rest)) entries.rest = rest;
}

/** Methods of an array that return an array with the same items. */
const SAME_ITEMS_METHODS = new Set(['filter', 'slice', 'toSorted', 'toReversed', 'values']);

/** Methods of an array that return one of the items. */
const ITEM_METHODS = new Set(['at', 'find', 'findLast']);

/** Methods of an array that only give the items to a callback. */
const CALLBACK_METHODS = new Set([
	'every',
	'filter',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flatMap',
	'forEach',
	'map',
	'some'
]);

const PATTERN_PARENTS = new Set([
	'Property',
	'ObjectPattern',
	'ArrayPattern',
	'AssignmentPattern',
	'RestElement'
]);

/**
 * The definitions of a value. `type Foo = ...` and `import type { Foo }` can share the name of a
 * constant or an import.
 */
function valueDefsOf(variable: Variable): Variable['defs'] {
	return variable.defs.filter(
		(def) =>
			def.type !== 'Type' &&
			!(
				def.type === 'ImportBinding' &&
				((def.parent.type === 'ImportDeclaration' && def.parent.importKind === 'type') ||
					(def.node.type === 'ImportSpecifier' && def.node.importKind === 'type'))
			)
	);
}

/** `$: href = ...` without a declaration of `href`. */
function isReactiveDeclaration(def: Variable['defs'][number]): boolean {
	return (def.type as string) === 'ComputedVariable';
}

function getImportInfo(target: Variable | Variable['defs'][number]): ImportInfo | null {
	const def = 'defs' in target ? valueDefsOf(target)[0] : target;
	// `import x = require('...')` / `import x = NS.y` is also an `ImportBinding`.
	if (def?.type !== 'ImportBinding' || def.parent?.type !== 'ImportDeclaration') return null;
	const declaration = def.parent;
	const node = def.node as TSESTree.ImportClause;
	const source = declaration.source.value;
	if (node.type === 'ImportNamespaceSpecifier') return { source, imported: '*' };
	if (node.type === 'ImportDefaultSpecifier') return { source, imported: 'default' };
	return {
		source,
		imported: node.imported.type === 'Identifier' ? node.imported.name : String(node.imported.value)
	};
}

/** The whole pattern that declares or assigns `name`, e.g. `{ a: [name] }`. */
function patternOf(name: TSESTree.Identifier): TSESTree.Node {
	let pattern: TSESTree.Node = name;
	while (pattern.parent && PATTERN_PARENTS.has(pattern.parent.type)) pattern = pattern.parent;
	return pattern;
}

function containsNode(pattern: TSESTree.Node, target: TSESTree.Node): boolean {
	return pattern.range[0] <= target.range[0] && target.range[1] <= pattern.range[1];
}

/** The innermost scope that contains `node`. */
function scopeOf(context: RuleContext, node: TSESTree.Node) {
	return getInnermostScope(getScope(context, node), node);
}

const referencedVariables = new WeakMap<object, Map<unknown, Variable | null>>();

/**
 * The variable that the scope analysis resolved `node` to. The position is not enough: in
 * `{#each [url] as url}`, the first `url` is not the item.
 */
function findVariable(context: RuleContext, node: TSESTree.Identifier): Variable | null {
	const { scopeManager } = context.sourceCode;
	let variables = referencedVariables.get(scopeManager);
	if (!variables) {
		variables = new Map();
		for (const scope of scopeManager.scopes) {
			for (const reference of scope.references) {
				variables.set(reference.identifier, reference.resolved);
			}
		}
		referencedVariables.set(scopeManager, variables);
	}
	const variable = variables.get(node);
	// `$store` may not be resolved.
	const found =
		variable === undefined || (variable === null && node.name.startsWith('$'))
			? findVariableByPosition(context, node)
			: variable;
	return found && visibleVariable(found, node);
}

function selectScript(variable: Variable, isModule: boolean): Variable {
	return Object.create(variable, {
		defs: { value: variable.defs.filter((def) => isInScript(def.name, true) === isModule) },
		references: {
			value: variable.references.filter(
				({ identifier }) => isInScript(identifier, true) === isModule
			)
		}
	}) as Variable;
}

const splitVariables = new WeakMap<Variable, { module: Variable; instance: Variable }>();

/**
 * With the TypeScript parser, a name declared in both `<script module>` and the instance script is a
 * single variable. This gives the one that `node` sees: only the module script sees its own.
 */
function visibleVariable(variable: Variable, node: TSESTree.Node): Variable {
	const defs = valueDefsOf(variable);
	if (defs.length < 2) return variable;
	let split = splitVariables.get(variable);
	if (!split) {
		const inModule = defs.filter((def) => isInScript(def.name, true));
		if (inModule.length === 0 || inModule.length === defs.length) return variable;
		split = { module: selectScript(variable, true), instance: selectScript(variable, false) };
		splitVariables.set(variable, split);
	}
	return isInScript(node, true) ? split.module : split.instance;
}

/**
 * The references to the variable. For `$: x = ...` without a declaration of `x`, the parser does
 * not add the assignment itself to `variable.references`.
 */
function referencesOf(context: RuleContext, variable: Variable): Reference[] {
	if (!valueDefsOf(variable).some(isReactiveDeclaration)) return variable.references;
	return context.sourceCode.scopeManager.scopes.flatMap((scope) =>
		scope.references.filter((reference) => reference.resolved === variable)
	);
}

/**
 * Whether svelte-eslint-parser added the reference to an exported variable, because it may be a
 * prop. It is not a use in the code.
 */
function isExportReference(reference: Reference): boolean {
	return (reference as Reference & { sveltePropReference?: true }).sveltePropReference === true;
}

/**
 * Whether `node` is in `<script module>`, or in the instance script. It is in neither of them in the
 * template and in a JS/TS module.
 */
function isInScript(node: TSESTree.Node, isModule: boolean): boolean {
	let current: TSESTree.Node | AST.SvelteScriptElement | null | undefined = node;
	while (current && current.type !== 'SvelteScriptElement') {
		current = current.parent as TSESTree.Node | AST.SvelteScriptElement | null | undefined;
	}
	return current != null && isModuleScript(current) === isModule;
}

/** The sources without duplicates. Too many of them end with an unknown source. */
function uniqueSources(sources: SourceRef[]): SourceRef[] {
	const result: SourceRef[] = [];
	/** The flags that were seen for each node. */
	const seen = new Map<unknown, Set<string>>();
	for (const source of sources) {
		const key =
			source.type === 'node'
				? source.node
				: source.type === 'value'
					? source.value
					: source.type === 'paths'
						? source.name
						: '';
		const kind =
			source.type === 'node'
				? `${source.defined}${source.changedQuery}`
				: `${source.type}${isExternal(source)}`;
		let kinds = seen.get(key);
		if (!kinds) seen.set(key, (kinds = new Set()));
		if (kinds.has(kind)) continue;
		if (result.length >= MAX_SOURCES) return [...result, UNKNOWN_SOURCE];
		kinds.add(kind);
		result.push(source);
	}
	return result;
}

function isExternal(source: SourceRef): boolean {
	return source.type === 'unknown' && source.external === true;
}

/** `null`, `undefined` or no value. */
function isNullishSource(source: SourceRef): boolean {
	if (source.type !== 'node') return source.type === 'absent';
	const { node } = source;
	return (
		(node.type === 'Literal' && node.raw === 'null') ||
		(node.type === 'Identifier' && node.name === 'undefined')
	);
}

/** An object that is written in the code. */
function isObjectSource(source: SourceRef): boolean {
	if (source.type !== 'node') return false;
	const { type } = unwrapTypeScript(source.node);
	return type === 'ObjectExpression' || type === 'ArrayExpression' || type === 'NewExpression';
}

function arrayIndex(key: string): number | null {
	const index = Number(key);
	return Number.isInteger(index) && index >= 0 && String(index) === key ? index : null;
}

/** Whether `node` calls one of `names`, such as `$state` or `Object.freeze`, and not a local function. */
function isGlobalCall(context: RuleContext, node: TSESTree.Node, names: string[]): boolean {
	if (node.type !== 'CallExpression') return false;
	const callee = node.callee;
	let name: string, root: TSESTree.Identifier;
	if (callee.type === 'Identifier') {
		name = callee.name;
		root = callee;
	} else if (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'Identifier' &&
		callee.property.type === 'Identifier'
	) {
		name = `${callee.object.name}.${callee.property.name}`;
		root = callee.object;
	} else {
		return false;
	}
	if (!names.includes(name)) return false;
	const variable = findVariable(context, root);
	return variable === null || valueDefsOf(variable).length === 0;
}

class UrlEvaluator {
	private depth = 0;

	/**
	 * The lowest stack depth that a guard cut the current evaluation off at. A result that was
	 * cut off only at its own frame or deeper does not depend on the frames above, so it can be
	 * cached.
	 */
	private lowestCut = Infinity;

	private readonly evaluating = {
		active: new Map<unknown, number>(),
		cache: new Map<unknown, Value>(),
		size: (value: Value) => value.length,
		provisional: new Map<unknown, Value>()
	};

	private readonly variableValues = {
		active: new Map<Variable, number>(),
		cache: new Map<Variable, { value: Value; unknown: boolean }>(),
		size: (result: { value: Value; unknown: boolean }) =>
			result.value.length + Number(result.unknown),
		provisional: new Map<Variable, { value: Value; unknown: boolean }>()
	};

	private readonly candidateSearch = {
		active: new Map<TSESTree.Node, number>(),
		cache: new Map<TSESTree.Node, SourceRef[]>()
	};

	private readonly variableCandidates = {
		active: new Map<Variable, number>(),
		cache: new Map<Variable, SourceRef[] | null>()
	};

	private readonly memberValues = {
		active: new Map<string, number>(),
		cache: new Map<string, { value: Value; unknown: boolean }>(),
		size: (result: { value: Value; unknown: boolean }) =>
			result.value.length + Number(result.unknown),
		provisional: new Map<string, { value: Value; unknown: boolean }>()
	};

	private readonly lookups = {
		active: new Map<string, number>(),
		cache: new Map<string, SourceRef[]>()
	};

	private readonly lists = {
		active: new Map<string, number>(),
		cache: new Map<string, ItemList[]>()
	};

	private readonly objectEntries = {
		active: new Map<TSESTree.ObjectExpression, number>(),
		cache: new Map<TSESTree.ObjectExpression, Entries>()
	};

	private readonly spreads = {
		active: new Map<string, number>(),
		cache: new Map<string, { objects: Entries[]; mayBeEmpty: boolean }>()
	};

	private mutations = new Map<Variable, { path: boolean; query: boolean }>();

	private readonly ids = new Map<TSESTree.Node | Variable, number>();

	/** The number of computations left for the current URL. */
	private budget = 0;

	/** How many times the budget was not enough in this file. */
	private exhausted = 0;

	/** The keys that were found in a cycle with themselves. */
	private readonly selfHits = new Set<unknown>();

	/** Whether the depth limit cut the current evaluation off. */
	private limited = false;

	/** Results that are valid only for the current URL. */
	private readonly temporaryCaches = new Map<object, Map<unknown, unknown>>();

	/**
	 * Run `compute` for `key` once: return the cached result if there is one, `onCycle` when
	 * `key` is already being computed, and `onLimit` when the stack is too deep.
	 */
	private guard<K, T>(
		state: {
			active: Map<K, number>;
			cache: Map<K, T>;
			/** For a value that depends on itself: the size, to repeat until it stops growing. */
			size?: (value: T) => number;
			provisional?: Map<K, T>;
		},
		key: K,
		onCycle: T,
		onLimit: T,
		compute: () => T
	): T {
		if (state.cache.has(key)) return state.cache.get(key)!;
		const temporary = this.temporaryCaches.get(state);
		if (temporary?.has(key)) return temporary.get(key) as T;
		// At the depth limit, give up.
		if (this.depth >= MAX_DEPTH) {
			this.limited = true;
			return onLimit;
		}
		const active = state.active.get(key);
		if (active !== undefined) {
			// A value that depends on itself adds nothing new (the least fixed point), or what was
			// found so far while repeating.
			this.lowestCut = Math.min(this.lowestCut, active);
			this.selfHits.add(key);
			return state.provisional?.has(key) ? state.provisional.get(key)! : onCycle;
		}
		if (--this.budget < 0) throw OUT_OF_BUDGET;
		this.selfHits.delete(key);
		const depth = this.depth;
		const outer = this.lowestCut;
		const outerLimited = this.limited;
		state.active.set(key, depth);
		this.depth++;
		this.lowestCut = Infinity;
		this.limited = false;
		try {
			let result = compute();
			// `a = b ?? '/x'; b = a`: repeat with the value found so far until it stops growing.
			if (state.size && state.provisional) {
				// Repeat whenever the value depended on itself, even when an outer value is also cut.
				for (let round = 0; round < 4 && this.selfHits.has(key); round++) {
					this.selfHits.delete(key);
					const size = state.size(result);
					state.provisional.set(key, result);
					this.lowestCut = Infinity;
					const next = compute();
					const grew = state.size(next) > size;
					result = next;
					if (!grew) break;
				}
				state.provisional.delete(key);
				this.selfHits.delete(key);
			}
			if (this.lowestCut >= depth) {
				// A result cut by the depth limit depends on where the evaluation started, so it is
				// reused only for the current URL (this keeps long chains linear).
				if (!this.limited) {
					state.cache.set(key, result);
				} else {
					let map = this.temporaryCaches.get(state);
					if (!map) this.temporaryCaches.set(state, (map = new Map()));
					map.set(key, result);
				}
			}
			return result;
		} finally {
			this.depth--;
			state.active.delete(key);
			this.lowestCut = Math.min(outer, this.lowestCut);
			this.limited = outerLimited || this.limited;
		}
	}

	private resolvedPathnameType: TS.Type | null | undefined = undefined;

	private readonly context: RuleContext;

	private readonly tsTools: TSTools | null;

	/** Ignore mutations, to find only what kind of values the code uses. */
	private readonly shapesOnly: boolean;

	private shapes: UrlEvaluator | null = null;

	/** The only item to use for an `{#each}` block. */
	private item: { each: AST.SvelteEachBlock; source: SourceRef } | null = null;

	public constructor(context: RuleContext, tsTools: TSTools | null, shapesOnly = false) {
		this.context = context;
		this.tsTools = tsTools;
		this.shapesOnly = shapesOnly;
	}

	/** An evaluator for each item of the block, to use the values of the same item together. */
	public forEachItem(each: AST.SvelteEachBlock): UrlEvaluator[] {
		const items = this.withBudget([UNKNOWN_SOURCE], () => this.itemsOf(each.expression));
		return items.map((source) => {
			const evaluator = new UrlEvaluator(this.context, this.tsTools);
			evaluator.mutations = this.mutations;
			evaluator.shapes = this.shapes;
			evaluator.item = { each, source };
			return evaluator;
		});
	}

	/** Evaluate the URL of a sink. Gives up (unknown) on code that is too complex. */
	public evaluateUrl(node: TSESTree.Node | AST.SvelteLiteral): Value {
		return this.withBudget(UNKNOWN_STRING, () => this.evaluate(node));
	}

	private evaluate(node: TSESTree.Node | AST.SvelteLiteral): Value {
		// At the depth limit, the value is a non-nullish unknown so that `??` / `||` fallbacks
		// are not reported because of the limit.
		return this.guard(this.evaluating, node, [], TRUNCATED, () => this.evaluateNode(node));
	}

	private evaluateNode(node: TSESTree.Node | AST.SvelteLiteral): Value {
		switch (node.type) {
			case 'SvelteLiteral':
				return text(node.value);
			case 'Literal':
				// The value of a regular expression may be null, too.
				return node.value === null && node.raw !== 'null' ? UNKNOWN : known(node.value);
			case 'TemplateLiteral': {
				const values: Value[] = [];
				node.quasis.forEach((quasi, index) => {
					values.push(text(quasi.value.cooked ?? quasi.value.raw));
					const expression = node.expressions[index];
					if (expression) values.push(this.evaluate(expression));
				});
				return concat(values);
			}
			case 'BinaryExpression': {
				if (node.operator === '+') {
					return add(this.evaluate(node.left), this.evaluate(node.right));
				}
				const result = getStaticValue(node, scopeOf(this.context, node));
				if (result !== null) return known(result.value);
				return COMPARISONS.has(node.operator) ? BOOLEAN : this.refine(node);
			}
			case 'UnaryExpression': {
				if (node.operator === 'void') return [undefined];
				if (node.operator === 'typeof') return UNKNOWN_STRING;
				if (node.operator !== '!') return this.refine(node);
				const value = this.evaluate(node.argument);
				return union(
					value.length === 0 || mayBeFalsy(value) ? known(true) : [],
					value.length === 0 || truthyOf(value).length > 0 ? known(false) : []
				);
			}
			case 'LogicalExpression': {
				// `0 || x`, `false || x`, `null ?? x` (a member may be changed later)
				const fixed = this.staticValue(node.left);
				if (fixed !== null) {
					const { value } = fixed;
					const useRight =
						node.operator === '??'
							? value == null
							: node.operator === '||'
								? !value
								: Boolean(value);
					return this.evaluate(useRight ? node.right : node.left);
				}
				const left = this.evaluate(node.left);
				if (node.operator === '??') {
					return mayBeNullish(left) ? union(withoutNullish(left), this.evaluate(node.right)) : left;
				}
				if (node.operator === '||') {
					if (!mayBeFalsy(left)) return left;
					let right = this.evaluate(node.right);
					// `base || '/'`, `x || base || '/'`: the right side is used only when the last
					// operand on the left is falsy. If that is `base`, the base path is empty, so a
					// root-relative path there already includes it.
					let last: TSESTree.Expression = node.left;
					while (last.type === 'LogicalExpression' && last.operator === '||') last = last.right;
					const lastValue = last === node.left ? left : this.evaluate(last);
					if (lastValue.every((alt) => isBasePathOnly(alt) || !mayBeFalsy([alt]))) {
						right = whenBaseIsEmpty(right);
					}
					return union(truthyOf(left), right);
				}
				// `&&`: the right side is used only when the left side may be truthy.
				// `let open = $state(false)` may be changed where the rule cannot see it.
				const mayUseRight =
					this.item !== null
						? truthyOf(left).length > 0
						: left.some((alt) => alt != null && alt.length > 0);
				return union(falsyOf(left), mayUseRight ? this.evaluate(node.right) : []);
			}
			case 'ConditionalExpression': {
				const test = this.staticValue(node.test);
				if (test !== null) return this.evaluate(test.value ? node.consequent : node.alternate);
				// The properties of one item are known: `link.external ? 'external' : undefined`
				const tested = this.item !== null ? this.evaluate(node.test) : [];
				if (tested.length > 0) {
					if (!mayBeFalsy(tested)) return this.evaluate(node.consequent);
					if (truthyOf(tested).length === 0) return this.evaluate(node.alternate);
				}
				let consequent = this.evaluate(node.consequent);
				let alternate = this.evaluate(node.alternate);
				// `base ? base : '/'`, `!base ? '/' : base`
				const negated = node.test.type === 'UnaryExpression' && node.test.operator === '!';
				const operand = negated ? (node.test as TSESTree.UnaryExpression).argument : node.test;
				if (operand.type === 'Identifier' || operand.type === 'MemberExpression') {
					const condition = this.evaluate(operand);
					if (condition.length > 0 && condition.every(isBasePathOnly)) {
						if (negated) consequent = whenBaseIsEmpty(consequent);
						else alternate = whenBaseIsEmpty(alternate);
					}
				}
				return union(consequent, alternate);
			}
			case 'SequenceExpression':
				return this.evaluate(node.expressions[node.expressions.length - 1]);
			case 'TSAsExpression':
			case 'TSTypeAssertion':
				// An explicit `as ResolvedPathname` is a deliberate escape hatch.
				return this.resolvedPathnameOf(node.typeAnnotation, node) ?? this.evaluate(node.expression);
			case 'TSNonNullExpression':
				return withoutNullish(this.evaluate(node.expression));
			case 'TSSatisfiesExpression':
			case 'TSInstantiationExpression':
			case 'ChainExpression':
				return this.evaluate(node.expression);
			case 'AssignmentExpression':
				return node.operator === '=' ? this.evaluate(node.right) : this.refine(node);
			case 'Identifier':
				return this.evaluateIdentifier(node);
			case 'MemberExpression':
				return this.evaluateMember(node);
			case 'CallExpression':
				return this.evaluateCall(node);
			case 'NewExpression':
				return this.evaluateNew(node);
			default:
				return this.refine(node);
		}
	}

	/** The value of `node` if it is always the same (a member may be changed later). */
	private staticValue(node: TSESTree.Expression): { value: unknown } | null {
		return node.type === 'MemberExpression' || node.type === 'ChainExpression'
			? null
			: getStaticValue(node, scopeOf(this.context, node));
	}

	private evaluateIdentifier(node: TSESTree.Identifier): Value {
		const variable = findVariable(this.context, node);
		return this.narrowNullish(node, variable, this.evaluateVariable(node, variable));
	}

	/**
	 * Remove `null` / `undefined` when TypeScript knows that they are not possible at `node`, such
	 * as inside `{#if href}`. The declared type must include them: without `strictNullChecks`, no
	 * type does.
	 */
	private narrowNullish(node: TSESTree.Identifier, variable: Variable | null, value: Value): Value {
		if (!this.tsTools || !variable || !value.some((alt) => alt == null)) return value;
		const declaration = valueDefsOf(variable)[0]?.name;
		const declared = declaration ? this.typeOf(declaration) : null;
		const current = this.typeOf(node);
		if (variable.name !== node.name || !declared || !current) return value;
		const { ts } = this.tsTools;
		if (isAnyType(current, ts) || isUnknownType(current, ts)) return value;
		const possible = this.fromType(current);
		const known = this.fromType(declared);
		return value.filter((alt) => alt != null || !known.includes(alt) || possible.includes(alt));
	}

	private evaluateVariable(node: TSESTree.Identifier, variable: Variable | null): Value {
		if (variable === null || valueDefsOf(variable).length === 0) {
			if (node.name === 'undefined') return [undefined];
			return isGlobal(this.context, node, ['location']) ? LOCATION : this.refine(node);
		}
		const info = getImportInfo(variable);
		if (info?.source === '$app/paths' && (info.imported === 'base' || info.imported === 'assets')) {
			return based(info.imported);
		}
		// `$store` reads the value of the store, not the store itself.
		if (variable.name !== node.name) return this.refine(node);
		// `const href: ResolvedPathname = ...` is a deliberate escape hatch, like a cast.
		const declared = valueDefsOf(variable)[0].name as TSESTree.Identifier;
		const annotation = annotationOf(declared);
		const annotated = annotation && this.resolvedPathnameOf(annotation.type, declared);
		if (annotation && annotated) {
			// The default value replaces `undefined`.
			if (annotation.default) {
				return union(
					annotated.filter((alt) => alt !== undefined),
					// Its type is `ResolvedPathname` too, so only a value known from the code is added.
					this.evaluate(annotation.default).filter((alt) => classify(alt).kind !== 'unknown')
				);
			}
			return annotation.optional ? union(annotated, [undefined]) : annotated;
		}
		// `url.pathname = ...` changes the value.
		if (this.isMutated(variable)) return this.refine(node);
		const result = this.guard(
			this.variableValues,
			variable,
			{ value: [], unknown: false },
			{ value: TRUNCATED, unknown: false },
			() => {
				const sources = this.variableSources(variable);
				if (sources === null) return { value: [], unknown: true };
				return {
					value: union(...sources.map((source) => this.evaluateSource(source))),
					unknown: sources.some((source) => source.type === 'unknown')
				};
			}
		);
		// The type at this reference (which may be narrowed) tells more about unknown values.
		const value = this.changesQuery(variable)
			? union(result.value.map(withChangedQuery))
			: result.value;
		if (!result.unknown) return value;
		return union(value, this.refine(node));
	}

	/** The known values of the source (none if it is unknown). */
	private evaluateSource(source: SourceRef): Value {
		if (source.type === 'absent') return [undefined];
		if (source.type === 'unknown') return [];
		if (source.type === 'value') return source.value;
		if (source.type === 'paths') return UNKNOWN;
		const value = this.evaluate(source.node);
		return source.defined ? value.filter((alt) => alt !== undefined) : value;
	}

	/**
	 * Every value that is assigned to the variable, or null if the variable is not a
	 * local variable that can be followed (an import, a parameter, a global...).
	 */
	private variableSources(variable: Variable): SourceRef[] | null {
		const defs = valueDefsOf(variable);
		const def = defs[0];
		// `var x = ...; var x = ...` declares it more than once.
		if (def === undefined || def.type === 'ImportBinding' || defs.length > 1) return null;
		const name = def.name as TSESTree.Identifier;
		const iteration = this.iterationOf(name);
		if (iteration !== null) {
			const { each } = iteration;
			const items =
				each !== null && each === this.item?.each
					? [this.item.source]
					: this.itemsOf(iteration.collection);
			const sources = items.flatMap((item) => this.patternSources(iteration.pattern, name, item));
			return this.withWrites(variable, sources);
		}
		if (isReactiveDeclaration(def)) {
			return referencesOf(this.context, variable)
				.filter((ref) => ref.isWrite())
				.flatMap((ref) => this.assignedSources(ref));
		}
		if (def.type === 'Parameter') {
			// `(href = '/a') => ...`
			const pattern = patternOf(name);
			const source = this.isGivenArray(pattern) ? UNKNOWN_SOURCE : EXTERNAL_SOURCE;
			return this.withWrites(variable, this.patternSources(pattern, name, source));
		}
		if (def.type !== 'Variable' || def.node.type !== 'VariableDeclarator') return null;

		const declarator = def.node;
		const declaration = declarator.parent;
		// `declare const x: '/a'` has no value in this file.
		if (declaration.declare) return null;
		// The keys of `for (const key in links)` are strings.
		if (declaration.parent.type === 'ForInStatement') return null;

		const sources: SourceRef[] = [];
		const init = declarator.init ? this.unwrapRune(declarator.init) : ABSENT_SOURCE;
		if (declarator.id === name) sources.push(init);
		else sources.push(...this.patternSources(declarator.id, name, init));
		// Svelte 4 props (`export let href = '/'`) can be set by the parent component.
		const settable = declaration.kind !== 'const' && isInScript(declaration, false);
		if (settable && declaration.parent.type === 'ExportNamedDeclaration') {
			sources.push(EXTERNAL_SOURCE);
		}
		for (const ref of variable.references) {
			if (ref.init || !ref.isWrite()) continue;
			if (!settable && isExportReference(ref)) continue;
			sources.push(...this.assignedSources(ref));
		}
		return sources;
	}

	/**
	 * The array whose items the variable gets: `{#each links as link}`, `for (const link of links)`
	 * or `links.map((link) => ...)`.
	 */
	private iterationOf(name: TSESTree.Identifier): {
		each: AST.SvelteEachBlock | null;
		collection: TSESTree.Expression;
		pattern: TSESTree.Node;
	} | null {
		const each = eachBlockOf(name);
		if (each !== null) {
			return { each, collection: each.expression, pattern: each.context as TSESTree.Node };
		}
		const pattern = patternOf(name);
		const { parent } = pattern;
		if (parent?.type === 'VariableDeclarator' && parent.id === pattern) {
			const loop = parent.parent.parent;
			return loop.type === 'ForOfStatement' && loop.left === parent.parent
				? { each: null, collection: loop.right, pattern }
				: null;
		}
		const call = this.callbackCallOf(pattern);
		return call !== null && (parent as TSESTree.ArrowFunctionExpression).params[0] === pattern
			? { each: null, collection: (call.callee as TSESTree.MemberExpression).object, pattern }
			: null;
	}

	/** The call `links.map(...)` if `parameter` is a parameter of its callback. */
	private callbackCallOf(parameter: TSESTree.Node): TSESTree.CallExpression | null {
		const fn = parameter.parent;
		const call = fn?.parent;
		return (fn?.type === 'ArrowFunctionExpression' || fn?.type === 'FunctionExpression') &&
			call?.type === 'CallExpression' &&
			call.arguments[0] === fn &&
			CALLBACK_METHODS.has(this.methodOf(call) ?? '')
			? call
			: null;
	}

	/** `links.map((link, index, links) => ...)`: the third parameter is the array itself. */
	private isGivenArray(parameter: TSESTree.Node): boolean {
		const call = this.callbackCallOf(parameter);
		return call !== null && (parameter.parent as TSESTree.FunctionLike).params[1] !== parameter;
	}

	/** Add the values that are assigned later. Null if nothing is known. */
	private withWrites(variable: Variable, sources: SourceRef[]): SourceRef[] | null {
		const all = [
			...sources,
			...referencesOf(this.context, variable)
				.filter((ref) => ref.isWrite() && ref.init !== true)
				.flatMap((ref) => this.assignedSources(ref))
		];
		return all.length > 0 && all.every(isExternal) ? null : all;
	}

	/** The values of `x = value` and `({ x } = value)`. */
	private assignedSources(reference: Reference): SourceRef[] {
		const name = reference.identifier as TSESTree.Identifier;
		const pattern = patternOf(name);
		const { parent } = pattern;
		if (parent?.type !== 'AssignmentExpression' || parent.left !== pattern) return [UNKNOWN_SOURCE];
		if (!['=', '??=', '||='].includes(parent.operator)) return [UNKNOWN_SOURCE];
		return this.patternSources(pattern, name, { type: 'node', node: parent.right });
	}

	/** `$state(x)` and `Object.freeze(x)` -> `x`, `$props()` -> unknown. */
	private unwrapRune(node: TSESTree.Expression): SourceRef {
		if (
			isGlobalCall(this.context, node, [
				'$state',
				'$state.raw',
				'$derived',
				'$bindable',
				'Object.freeze'
			])
		) {
			const arg = (node as TSESTree.CallExpression).arguments[0];
			if (arg === undefined) return ABSENT_SOURCE;
			return arg.type === 'SpreadElement' ? UNKNOWN_SOURCE : { type: 'node', node: arg };
		}
		if (isGlobalCall(this.context, node, ['$derived.by'])) {
			const fn = (node as TSESTree.CallExpression).arguments[0];
			if (fn?.type === 'ArrowFunctionExpression' && fn.body.type !== 'BlockStatement') {
				return { type: 'node', node: fn.body };
			}
			return UNKNOWN_SOURCE;
		}
		if (isGlobalCall(this.context, node, ['$props'])) return EXTERNAL_SOURCE;
		if (isGlobalCall(this.context, node, ['$state.snapshot'])) return UNKNOWN_SOURCE;
		return { type: 'node', node };
	}

	/** The values that `target` receives when `source` is destructured by `pattern`. */
	private patternSources(
		pattern: TSESTree.Node,
		target: TSESTree.Identifier,
		source: SourceRef
	): SourceRef[] {
		if (pattern === target) return [source];
		switch (pattern.type) {
			case 'AssignmentPattern': {
				const defaultSource = this.unwrapRune(pattern.right);
				let sources: SourceRef[];
				if (source.type === 'absent') sources = [defaultSource];
				else if (source.type === 'unknown') sources = [source, defaultSource];
				else if (source.type !== 'node') sources = [source];
				else if (this.isUndefined(source.node)) sources = [defaultSource];
				else if (this.mayBeUndefined(source.node))
					sources = [{ ...source, defined: true }, defaultSource];
				else sources = [source];
				return sources.flatMap((s) => this.patternSources(pattern.left, target, s));
			}
			case 'ObjectPattern': {
				for (const property of pattern.properties) {
					if (!containsNode(property, target)) continue;
					if (property.type === 'RestElement') return [UNKNOWN_SOURCE];
					const key = getPropertyName(property, scopeOf(this.context, property));
					const subs =
						key === null || source.type !== 'node'
							? [isExternal(source) ? EXTERNAL_SOURCE : UNKNOWN_SOURCE]
							: this.lookup(source.node, key);
					return subs.flatMap((s) => this.patternSources(property.value, target, s));
				}
				return [UNKNOWN_SOURCE];
			}
			case 'ArrayPattern': {
				for (const [index, element] of pattern.elements.entries()) {
					if (element === null || !containsNode(element, target)) continue;
					if (element.type === 'RestElement') return [UNKNOWN_SOURCE];
					const subs =
						source.type !== 'node'
							? [isExternal(source) ? EXTERNAL_SOURCE : UNKNOWN_SOURCE]
							: this.lookup(source.node, String(index));
					return subs.flatMap((s) => this.patternSources(element, target, s));
				}
				return [UNKNOWN_SOURCE];
			}
			default:
				return [UNKNOWN_SOURCE];
		}
	}

	private isUndefined(node: TSESTree.Expression): boolean {
		const value = this.evaluate(node);
		return value.length > 0 && value.every((alt) => alt === undefined);
	}

	private mayBeUndefined(node: TSESTree.Expression): boolean {
		const target = unwrapTypeScript(node);
		if (target.type === 'ObjectExpression' || target.type === 'ArrayExpression') return false;
		return this.evaluate(node).some(
			(alt) =>
				alt === undefined ||
				(alt !== null && alt.length === 1 && alt[0].type === 'unknown' && !alt[0].string)
		);
	}

	/** The expressions that `node` may evaluate to, following local variables and literals. */
	private candidates(node: TSESTree.Expression): SourceRef[] {
		return this.guard(this.candidateSearch, node, [], [UNKNOWN_SOURCE], () =>
			uniqueSources(this.candidatesOf(node))
		);
	}

	private candidatesOf(expression: TSESTree.Expression): SourceRef[] {
		const node = unwrapExpression(expression);
		if (node.type === 'Identifier') {
			const variable = findVariable(this.context, node);
			if (variable === null || variable.name !== node.name) return [{ type: 'node', node }];
			const info = getImportInfo(variable);
			if (info?.source === '$app/paths') {
				return [info.imported === '*' ? { type: 'node', node } : pathsSource(info.imported)];
			}
			// Its properties or elements may be changed later.
			if (this.isMutated(variable)) return [UNKNOWN_SOURCE];
			const sources = this.guard(this.variableCandidates, variable, [], [UNKNOWN_SOURCE], () => {
				const sources = this.variableSources(variable);
				if (sources === null) return null;
				return uniqueSources(
					sources.flatMap((s) => (s.type === 'node' ? this.candidates(s.node) : [s]))
				);
			});
			if (sources === null) return [{ type: 'node', node }];
			return this.changesQuery(variable)
				? sources.map((s) => (s.type === 'node' ? { ...s, changedQuery: true } : s))
				: sources;
		}
		if (node.type === 'ConditionalExpression') {
			const test = this.staticValue(node.test);
			if (test !== null) return this.candidates(test.value ? node.consequent : node.alternate);
			return [...this.candidates(node.consequent), ...this.candidates(node.alternate)];
		}
		if (node.type === 'LogicalExpression') {
			const fixed = this.staticValue(node.left);
			const left = this.candidates(node.left);
			const right = () => this.candidates(node.right);
			// An object is always truthy.
			if (left.length > 0 && left.every(isObjectSource)) {
				return node.operator === '&&' ? right() : left;
			}
			if (node.operator === '&&') {
				if (fixed) return fixed.value ? right() : left;
				// A falsy value has no properties.
				return [ABSENT_SOURCE, ...right()];
			}
			return [...left.filter((s) => !isNullishSource(s)), ...right()];
		}
		if (node.type === 'SequenceExpression') {
			return this.candidates(node.expressions[node.expressions.length - 1]);
		}
		if (node.type === 'AssignmentExpression' && node.operator === '=') {
			return this.candidates(node.right);
		}
		if (node.type === 'CallExpression') {
			const selected = this.selectedItems(node);
			if (selected !== null) {
				return selected.flatMap((s) => (s.type === 'node' ? this.candidates(s.node) : [s]));
			}
			const source = this.unwrapRune(node);
			return source.type === 'node' && source.node !== node
				? this.candidates(source.node)
				: [source];
		}
		if (node.type === 'MemberExpression') {
			const key = getPropertyName(node, scopeOf(this.context, node));
			const found = this.lookup(node.object, key);
			if (found.length > 0 && found.every((s) => s.type === 'unknown' && !s.external))
				return [{ type: 'node', node }];
			return found.flatMap((s) => (s.type === 'node' ? this.candidates(s.node) : [s]));
		}
		return [{ type: 'node', node }];
	}

	private isMutated(variable: Variable): boolean {
		return this.mutationOf(variable).path;
	}

	/** Whether the variable holds a URL object whose query or hash is changed. */
	private changesQuery(variable: Variable): boolean {
		return this.mutationOf(variable).query;
	}

	private mutationOf(variable: Variable): { path: boolean; query: boolean } {
		if (this.shapesOnly) return { path: false, query: false };
		let result = this.mutations.get(variable);
		if (!result) {
			this.shapes ??= new UrlEvaluator(this.context, null, true);
			const { shapes } = this;
			result = { path: false, query: false };
			this.mutations.set(variable, result);
			const current = result;
			const mutation: MutationContext = {
				context: this.context,
				isHarmless: (node) => shapes.isHarmless(node),
				onQueryChange: () => {
					current.query = true;
				}
			};
			current.path = isMutated(mutation, variable, shapes.shapeOf(variable));
		}
		return result;
	}

	/** Run `compute` with a new budget. */
	private withBudget<T>(onLimit: T, compute: () => T): T {
		// Code that is too complex once is likely to be so again: spend less on it each time.
		this.budget = Math.ceil(MAX_COMPUTATIONS / (1 + this.exhausted));
		this.temporaryCaches.clear();
		try {
			return compute();
		} catch (error) {
			if (error !== OUT_OF_BUDGET) throw error;
			this.exhausted++;
			return onLimit;
		}
	}

	/**
	 * Whether code that gets `node` cannot change an object that is written in the code: `node` is a
	 * string or another primitive, or it comes from outside (a prop, an import, a function result).
	 */
	private isHarmless(node: TSESTree.Expression): boolean {
		return this.withBudget(false, () => this.holdsNoObject(node, 0));
	}

	private holdsNoObject(node: TSESTree.Expression, depth: number): boolean {
		if (depth > MAX_DEPTH) return false;
		const sources = this.candidates(node);
		return (
			// An empty array has no items.
			sources.every((source) => {
				if (source.type !== 'node') return source.type !== 'unknown' || source.external === true;
				const target = unwrapExpression(source.node);
				switch (target.type) {
					case 'Literal':
					case 'TemplateLiteral':
					case 'BinaryExpression':
					case 'UnaryExpression':
					case 'UpdateExpression':
					case 'ArrowFunctionExpression':
					case 'FunctionExpression':
						return true;
					// An import, a parameter, a function or a global.
					case 'Identifier': {
						const variable = findVariable(this.context, target);
						return variable === null || valueDefsOf(variable).length < 2;
					}
					// The arguments of the call are checked on their own.
					case 'CallExpression':
						return (
							target.callee.type !== 'MemberExpression' ||
							this.holdsNoObject(target.callee.object, depth + 1)
						);
					case 'AwaitExpression':
						return this.holdsNoObject(target.argument, depth + 1);
					case 'MemberExpression':
						return this.isArrayLength(target) || this.holdsNoObject(target.object, depth + 1);
					default:
						return false;
				}
			})
		);
	}

	/** `links.length` or `links?.length`, where `links` is known to be an array. */
	private isArrayLength(target: TSESTree.Expression): boolean {
		if (
			target.type !== 'MemberExpression' ||
			getPropertyName(target, scopeOf(this.context, target)) !== 'length'
		) {
			return false;
		}
		const arrays = this.candidates(unwrapTypeScript(target.object));
		return (
			arrays.length > 0 &&
			arrays.every(
				(source) =>
					source.type === 'node' && unwrapTypeScript(source.node).type === 'ArrayExpression'
			)
		);
	}

	/** What the variable may hold: only URL objects, an object or array literal, or anything else. */
	private shapeOf(variable: Variable): 'url' | 'object' | 'other' {
		return this.withBudget('object', () => {
			const values = (this.variableSources(variable) ?? [])
				.flatMap((s) => (s.type === 'node' ? this.candidates(s.node) : [s]))
				.filter((s) => !isNullishSource(s));
			const isUrl = (s: SourceRef) =>
				s.type === 'node'
					? this.isUrlConstructor(s.node) ||
						this.isPageUrl(s.node) ||
						isGlobal(this.context, s.node, ['location'])
					: s.type === 'value' && s.value.every(isPageUrlValue);
			if (values.length > 0 && values.every(isUrl)) return 'url';
			return values.some(isObjectSource) ? 'object' : 'other';
		});
	}

	private idOf(target: TSESTree.Node | Variable): number {
		let id = this.ids.get(target);
		if (id === undefined) this.ids.set(target, (id = this.ids.size));
		return id;
	}

	/**
	 * Find the values of `object[key]` where `object` is an object or array literal. `null` is a key
	 * that is not known: any value may be used.
	 */
	private lookup(object: TSESTree.Expression, key: string | null): SourceRef[] {
		// `x = { ...x, a: 1 }` looks itself up.
		return this.guard(this.lookups, this.lookupKey(object, key), [], [UNKNOWN_SOURCE], () =>
			this.lookupUncached(object, key)
		);
	}

	/**
	 * The key of `object[key]`. A local variable is one key for all its references, so that a
	 * cycle such as `x = { ...x, a: 1 }` is found at once.
	 */
	private lookupKey(object: TSESTree.Expression, key: string | null): string {
		const target = unwrapTypeScript(object);
		const variable = target.type === 'Identifier' ? findVariable(this.context, target) : null;
		const id =
			variable !== null && variable.name === (target as TSESTree.Identifier).name
				? `v${this.idOf(variable)}`
				: `n${this.idOf(object)}`;
		return key === null ? id : `${id}:${key}`;
	}

	private lookupUncached(object: TSESTree.Expression, key: string | null): SourceRef[] {
		const index = key === null ? null : arrayIndex(key);
		const results: SourceRef[] = [];
		for (const candidate of this.candidates(unwrapTypeScript(object))) {
			// `link?.href`: without a link, there is no URL.
			if (isNullishSource(candidate)) {
				results.push(ABSENT_SOURCE);
				continue;
			}
			if (candidate.type !== 'node') {
				const isPageUrl = candidate.type === 'value' && candidate.value.every(isPageUrlValue);
				const property = isPageUrl && key !== null && urlProperty(candidate.value, key);
				results.push(
					property
						? { type: 'value', value: property }
						: isExternal(candidate)
							? EXTERNAL_SOURCE
							: UNKNOWN_SOURCE
				);
				continue;
			}
			const { node } = candidate;
			if (key !== null) {
				if (this.isPathsNamespace(node)) {
					results.push(pathsSource(key));
					continue;
				}
				const url = this.urlObjectOf(node, candidate.changedQuery);
				const property =
					key === 'url' && this.isPage(node)
						? based('page.url')
						: url && urlProperty(url, key, candidate.changedQuery);
				if (property) {
					results.push({ type: 'value', value: property });
					continue;
				}
			}
			const target = unwrapTypeScript(node);
			if (target.type === 'ObjectExpression') {
				results.push(...this.lookupInObject(target, key));
			} else {
				const lists = key === null || index !== null ? this.listsOfArray(target) : null;
				results.push(...(lists?.flatMap((list) => itemsAt(list, index)) ?? [UNKNOWN_SOURCE]));
			}
		}
		return uniqueSources(results);
	}

	private lookupInObject(object: TSESTree.ObjectExpression, key: string | null): SourceRef[] {
		const { known, others, rest, partial } = this.entriesOf(object);
		if (key === null) return [...known.values()].flat().concat(others, ABSENT_SOURCE);
		const found = known.get(key) ?? (rest !== null ? [rest] : partial ? [] : [ABSENT_SOURCE]);
		// Properties such as `toString` live on the prototype.
		return found.includes(ABSENT_SOURCE) && key in Object.prototype ? [UNKNOWN_SOURCE] : found;
	}

	/** The properties of the object, where the last write wins. */
	private entriesOf(object: TSESTree.ObjectExpression): Entries {
		return this.guard(this.objectEntries, object, PARTIAL_ENTRIES, UNKNOWN_ENTRIES, () => {
			const entries: Entries = { known: new Map(), others: [], rest: null, partial: false };
			for (const property of object.properties) {
				if (property.type === 'SpreadElement') {
					this.addSpread(entries, property.argument);
					continue;
				}
				const source: SourceRef =
					property.kind === 'init' && property.value.type !== 'AssignmentPattern'
						? { type: 'node', node: property.value as TSESTree.Expression }
						: UNKNOWN_SOURCE;
				const name = getPropertyName(property, scopeOf(this.context, object));
				// `{ __proto__: ... }` sets the prototype.
				if (name === null || (name === '__proto__' && !property.computed)) {
					addUnknown(entries, [source], UNKNOWN_SOURCE);
				} else {
					entries.known.set(name, [source]);
				}
			}
			return entries;
		});
	}

	/** The objects that the argument of a spread may be. */
	private spreadsOf(argument: TSESTree.Expression): { objects: Entries[]; mayBeEmpty: boolean } {
		return this.guard(
			this.spreads,
			this.lookupKey(argument, null),
			{ objects: [PARTIAL_ENTRIES], mayBeEmpty: false },
			{ objects: [UNKNOWN_ENTRIES], mayBeEmpty: false },
			() => {
				const candidates = this.candidates(argument);
				const objects = candidates
					// `...(show && { a: 1 })`: `false` has no properties.
					.filter((s) => !isNullishSource(s) && !(s.type === 'node' && s.node.type === 'Literal'))
					.map((candidate) => {
						const node = candidate.type === 'node' ? unwrapTypeScript(candidate.node) : null;
						return node?.type === 'ObjectExpression'
							? this.entriesOf(node)
							: { ...UNKNOWN_ENTRIES, rest: this.outsideSource(candidate) };
					});
				return { objects, mayBeEmpty: objects.length < candidates.length };
			}
		);
	}

	private addSpread(entries: Entries, argument: TSESTree.Expression): void {
		const { objects, mayBeEmpty } = this.spreadsOf(argument);
		for (const { others, rest, partial } of objects) {
			if (rest !== null) addUnknown(entries, others, rest);
			if (partial) entries.partial = true;
		}
		for (const name of new Set(objects.flatMap(({ known }) => [...known.keys()]))) {
			const found = objects.map(({ known }) => known.get(name));
			const values = found.flatMap((sources) => sources ?? []);
			const mayBeAbsent =
				mayBeEmpty ||
				values.includes(ABSENT_SOURCE) ||
				objects.some(({ partial }, index) => !partial && found[index] === undefined);
			// What the name had before.
			const before = entries.known.get(name) ?? (mayBeAbsent ? [ABSENT_SOURCE] : []);
			entries.known.set(
				name,
				mayBeAbsent || found.includes(undefined)
					? uniqueSources([...before, ...values.filter((source) => source.type !== 'absent')])
					: values
			);
		}
	}

	/** An unknown source for a value that is not written in the code. */
	private outsideSource(source: SourceRef): SourceRef {
		return isExternal(source) || (source.type === 'node' && this.holdsNoObject(source.node, 0))
			? EXTERNAL_SOURCE
			: UNKNOWN_SOURCE;
	}

	/** Every item of the arrays that `node` may be. */
	private itemsOf(node: TSESTree.Expression): SourceRef[] {
		return uniqueSources(this.listsOf(node).flatMap((list) => [...list.items]));
	}

	/** The arrays that `node` may be. */
	private listsOf(node: TSESTree.Expression): ItemList[] {
		return this.guard(
			this.lists,
			this.lookupKey(node, null),
			[looseList([])],
			[looseList([UNKNOWN_SOURCE])],
			() =>
				this.candidates(node).flatMap((candidate) => {
					if (isNullishSource(candidate)) return [];
					const lists =
						candidate.type === 'node' ? this.listsOfArray(unwrapTypeScript(candidate.node)) : null;
					return lists ?? [looseList([this.outsideSource(candidate)])];
				})
		);
	}

	/** The arrays that an array literal, `links.filter(...)` or `Object.values(...)` gives, or null. */
	private listsOfArray(node: TSESTree.Expression): ItemList[] | null {
		if (node.type === 'ArrayExpression') {
			const parts = node.elements.map((element) => {
				if (element === null) return exactList([ABSENT_SOURCE]);
				if (element.type !== 'SpreadElement') return exactList([{ type: 'node', node: element }]);
				const lists = this.listsOf(element.argument);
				return lists.length === 1 ? lists[0] : looseList(lists.flatMap((list) => [...list.items]));
			});
			return [joinLists(parts)];
		}
		if (node.type !== 'CallExpression') return null;
		const [first] = node.arguments;
		if (isGlobalCall(this.context, node, ['Object.values'])) {
			if (first === undefined || first.type === 'SpreadElement') return null;
			const values = this.lookup(first, null).filter((source) => source.type !== 'absent');
			return [looseList(values)];
		}
		const method = this.methodOf(node);
		if (method === null || !SAME_ITEMS_METHODS.has(method)) return null;
		const lists = this.listsOf((node.callee as TSESTree.MemberExpression).object);
		if (method === 'values') return lists;
		const [start, end] = [this.indexArgument(node, 0, 0), this.indexArgument(node, 1, Infinity)];
		return lists.map((list) => {
			if (!list.complete) return looseList(list.items);
			if (method === 'toReversed') return exactList([...list.items].reverse());
			return method === 'slice' && start !== null && end !== null
				? exactList(list.items.slice(start, end))
				: looseList(list.items);
		});
	}

	/** The argument of `at()` or `slice()`, or null if it is not known. */
	private indexArgument(
		call: TSESTree.CallExpression,
		position: number,
		missing: number
	): number | null {
		if (call.arguments.some((argument) => argument.type === 'SpreadElement')) return null;
		const argument = call.arguments[position] as TSESTree.Expression | undefined;
		if (argument === undefined) return missing;
		const value = this.staticValue(argument)?.value;
		return Number.isInteger(value) ? (value as number) : null;
	}

	/**
	 * The items that `links.at(0)` or `links.find(...)` may give, or null if it is another call or
	 * nothing is known about the array.
	 */
	private selectedItems(call: TSESTree.CallExpression): SourceRef[] | null {
		const method = this.methodOf(call);
		if (method === null || !ITEM_METHODS.has(method)) return null;
		const lists = this.listsOf((call.callee as TSESTree.MemberExpression).object);
		const isUnknown = lists.every(
			({ items }) => items.length > 0 && items.every((item) => item.type === 'unknown')
		);
		if (isUnknown) return null;
		const index = method === 'at' ? this.indexArgument(call, 0, 0) : null;
		return uniqueSources(lists.flatMap((list) => itemsAt(list, index)));
	}

	/** `filter` for `links.filter(...)`. */
	private methodOf(call: TSESTree.CallExpression): string | null {
		return call.callee.type === 'MemberExpression'
			? getPropertyName(call.callee, scopeOf(this.context, call.callee))
			: null;
	}

	private evaluateMember(node: TSESTree.MemberExpression): Value {
		const key = getPropertyName(node, scopeOf(this.context, node));

		if (isGlobal(this.context, node, ['location'])) return LOCATION;
		const result = this.guard(
			this.memberValues,
			this.lookupKey(node.object, key),
			{ value: [], unknown: false },
			{ value: TRUNCATED, unknown: false },
			() => {
				const sources = this.lookup(node.object, key);
				return {
					value: union(...sources.map((source) => this.evaluateSource(source))),
					unknown: sources.some((source) => source.type === 'unknown')
				};
			}
		);
		if (!result.unknown) return result.value;
		return union(result.value, this.refine(node));
	}

	private evaluateCall(node: TSESTree.CallExpression): Value {
		if (isGlobalCall(this.context, node, ['$props.id'])) {
			return [[{ type: 'unknown', string: true, id: true }]];
		}
		const fn = this.pathsFunctionOf(node.callee);
		if (fn !== null) return this.evaluateResolve(node, `${fn}()`);
		// `page.url.toString()`, `new URL(...).toString()`
		if (
			node.callee.type === 'MemberExpression' &&
			node.arguments.length === 0 &&
			['toString', 'toJSON'].includes(
				getPropertyName(node.callee, scopeOf(this.context, node.callee)) ?? ''
			)
		) {
			const url = this.evaluateUrlObject(node.callee.object);
			if (url !== null) return url;
		}
		const selected = this.selectedItems(node);
		if (selected !== null) {
			const known = selected.map((source) => this.evaluateSource(source));
			return union(...known, selected.some((s) => s.type === 'unknown') ? this.refine(node) : []);
		}
		// What a function returns is not known: a helper such as `<T>(href: T) => T` returns
		// the literal type of its argument even when it adds the base path.
		return untrustLiterals(this.refine(node));
	}

	/** `resolve('/a?b')` and `resolve('/a')`: only the first may be followed by any text. */
	private evaluateResolve(node: TSESTree.CallExpression, label: string): Value {
		const [arg] = node.arguments;
		if (arg === undefined || arg.type === 'SpreadElement') return resolved(label);
		const withQuery = this.evaluate(arg).map((alt) => alt != null && hasQuery(alt));
		const result: Alt[] = [];
		if (withQuery.includes(true)) result.push([{ type: 'resolved', label, query: true }]);
		if (withQuery.length === 0 || withQuery.includes(false)) result.push(...resolved(label));
		return result;
	}

	private evaluateNew(node: TSESTree.NewExpression): Value {
		if (!this.isUrlConstructor(node)) return this.refine(node);
		const [input, base] = node.arguments;
		if (input === undefined || input.type === 'SpreadElement') return this.refine(node);
		const value = this.evaluate(input);
		if (base === undefined) return value.map((alt) => absolute(alt));
		if (base.type === 'SpreadElement') return [[{ type: 'absolute' }, UNKNOWN_PART]];
		const baseValue = this.evaluate(base);
		// A path keeps its meaning only against a base of this app, such as `page.url`.
		const sameOrigin = baseValue.every(isSameOrigin);
		// Most inputs replace the path of the base, so only its first part matters.
		const origins = sameOrigin ? union(baseValue.map((alt) => alt!.slice(0, 1))) : baseValue;
		let result: Value = [];
		for (const input of value) {
			const isRelative =
				input != null && !['rootRelative', 'external'].includes(classify(input).kind);
			const bases = isRelative ? baseValue : origins;
			result = union(
				result,
				bases.map((alt) => joinUrl(input, alt, sameOrigin))
			);
			if (result.length > MAX_SOURCES) break;
		}
		return result;
	}

	/** The URL if `node` is `new URL(...)`, `page.url` or `location`, or null. */
	private urlObjectOf(node: TSESTree.Expression, changedQuery = false): Value | null {
		if (this.isUrlConstructor(node)) {
			const value = this.evaluate(node);
			return changedQuery ? union(value.map(withChangedQuery)) : value;
		}
		if (this.isPageUrl(node)) return based('page.url');
		return isGlobal(this.context, node, ['location']) ? LOCATION : null;
	}

	/** If every value of `node` is a URL object, evaluate them. */
	private evaluateUrlObject(node: TSESTree.Expression): Value | null {
		const values: Value[] = [];
		for (const candidate of this.candidates(node)) {
			const value =
				candidate.type === 'node'
					? this.urlObjectOf(candidate.node, candidate.changedQuery)
					: candidate.type === 'value' && candidate.value.every(isPageUrlValue)
						? candidate.value
						: null;
			if (value === null) return null;
			values.push(value);
		}
		return values.length > 0 ? union(...values) : null;
	}

	// A type guard: in the `false` branch, TypeScript removes every `NewExpression`.
	private isUrlConstructor(node: TSESTree.Node): node is TSESTree.NewExpression {
		if (
			node.type !== 'NewExpression' ||
			node.callee.type !== 'Identifier' ||
			node.callee.name !== 'URL'
		) {
			return false;
		}
		const variable = findVariable(this.context, node.callee);
		return variable === null || valueDefsOf(variable).length === 0;
	}

	private isPageUrl(node: TSESTree.Node): boolean {
		return (
			node.type === 'MemberExpression' &&
			getPropertyName(node, scopeOf(this.context, node)) === 'url' &&
			this.isPage(node.object)
		);
	}

	/** `page` from `$app/state`, or `$page` from `$app/stores`. */
	private isPage(node: TSESTree.Node): boolean {
		if (node.type === 'Identifier') {
			const variable = findVariable(this.context, node);
			const info = variable && getImportInfo(variable);
			if (!info || info.imported !== 'page') return false;
			if (info.source === '$app/state') return !node.name.startsWith('$');
			if (info.source === '$app/stores') return node.name.startsWith('$');
			return false;
		}
		if (node.type === 'MemberExpression' && node.object.type === 'Identifier') {
			const variable = findVariable(this.context, node.object);
			const info = variable && getImportInfo(variable);
			return (
				info?.source === '$app/state' &&
				info.imported === '*' &&
				getPropertyName(node, scopeOf(this.context, node)) === 'page'
			);
		}
		return false;
	}

	private isPathsNamespace(node: TSESTree.Node): boolean {
		if (node.type !== 'Identifier') return false;
		const variable = findVariable(this.context, node);
		const info = variable && getImportInfo(variable);
		return info?.source === '$app/paths' && info.imported === '*';
	}

	/** The function from `$app/paths` that `callee` always is, possibly through constants, or null. */
	private pathsFunctionOf(callee: TSESTree.Expression): string | null {
		const names = this.candidates(callee).map((s) => (s.type === 'paths' ? s.name : null));
		if (names.length === 0 || names.includes(null)) return null;
		// `(isFile ? asset : resolve)(...)`: `resolve()` allows less after it.
		return names.find((name) => name !== 'asset') ?? 'asset';
	}

	// --- TypeScript ---------------------------------------------------------

	/**
	 * The value described by `annotation` if it is `ResolvedPathname` (possibly nullable), or null.
	 * `typed` is the node whose type is described by the annotation.
	 */
	private resolvedPathnameOf(annotation: TSESTree.TypeNode, typed: TSESTree.Node): Value | null {
		// Without the generated `$app/types` (e.g. before `svelte-kit sync`), check the syntax.
		if (this.tsTools && this.getResolvedPathnameType() !== null) {
			const type = this.typeOf(typed);
			if (type !== null && !isAnyType(type, this.tsTools.ts)) {
				return this.isResolvedPathnameType(this.checker().getNonNullableType(type))
					? this.fromType(type)
					: null;
			}
		}
		const values: Value[] = [];
		let found = false;
		for (const type of annotation.type === 'TSUnionType' ? annotation.types : [annotation]) {
			if (type.type === 'TSNullKeyword') values.push([null]);
			else if (type.type === 'TSUndefinedKeyword') values.push([undefined]);
			else if (this.isResolvedPathnameReference(type)) {
				found = true;
				values.push(RESOLVED);
			} else return null;
		}
		return found ? union(...values) : null;
	}

	private isResolvedPathnameReference(node: TSESTree.TypeNode): boolean {
		if (node.type !== 'TSTypeReference' || node.typeName.type !== 'Identifier') return false;
		const variable = findVariable(this.context, node.typeName);
		const def = variable?.defs.find(({ type }) => type === 'ImportBinding');
		const info = def && getImportInfo(def);
		return info?.source === '$app/types' && info.imported === 'ResolvedPathname';
	}

	/** Use the TypeScript type to learn more about a value the AST cannot tell. */
	private refine(node: TSESTree.Node): Value {
		const type = this.typeOf(node);
		if (type === null) return UNKNOWN;
		const value = this.fromType(type);
		// A literal type is trusted only where it is declared. Elsewhere it may come from a helper
		// such as `<T>(path: T) => T`, which returns the type of its argument.
		return this.hasDeclaredType(node) ? value : untrustLiterals(value);
	}

	/**
	 * Whether the literal type of `node` is declared by the code: by a type annotation (for
	 * example of a prop or an imported constant) or by a literal value. A type that comes from a
	 * function result is not declared.
	 */
	private hasDeclaredType(node: TSESTree.Node, depth = 0, asObject = false): boolean {
		if (!this.tsTools || depth > MAX_DEPTH) return false;
		const target = unwrapExpression(node as TSESTree.Expression);
		if (target.type === 'CallExpression') {
			// `links.filter(...)` and `links.at(0)` give the items of `links`.
			const method = this.methodOf(target);
			return (
				method !== null &&
				(SAME_ITEMS_METHODS.has(method) || ITEM_METHODS.has(method)) &&
				this.isDeclaredArray((target.callee as TSESTree.MemberExpression).object, depth + 1)
			);
		}
		if (target.type === 'MemberExpression') {
			// `links[0]`: `Link[]` has no property `0`.
			if (this.isDeclaredArray(target.object, depth + 1)) {
				return this.isNumber(target.computed ? target.property : null);
			}
			// The property of the object type (`obj[key]` would give the symbol of `key`).
			const key = getPropertyName(target, scopeOf(this.context, target));
			const object = this.tsTools.service.esTreeNodeToTSNodeMap.get(target.object as never);
			if (key === null || !object) return false;
			// `link?.href`: `undefined` has no properties.
			const type = this.checker().getNonNullableType(this.checker().getTypeAtLocation(object));
			const property = this.checker().getApparentType(type).getProperty(key);
			// `Record<string, Link>`
			if (property === undefined && type.getStringIndexType()) {
				return this.hasDeclaredType(target.object, depth + 1);
			}
			// The object itself must be declared too: `withBase(src).a` has the property symbol
			// of `src.a`, but the value may differ.
			return (
				this.isDeclaredSymbol(property, 0, asObject) &&
				this.hasDeclaredType(target.object, depth + 1, true)
			);
		}
		if (target.type !== 'Identifier') return false;
		const variable = findVariable(this.context, target);
		// `$store` is the value of a store: its type comes from the store.
		if (variable === null || variable.name !== target.name) return false;
		const def = valueDefsOf(variable)[0];
		if (def === undefined) return false;
		if (def.type === 'ImportBinding') {
			const tsNode = this.tsTools.service.esTreeNodeToTSNodeMap.get(target as never) as TS.Node;
			return this.isDeclaredSymbol(this.checker().getSymbolAtLocation(tsNode), 0, asObject);
		}
		if (def.type !== 'Parameter' && def.type !== 'Variable') return false;
		const name = def.name as TSESTree.Identifier;
		if (name.typeAnnotation) {
			// `h: typeof HOME` is declared only if `HOME` is.
			const annotation = this.tsTools.service.esTreeNodeToTSNodeMap.get(
				name.typeAnnotation.typeAnnotation as never
			);
			return annotation !== undefined && this.isDeclaredTypeNode(annotation as TS.TypeNode);
		}
		const iteration = this.iterationOf(name);
		if (iteration !== null && iteration.pattern === name) {
			return this.isDeclaredArray(iteration.collection, depth + 1);
		}
		// `let { a }: Props = $props()`: the type of the property `a` of `Props`.
		const { property, default: defaultValue } = destructuredProperty(name);
		if (property !== null && property.parent.type === 'ObjectPattern') {
			const key = getPropertyName(property, scopeOf(this.context, property));
			const objectPattern = property.parent;
			const pattern = this.tsTools.service.esTreeNodeToTSNodeMap.get(objectPattern as never);
			const type = pattern ? this.checker().getTypeAtLocation(pattern) : null;
			if (key === null || !this.isDeclaredSymbol(type?.getProperty(key), 0, asObject)) return false;
			if (objectPattern.typeAnnotation) return true;
			// The type includes the type of the default value, which may be a function result.
			if (defaultValue !== null) return false;
			if (iteration !== null) {
				return (
					iteration.pattern === objectPattern &&
					this.isDeclaredArray(iteration.collection, depth + 1)
				);
			}
			// `const { a } = links`: `links` must be declared too.
			const declarator = objectPattern.parent;
			return (
				declarator?.type === 'VariableDeclarator' &&
				declarator.init !== null &&
				this.hasDeclaredType(declarator.init, depth + 1, true)
			);
		}
		// `const src = { a: '/a' } as const`
		if (def.type === 'Variable' && def.node.type === 'VariableDeclarator' && def.node.init) {
			// `const link = data`, `const link = $derived(data)`
			const source = this.unwrapRune(def.node.init);
			const alias = source.type === 'node' ? unwrapExpression(source.node) : null;
			if (
				name === def.node.id &&
				(alias?.type === 'Identifier' ||
					alias?.type === 'MemberExpression' ||
					alias?.type === 'CallExpression') &&
				variable.references.every((ref) => ref.init === true || !ref.isWrite())
			) {
				return this.hasDeclaredType(alias, depth + 1, asObject);
			}
			const init = this.tsTools.service.esTreeNodeToTSNodeMap.get(def.node.init as never);
			return (
				init !== undefined &&
				name === def.node.id &&
				this.isLiteralValue(init as TS.Expression, asObject)
			);
		}
		return false;
	}

	/** Whether `node` is an array whose type is declared, with the types of its items. */
	private isDeclaredArray(node: TSESTree.Expression, depth: number): boolean {
		const type = this.typeOf(node);
		const checker = this.checker();
		if (type === null || !checker.isArrayLikeType(checker.getNonNullableType(type))) return false;
		return this.hasDeclaredType(node, depth);
	}

	private isNumber(node: TSESTree.Node | null): boolean {
		const type = node && this.typeOf(node);
		return type !== null && (type.flags & this.tsTools!.ts.TypeFlags.NumberLike) !== 0;
	}

	/** Whether a type annotation is written out (not a type parameter such as `T`). */
	private isDeclaredTypeNode(node: TS.TypeNode, depth = 0): boolean {
		const ts = this.tsTools!.ts;
		const checker = this.checker();
		if (depth > MAX_DEPTH) return false;
		// `typeof X`: declared only if `X` is.
		if (ts.isTypeQueryNode(node)) {
			return this.isDeclaredSymbol(checker.getSymbolAtLocation(node.exprName), depth + 1);
		}
		if (ts.isTypeReferenceNode(node)) {
			const type = checker.getTypeFromTypeNode(node);
			if (type.flags & ts.TypeFlags.TypeParameter) return false;
			// `type Route = (typeof ROUTES)[keyof typeof ROUTES]`
			let symbol = checker.getSymbolAtLocation(node.typeName);
			if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
			const alias = symbol?.declarations?.find(ts.isTypeAliasDeclaration);
			if (alias && !this.isDeclaredTypeNode(alias.type, depth + 1)) return false;
		}
		let declared = true;
		ts.forEachChild(node, (child) => {
			if (declared && ts.isTypeNode(child) && !this.isDeclaredTypeNode(child, depth + 1)) {
				declared = false;
			}
		});
		return declared;
	}

	/**
	 * Whether an object or array literal is written where its type is kept, such as the value of
	 * a variable, not an argument of a function that may change it.
	 */
	private isWrittenOutLiteral(node: TS.Node): boolean {
		const ts = this.tsTools!.ts;
		let current = node;
		for (;;) {
			const parent = current.parent;
			if (
				ts.isParenthesizedExpression(parent) ||
				ts.isObjectLiteralExpression(parent) ||
				ts.isArrayLiteralExpression(parent) ||
				ts.isPropertyAssignment(parent) ||
				// `x satisfies T` keeps the type of `x`.
				ts.isSatisfiesExpression(parent) ||
				(ts.isAsExpression(parent) && ts.isConstTypeReference(parent.type))
			) {
				current = parent;
				continue;
			}
			return (
				(ts.isVariableDeclaration(parent) && parent.initializer === current) ||
				(ts.isPropertyDeclaration(parent) && parent.initializer === current) ||
				ts.isReturnStatement(parent) ||
				(ts.isArrowFunction(parent) && parent.body === current) ||
				ts.isExportAssignment(parent)
			);
		}
	}

	/**
	 * Whether a TypeScript expression is a literal (its type is what is written).
	 * @param asObject Only check that it is an object or array literal: its properties are
	 * checked one by one.
	 */
	private isLiteralValue(node: TS.Expression, asObject = false): boolean {
		const ts = this.tsTools!.ts;
		let current = node;
		while (ts.isParenthesizedExpression(current)) current = current.expression;
		// `x satisfies T` keeps the type of `x`.
		if (ts.isSatisfiesExpression(current)) return this.isLiteralValue(current.expression, asObject);
		if (ts.isAsExpression(current)) {
			// `x as const` keeps the type of `x`. `x as '/a'` declares it, `x as T` does not.
			return ts.isConstTypeReference(current.type)
				? this.isLiteralValue(current.expression, asObject)
				: this.isDeclaredTypeNode(current.type);
		}
		if (asObject) {
			return ts.isObjectLiteralExpression(current) || ts.isArrayLiteralExpression(current);
		}
		// Every value inside must be written out too.
		if (ts.isObjectLiteralExpression(current)) {
			return current.properties.every(
				(property) => ts.isPropertyAssignment(property) && this.isLiteralValue(property.initializer)
			);
		}
		if (ts.isArrayLiteralExpression(current)) {
			return current.elements.every(
				(element) => !ts.isSpreadElement(element) && this.isLiteralValue(element)
			);
		}
		return (
			ts.isStringLiteral(current) ||
			ts.isNoSubstitutionTemplateLiteral(current) ||
			ts.isNumericLiteral(current) ||
			current.kind === ts.SyntaxKind.TrueKeyword ||
			current.kind === ts.SyntaxKind.FalseKeyword ||
			current.kind === ts.SyntaxKind.NullKeyword
		);
	}

	/** Whether every declaration of the symbol has a type annotation or a literal value. */
	private isDeclaredSymbol(symbol: TS.Symbol | undefined, depth = 0, asObject = false): boolean {
		if (depth > MAX_DEPTH) return false;
		const ts = this.tsTools!.ts;
		let target = symbol;
		if (target && target.flags & ts.SymbolFlags.Alias) {
			target = this.checker().getAliasedSymbol(target);
		}
		// `import * as routes`: each export is checked on its own.
		if (asObject && target && target.flags & (ts.SymbolFlags.ValueModule | ts.SymbolFlags.Enum)) {
			return true;
		}
		const declarations = target?.declarations ?? [];
		return (
			declarations.length > 0 &&
			declarations.every((declaration) => {
				if (
					ts.isVariableDeclaration(declaration) ||
					ts.isPropertySignature(declaration) ||
					ts.isPropertyDeclaration(declaration) ||
					ts.isParameter(declaration)
				) {
					if (declaration.type) return this.isDeclaredTypeNode(declaration.type, depth + 1);
					const initializer =
						'initializer' in declaration ? (declaration.initializer as TS.Expression) : undefined;
					return initializer !== undefined && this.isLiteralValue(initializer, asObject);
				}
				if (ts.isEnumMember(declaration)) {
					return (
						declaration.initializer !== undefined && this.isLiteralValue(declaration.initializer)
					);
				}
				// `{ a: '/a' }`, but not `f({ a: '/a' })`, whose result may differ.
				if (ts.isPropertyAssignment(declaration)) {
					return (
						this.isLiteralValue(declaration.initializer, asObject) &&
						this.isWrittenOutLiteral(declaration.parent)
					);
				}
				return false;
			})
		);
	}

	private checker(): TS.TypeChecker {
		return this.tsTools!.service.program.getTypeChecker();
	}

	private typeOf(node: TSESTree.Node): TS.Type | null {
		if (!this.tsTools) return null;
		const tsNode = this.tsTools.service.esTreeNodeToTSNodeMap.get(node as never);
		if (!tsNode) return null;
		return this.checker().getTypeAtLocation(tsNode);
	}

	private fromType(type: TS.Type): Value {
		const ts = this.tsTools!.ts;
		if (isAnyType(type, ts) || isUnknownType(type, ts)) return UNKNOWN;
		const nullish: Value[] = [];
		const others: TS.Type[] = [];
		const booleans: Value[] = [];
		for (const t of type.isUnion() ? type.types : [type]) {
			if (isNullType(t, ts)) nullish.push([null]);
			else if (isUndefinedType(t, ts) || isVoidType(t, ts)) nullish.push([undefined]);
			else if (t.flags & ts.TypeFlags.BooleanLiteral)
				booleans.push(known(this.checker().typeToString(t) === 'true'));
			else others.push(t);
		}
		if (booleans.length > 0) {
			return union(...nullish, ...booleans, others.length > 0 ? UNKNOWN : []);
		}
		if (others.length === 0) return union(...nullish);
		const nonNullable = this.checker().getNonNullableType(type);
		if (this.isResolvedPathnameType(nonNullable)) return union(...nullish, RESOLVED);
		if (this.isResolvedUrlType(nonNullable)) return union(...nullish, based('URL'));
		// Only plain string literal types are trusted. Template literal types such as
		// `/${string}` describe a shape, not a value.
		if (others.every((t) => t.isStringLiteral())) {
			return union(...nullish, ...others.map((t) => text(t.value)));
		}
		const stringLike = others.every((t) => t.flags & ts.TypeFlags.StringLike);
		return union(...nullish, stringLike ? UNKNOWN_STRING : UNKNOWN);
	}

	private getResolvedPathnameType(): TS.Type | null {
		if (this.resolvedPathnameType !== undefined) return this.resolvedPathnameType;
		const checker = this.checker();
		const module = checker.getAmbientModules().find((m) => m.name === '"$app/types"');
		const symbol =
			module && checker.getExportsOfModule(module).find((e) => e.name === 'ResolvedPathname');
		const type = symbol ? checker.getDeclaredTypeOfSymbol(symbol) : null;
		// Without the generated types (e.g. before `svelte-kit sync`), Kit declares it as `string`,
		// which tells nothing.
		this.resolvedPathnameType =
			type && !checker.isTypeAssignableTo(checker.getStringType(), type) ? type : null;
		return this.resolvedPathnameType;
	}

	private isResolvedPathnameType(type: TS.Type): boolean {
		const ts = this.tsTools!.ts;
		if (isAnyType(type, ts) || isUnknownType(type, ts) || type.flags & ts.TypeFlags.Never) {
			return false;
		}
		const resolvedPathname = this.getResolvedPathnameType();
		if (resolvedPathname === null) return false;
		const checker = this.checker();
		// `Pathname` is assignable to `ResolvedPathname` too, so check both directions.
		return (
			checker.isTypeAssignableTo(type, resolvedPathname) &&
			checker.isTypeAssignableTo(resolvedPathname, type)
		);
	}

	/** `URL & { pathname: ResolvedPathname }` */
	private isResolvedUrlType(type: TS.Type): boolean {
		const checker = this.checker();
		const href = type.getProperty('href');
		const pathname = type.getProperty('pathname');
		if (!href || !pathname) return false;
		const declaration = pathname.valueDeclaration ?? pathname.declarations?.[0];
		const pathnameType = declaration
			? checker.getTypeOfSymbolAtLocation(pathname, declaration)
			: null;
		return pathnameType !== null && this.isResolvedPathnameType(pathnameType);
	}
}

const MUTATING_METHODS = new Set([
	'push',
	'pop',
	'shift',
	'unshift',
	'splice',
	'sort',
	'reverse',
	'fill',
	'copyWithin',
	'set',
	'delete',
	'clear'
]);

/** Methods that do not change the object and do not give out its elements. */
const READ_ONLY_METHODS = new Set([
	'join',
	'includes',
	'indexOf',
	'lastIndexOf',
	'has',
	'toString',
	'toJSON',
	'startsWith',
	'endsWith',
	'trim',
	'toLowerCase',
	'toUpperCase'
]);

/** Functions that only read their arguments and do not give out their elements. */
const READ_ONLY_NAVIGATION_FUNCTIONS = new Set([
	'goto',
	'pushState',
	'replaceState',
	'preloadData',
	'preloadCode'
]);

const READ_ONLY_FUNCTIONS = new Set([
	'String',
	'Number',
	'Boolean',
	'URL',
	'URLSearchParams',
	'encodeURIComponent',
	'encodeURI',
	'JSON.stringify',
	'Object.keys',
	'Array.isArray',
	'console.log',
	'console.warn',
	'console.error',
	'console.info',
	'console.debug'
]);

const TRANSPARENT_PARENTS = new Set([
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
	'TSInstantiationExpression',
	'ChainExpression',
	'AwaitExpression'
]);

type MutationContext = {
	readonly context: RuleContext;
	/** Whether code that gets the value cannot change an object that is written in the code. */
	readonly isHarmless: (node: TSESTree.Expression) => boolean;
	/** Called for a change of the query or the hash of a URL object, which keeps the path. */
	readonly onQueryChange: () => void;
};

/**
 * Whether a property or an element of the variable may be changed somewhere, e.g. `x.a = 1`,
 * `x[0]++`, `delete x.a`, `x.push(1)`, `bind:value={x.a}`. For a variable that holds an object,
 * any use that may give the object (or a part of it) to other code also counts, e.g.
 * `f(x)`, `x.map(...)` or `const y = x` when `y` is changed.
 */
function isMutated(
	context: MutationContext,
	variable: Variable,
	holds: 'url' | 'object' | 'other',
	visited = new Set<Variable>()
): boolean {
	if (visited.has(variable)) return false;
	visited.add(variable);
	return referencesOf(context.context, variable).some((ref) => {
		if (ref.init || (ref.isWrite() && !ref.isRead()) || isExportReference(ref)) return false;
		let node: TSESTree.Node = ref.identifier;
		let parent = node.parent as TSESTree.Node | undefined;
		let member: TSESTree.MemberExpression | null = null;
		let last: string | null = null;
		while (parent) {
			if (TRANSPARENT_PARENTS.has(parent.type)) {
				node = parent;
			} else if (parent.type === 'MemberExpression' && parent.object === node) {
				member = parent;
				last =
					parent.property.type === 'Identifier' && !parent.computed ? parent.property.name : null;
				// `url.searchParams.set(...)` only changes the query.
				if (holds === 'url' && last === 'searchParams') {
					if (!isReadOnlySearchParams(parent)) context.onQueryChange();
					return false;
				}
				node = parent;
			} else {
				break;
			}
			parent = node.parent as TSESTree.Node | undefined;
		}
		if (!parent) return false;
		if (member) {
			if (parent.type === 'AssignmentExpression' && parent.left === node) {
				// `url.search = ...` / `url.hash = ...` do not change the path.
				if (holds !== 'url' || (last !== 'search' && last !== 'hash')) return true;
				context.onQueryChange();
				return false;
			}
			if (parent.type === 'UpdateExpression') return true;
			if (parent.type === 'UnaryExpression' && parent.operator === 'delete') return true;
			if ((parent.type as string) === 'SvelteDirective') {
				return mayChangeInDirective(context, node, parent);
			}
			// `({ a: x.a } = ...)`, `[x.a] = ...`, `for (x.a of ...)`
			if (parent.type === 'Property' && parent.value === node) {
				if (parent.parent.type === 'ObjectPattern') return true;
			}
			if (parent.type === 'ArrayPattern' || parent.type === 'RestElement') return true;
			if (parent.type === 'AssignmentPattern' && parent.left === node) return true;
			if (
				(parent.type === 'ForOfStatement' || parent.type === 'ForInStatement') &&
				parent.left === node
			) {
				return true;
			}
			if (parent.type === 'CallExpression' && parent.callee === node) {
				if (holds === 'object' && last !== null && givesItems(last)) {
					return givesItemsAway(context, parent, last, visited);
				}
				if (last !== null && MUTATING_METHODS.has(last)) return true;
				// Methods of a URL and of its properties, which are strings, do not change it.
				if (holds !== 'object' || (last !== null && READ_ONLY_METHODS.has(last))) return false;
				return !context.isHarmless(member.object);
			}
			// `url.href`, `url.pathname`...: strings.
			if (holds === 'url') return false;
		}
		if (holds === 'other') {
			// `Object.assign(x, ...)`
			return (
				parent.type === 'CallExpression' &&
				parent.arguments[0] === node &&
				calleeName(parent) === 'Object.assign'
			);
		}
		// `const { pathname } = url`: strings too.
		if (
			holds === 'url' &&
			parent.type === 'VariableDeclarator' &&
			parent.id.type === 'ObjectPattern'
		) {
			// `const { searchParams } = url`
			if (
				parent.id.properties.some(
					(property) =>
						property.type === 'RestElement' ||
						getPropertyName(property, scopeOf(context.context, property)) === 'searchParams'
				)
			) {
				context.onQueryChange();
			}
			return false;
		}
		return escapes(context, node, visited, 0, holds);
	});
}

/** Whether `url.searchParams` is only read, e.g. `url.searchParams.get('a')`. */
function isReadOnlySearchParams(node: TSESTree.MemberExpression): boolean {
	const { parent } = node;
	return (
		parent.type === 'TemplateLiteral' ||
		(parent.type === 'MemberExpression' &&
			parent.object === node &&
			!parent.computed &&
			parent.property.type === 'Identifier' &&
			!['set', 'append', 'delete', 'sort'].includes(parent.property.name))
	);
}

function givesItems(method: string): boolean {
	return CALLBACK_METHODS.has(method) || SAME_ITEMS_METHODS.has(method) || ITEM_METHODS.has(method);
}

/** Whether `links.map((link) => ...)` or `links.at(0)` may give an item to code that changes it. */
function givesItemsAway(
	mutation: MutationContext,
	call: TSESTree.CallExpression,
	name: string,
	visited: Set<Variable>
): boolean {
	// `find()` and `filter()` return the items themselves.
	const returnsItems = SAME_ITEMS_METHODS.has(name) || ITEM_METHODS.has(name);
	if (returnsItems && escapes(mutation, call, visited, 0)) return true;
	if (!CALLBACK_METHODS.has(name)) return false;
	const [callback] = call.arguments;
	if (callback?.type !== 'ArrowFunctionExpression' && callback?.type !== 'FunctionExpression') {
		return true;
	}
	// `items.filter((item, index, items) => ...)`
	if (callback.params.some((param) => param.type === 'RestElement')) return true;
	return [callback.params[0], callback.params[2]].some(
		(param) =>
			param !== undefined &&
			[...iterateIdentifiers(param as TSESTree.DestructuringPattern)].some((identifier) => {
				const variable = findVariable(mutation.context, identifier);
				return variable === null || isMutated(mutation, variable, 'object', visited);
			})
	);
}

function calleeName(call: TSESTree.CallExpression | TSESTree.NewExpression): string | null {
	const callee = call.callee;
	if (callee.type === 'Identifier') return callee.name;
	if (
		callee.type === 'MemberExpression' &&
		callee.object.type === 'Identifier' &&
		callee.property.type === 'Identifier' &&
		!callee.computed
	) {
		return `${callee.object.name}.${callee.property.name}`;
	}
	return null;
}

/**
 * Whether a directive may change its value. `class:a={x}` only reads it, and `on:click={x}` only
 * calls it. `bind:` writes to it, and `use:`, `transition:` and `animate:` give it to a function.
 */
function mayChangeInDirective(
	mutation: MutationContext,
	value: TSESTree.Node,
	directive: TSESTree.Node
): boolean {
	const { kind } = directive as unknown as AST.SvelteDirective;
	if (kind === 'Class' || kind === 'EventHandler') return false;
	return kind === 'Binding' || !mutation.isHarmless(value as TSESTree.Expression);
}

/** Recognize trusted functions by their binding, including aliased and namespace imports. */
function isReadOnlyCall(
	context: RuleContext,
	call: TSESTree.CallExpression | TSESTree.NewExpression
): boolean {
	const callee = unwrapTypeScript(call.callee);
	const root = callee.type === 'MemberExpression' ? callee.object : callee;
	if (root.type !== 'Identifier') return false;
	const variable = findVariable(context, root);
	const info = variable && getImportInfo(variable);
	if (info) {
		const name =
			callee.type === 'Identifier'
				? info.imported
				: info.imported === '*' && callee.type === 'MemberExpression'
					? getPropertyName(callee, scopeOf(context, callee))
					: null;
		return (
			name !== null &&
			((info.source === '$app/paths' && (name === 'resolve' || name === 'asset')) ||
				(info.source === '$app/navigation' && READ_ONLY_NAVIGATION_FUNCTIONS.has(name)))
		);
	}
	if (variable && valueDefsOf(variable).length > 0) return false;
	const name = calleeName(call);
	return name !== null && READ_ONLY_FUNCTIONS.has(name);
}

/** Whether the object `node` (or a part of it) may be given to code that changes it. */
function escapes(
	mutation: MutationContext,
	node: TSESTree.Node,
	visited: Set<Variable>,
	depth: number,
	holds: 'url' | 'object' = 'object'
): boolean {
	if (depth > MAX_DEPTH) return true;
	const { context } = mutation;
	const parent = node.parent as TSESTree.Node | undefined;
	if (!parent) return false;

	/** Whether a variable declared by `target` is changed. */
	function declared(target: TSESTree.Node) {
		return context.sourceCode
			.getDeclaredVariables(target as never)
			.some((v) =>
				isMutated(
					mutation,
					visibleVariable(v, target),
					target.type === 'VariableDeclarator' && target.id.type === 'Identifier'
						? holds
						: 'object',
					visited
				)
			);
	}

	switch (parent.type as string) {
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'TSTypeAssertion':
		case 'TSInstantiationExpression':
		case 'ChainExpression':
		case 'AwaitExpression':
			return escapes(mutation, parent, visited, depth + 1, holds);
		// `x && y` gives `x` only when it is falsy.
		case 'LogicalExpression': {
			const logical = parent as TSESTree.LogicalExpression;
			return (
				!(logical.operator === '&&' && logical.left === node) &&
				!mutation.isHarmless(node as TSESTree.Expression) &&
				escapes(mutation, parent, visited, depth + 1, holds)
			);
		}
		case 'ConditionalExpression':
			return (
				(parent as TSESTree.ConditionalExpression).test !== node &&
				!mutation.isHarmless(node as TSESTree.Expression) &&
				escapes(mutation, parent, visited, depth + 1, holds)
			);
		case 'SequenceExpression': {
			const expressions = (parent as TSESTree.SequenceExpression).expressions;
			return (
				expressions[expressions.length - 1] === node &&
				escapes(mutation, parent, visited, depth + 1)
			);
		}
		case 'MemberExpression': {
			const member = parent as TSESTree.MemberExpression;
			if (member.object !== node) return false;
			// `(a ?? b).href = ...`, `(a ?? b).push(...)`
			const grand = member.parent;
			if (grand.type === 'AssignmentExpression' && grand.left === member) return true;
			if (grand.type === 'UpdateExpression') return true;
			if (grand.type === 'UnaryExpression' && grand.operator === 'delete') return true;
			if (grand.type === 'CallExpression' && grand.callee === member) {
				const name =
					member.property.type === 'Identifier' && !member.computed ? member.property.name : null;
				if (name !== null && givesItems(name))
					return givesItemsAway(mutation, grand, name, visited);
				return name === null || !READ_ONLY_METHODS.has(name);
			}
			return escapes(mutation, member, visited, depth + 1);
		}
		// `{ a: x }`, `[x]`: changed only if the new object is.
		case 'Property':
			return (
				(parent as TSESTree.Property).value === node &&
				parent.parent?.type === 'ObjectExpression' &&
				!mutation.isHarmless(node as TSESTree.Expression) &&
				escapes(mutation, parent.parent, visited, depth + 1)
			);
		case 'ArrayExpression':
			return (
				!mutation.isHarmless(node as TSESTree.Expression) &&
				escapes(mutation, parent, visited, depth + 1)
			);
		// `y = x`: changed only if `y` is changed.
		case 'AssignmentExpression': {
			const assignment = parent as TSESTree.AssignmentExpression;
			if (assignment.right !== node) return false;
			if (assignment.left.type !== 'Identifier') {
				return !mutation.isHarmless(node as TSESTree.Expression);
			}
			const target = findVariable(context, assignment.left);
			return target === null || isMutated(mutation, target, holds, visited);
		}
		// `const y = x` / `const { a } = x`: changed only if `y` / `a` is changed.
		case 'VariableDeclarator':
			return (parent as TSESTree.VariableDeclarator).init === node && declared(parent);
		// `for (const y of x)`
		case 'ForOfStatement': {
			const loop = parent as TSESTree.ForOfStatement;
			if (loop.right !== node) return false;
			return loop.left.type === 'VariableDeclaration' ? declared(loop.left) : true;
		}
		case 'CallExpression':
		case 'NewExpression': {
			const call = parent as TSESTree.CallExpression;
			if (call.callee === node) {
				// `(a ?? b).push!(...)`
				const callee = unwrapExpression(call.callee);
				if (callee.type !== 'MemberExpression') return false;
				const name = getPropertyName(callee, scopeOf(context, callee));
				return name === null || !READ_ONLY_METHODS.has(name);
			}
			// `$derived(x)` is `x`: changed only if the result is.
			if (isGlobalCall(context, call, ['$state', '$state.raw', '$derived', '$bindable'])) {
				return (
					!mutation.isHarmless(node as TSESTree.Expression) &&
					escapes(mutation, call, visited, depth + 1, holds)
				);
			}
			// `Object.freeze(x)` returns `x`, and `Object.values(x)` returns its values.
			if (
				call.arguments[0] === node &&
				isGlobalCall(context, call, ['Object.freeze', 'Object.values'])
			) {
				return escapes(mutation, call, visited, depth + 1);
			}
			return !isReadOnlyCall(context, call) && !mutation.isHarmless(node as TSESTree.Expression);
		}
		// `$derived.by(() => x)` is `x` too.
		case 'ArrowFunctionExpression': {
			const call = parent.parent as TSESTree.Node;
			return (
				!mutation.isHarmless(node as TSESTree.Expression) &&
				(!isGlobalCall(context, call, ['$derived.by']) ||
					escapes(mutation, call, visited, depth + 1, holds))
			);
		}
		// Reading it: `a + x`, `` `${x}` ``, `if (x)`, `{x}`, `{#each x as y}`...
		// The keys of `for (const key in x)` are strings.
		// `export { x }` is the same as `export const x`. `typeof x` and `typeof x.a` are only types.
		case 'BinaryExpression':
		case 'TemplateLiteral':
		case 'ExpressionStatement':
		case 'IfStatement':
		case 'ForInStatement':
		case 'WhileStatement':
		case 'DoWhileStatement':
		case 'ForStatement':
		case 'SwitchStatement':
		case 'SwitchCase':
		case 'SvelteIfBlock':
		case 'SvelteElseBlock':
		case 'SvelteKeyBlock':
		case 'ExportSpecifier':
		case 'TSTypeQuery':
		case 'TSQualifiedName':
			return false;
		// `[...x]` / `{ ...x }` copies the elements, which are still shared.
		case 'SpreadElement':
		case 'ObjectExpression':
			return escapes(mutation, parent, visited, depth + 1);
		// `{#each x as y}`: changed only if `y` is changed.
		case 'SvelteEachBlock': {
			const each = parent as unknown as AST.SvelteEachBlock;
			if ((each.expression as TSESTree.Node) !== node) return false;
			if (!each.context) return false;
			const names = iterateIdentifiers(each.context);
			return [...names].some((name) => {
				const variable = findVariableInScope(scopeOf(context, name), name);
				return variable === null || isMutated(mutation, variable, 'object', visited);
			});
		}
		case 'UnaryExpression':
			return (parent as TSESTree.UnaryExpression).operator === 'delete';
		// `{x}` in the template, or an attribute of an HTML element (not a component).
		case 'SvelteMustacheTag':
		case 'SvelteShorthandAttribute': {
			let attribute: TSESTree.Node | undefined = parent;
			while (attribute && (attribute.type as string) !== 'SvelteStartTag') {
				attribute = attribute.parent as TSESTree.Node | undefined;
			}
			const element = attribute?.parent as AST.SvelteElement | undefined;
			// Components, `<svelte:component>` and `<svelte:self>` may change their props.
			return (
				element !== undefined &&
				element.kind !== 'html' &&
				!mutation.isHarmless(node as TSESTree.Expression)
			);
		}
		// `style:color`
		case 'SvelteStyleDirective':
		case 'SvelteAttribute':
			return false;
		case 'SvelteDirective':
			return mayChangeInDirective(mutation, node, parent);
		// `return x.a`, `throw x`...: a string cannot be changed there.
		default:
			return !mutation.isHarmless(node as TSESTree.Expression);
	}
}

/** Whether `node` is a global such as `location`, `window.location` or `globalThis.location`. */
function isGlobal(context: RuleContext, node: TSESTree.Node, names: string[]): boolean {
	let target = node;
	if (
		target.type === 'MemberExpression' &&
		!target.computed &&
		target.object.type === 'Identifier' &&
		['window', 'globalThis', 'self', 'document'].includes(target.object.name) &&
		target.property.type === 'Identifier'
	) {
		if (!names.includes(target.property.name)) return false;
		target = target.object;
	} else if (target.type !== 'Identifier' || !names.includes(target.name)) {
		return false;
	}
	const variable = findVariable(context, target);
	return variable === null || valueDefsOf(variable).length === 0;
}

/** The property of an object pattern that declares `name`, e.g. `{ name }` or `{ a: name = 1 }`. */
function destructuredProperty(name: TSESTree.Identifier): {
	property: TSESTree.Property | null;
	default: TSESTree.Expression | null;
} {
	const assignment =
		name.parent?.type === 'AssignmentPattern' && name.parent.left === name ? name.parent : null;
	const value = assignment ?? name;
	const property = value.parent;
	return {
		property: property?.type === 'Property' && property.value === value ? property : null,
		default: assignment?.right ?? null
	};
}

type Annotation = {
	type: TSESTree.TypeNode;
	optional: boolean;
	default: TSESTree.Expression | null;
};

/**
 * The type annotation of a declared name: `a: T`, or the annotation of the pattern it is
 * destructured from (`{ a }: { a: T }` gives `T`, `{ a }: Props` gives `Props`).
 */
function annotationOf(name: TSESTree.Identifier): Annotation | null {
	if (name.typeAnnotation) {
		return {
			type: name.typeAnnotation.typeAnnotation,
			optional: name.optional ?? false,
			default: null
		};
	}
	const { property, default: defaultValue } = destructuredProperty(name);
	const pattern = property?.parent;
	if (!property || pattern?.type !== 'ObjectPattern' || !pattern.typeAnnotation) return null;
	const type = pattern.typeAnnotation.typeAnnotation;
	if (type.type === 'TSTypeLiteral' && property.key.type === 'Identifier' && !property.computed) {
		const key = property.key.name;
		for (const member of type.members) {
			if (
				member.type === 'TSPropertySignature' &&
				member.key.type === 'Identifier' &&
				member.key.name === key &&
				member.typeAnnotation
			) {
				return {
					type: member.typeAnnotation.typeAnnotation,
					optional: member.optional,
					default: defaultValue
				};
			}
		}
	}
	return { type, optional: false, default: defaultValue };
}

/** Without TypeScript wrappers and `?.` chains. */
function unwrapExpression(node: TSESTree.Expression): TSESTree.Expression {
	let current = unwrapTypeScript(node);
	while (current.type === 'ChainExpression') current = unwrapTypeScript(current.expression);
	return current;
}

function unwrapTypeScript(node: TSESTree.Expression): TSESTree.Expression {
	let current = node;
	while (
		current.type === 'TSAsExpression' ||
		current.type === 'TSSatisfiesExpression' ||
		current.type === 'TSNonNullExpression' ||
		current.type === 'TSTypeAssertion' ||
		current.type === 'TSInstantiationExpression'
	) {
		current = current.expression;
	}
	return current;
}

function eachBlockOf(node: TSESTree.Identifier): AST.SvelteEachBlock | null {
	let current: TSESTree.Node = node;
	let parent = current.parent as TSESTree.Node | AST.SvelteEachBlock | undefined;
	while (parent && PATTERN_PARENTS.has(parent.type)) {
		current = parent as TSESTree.Node;
		parent = current.parent as TSESTree.Node | AST.SvelteEachBlock | undefined;
	}
	if (parent?.type === 'SvelteEachBlock' && (parent.context as unknown) === current) return parent;
	return null;
}

// ---------------------------------------------------------------------------
// Rule
// ---------------------------------------------------------------------------

type MessageId =
	| 'rootRelative'
	| 'rootRelativeLink'
	| 'rootRelativeFile'
	| 'pathRelative'
	| 'externalUrl'
	| 'prefixBeforeResolved'
	| 'prefixBeforeBase'
	| 'preloadCodeRouteId'
	| 'appendedToResolved'
	| 'strictUnknown'
	| 'strictUnknownSuffix';

type SinkKind = 'link' | 'form' | 'call';

type Report = {
	messageId: MessageId;
	data: Record<string, string>;
	finding: Finding;
};

const PRIORITY: MessageId[] = [
	'prefixBeforeResolved',
	'prefixBeforeBase',
	'appendedToResolved',
	'externalUrl',
	'rootRelativeFile',
	'rootRelativeLink',
	'rootRelative',
	'pathRelative',
	'strictUnknownSuffix',
	'strictUnknown'
];

const FILE_EXTENSION = /\.[\da-z]+$/iu;

/** Whether a root-relative URL looks like a file, such as `/robots.txt`. */
function looksLikeFile(value: string): boolean {
	const path = value.split(/[#?]/u)[0];
	return FILE_EXTENSION.test(path);
}

const LINK_ATTRIBUTES: Record<string, { attributes: string[]; kind: SinkKind }> = {
	a: { attributes: ['href', 'xlink:href'], kind: 'link' },
	area: { attributes: ['href'], kind: 'link' },
	form: { attributes: ['action'], kind: 'form' },
	button: { attributes: ['formaction'], kind: 'form' },
	input: { attributes: ['formaction'], kind: 'form' }
};

const NAVIGATION_FUNCTIONS = [
	'goto',
	'pushState',
	'replaceState',
	'preloadData',
	'preloadCode'
] as const;
type NavigationFunction = (typeof NAVIGATION_FUNCTIONS)[number];

export default createRule('no-navigation-without-resolve', {
	meta: {
		docs: {
			description:
				'disallow internal navigation (links, `goto()`, `pushState()`, `replaceState()`) without a `resolve()`',
			category: 'SvelteKit',
			recommended: true
		},
		hasSuggestions: true,
		schema: [
			{
				type: 'object',
				properties: {
					strict: {
						type: 'boolean'
					},
					allowRelativePaths: {
						type: 'boolean'
					},
					// Deprecated: the following options will be removed in the next major version.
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
					}
				},
				additionalProperties: false
			}
		],
		messages: {
			rootRelative:
				"'{{value}}' does not include the base path. Use `resolve()` from `$app/paths`.",
			rootRelativeLink:
				'\'{{value}}\' does not include the base path. Use `resolve()` from `$app/paths`, or add `rel="external"` if another app on this origin serves it.',
			rootRelativeFile:
				"'{{value}}' does not include the base path. Use `asset()` from `$app/paths` for files in `static`, or `resolve()` for routes.",
			pathRelative:
				"Relative URL '{{value}}' depends on the current URL and can point outside the base path. Use `resolve()` from `$app/paths`.",
			externalUrl:
				"`{{name}}()` cannot navigate to the external URL '{{value}}'. Use `window.location` or a link instead.",
			prefixBeforeBase:
				"Do not add anything before `{{name}}` ('{{value}}'). It already includes the base path.",
			preloadCodePathname:
				'On SvelteKit 2, `preloadCode()` takes a base-prefixed pathname, not an absolute URL, relative URL, query, or fragment.',
			preloadCodeRouteId:
				"On SvelteKit 3, `preloadCode()` takes a route ID such as '/blog/[slug]', not a URL.",
			prefixBeforeResolved:
				"Do not add anything before `{{name}}` ('{{value}}'). It already includes the base path, and during server rendering it can be a relative path such as `./foo`.",
			appendedToResolved:
				"Do not add a path after `{{name}}` ('{{value}}'). Pass the whole path to `{{name}}` instead.",
			strictUnknown:
				'Cannot verify that this URL includes the base path. Use `resolve()` from `$app/paths`.',
			strictUnknownSuffix:
				'Cannot verify that the value added after `{{name}}` starts with `?` or `#`.',
			suggestWrap: 'Wrap the URL with `{{call}}`.'
		},
		type: 'problem',
		conditions: [
			{
				svelteKitVersions: ['2', '3']
			}
		]
	},
	create(context) {
		const installedKitVersion = getInstalledSvelteKitVersion(context.filename);
		// Without an installed package (e.g. Yarn PnP), use the lowest version of the declared range.
		const declaredRange = installedKitVersion
			? null
			: getDeclaredSvelteKitVersionRange(context.filename);
		const coerced = installedKitVersion
			? semver.coerce(installedKitVersion)
			: declaredRange && semver.validRange(declaredRange)
				? semver.minVersion(declaredRange)
				: null;
		// `resolve()` was added in SvelteKit 2.26.
		if (coerced && semver.lt(coerced, '2.26.0')) return {};
		const isKit3 =
			getSvelteContext(context)?.svelteKitVersion === '3' ||
			(coerced !== null && coerced.major >= 3);

		// `href="/a?q={x}"`: Svelte 5 writes `null` and `undefined` as an empty string. Svelte 3 and 4
		// write `null` / `undefined`, like JavaScript.
		const nullishIsEmpty = getSvelteContext(context)?.svelteVersion !== '3/4';

		const options = context.options[0] ?? {};
		const strict: boolean = options.strict ?? false;
		// Relative URLs follow the base path and often work, so only `strict` reports them by default.
		const allowRelativePaths: boolean = options.allowRelativePaths ?? !strict;
		const ignoreLinks: boolean = options.ignoreLinks ?? false;
		const ignored: Record<NavigationFunction, boolean> = {
			goto: options.ignoreGoto ?? false,
			pushState: options.ignorePushState ?? false,
			replaceState: options.ignoreReplaceState ?? false,
			preloadData: false,
			preloadCode: false
		};

		let evaluator = new UrlEvaluator(context, getTypeScriptTools(context));
		const sourceCode = context.sourceCode;

		function externalReport(
			finding: Extract<Finding, { kind: 'external' | 'prefix' }>,
			sink: SinkKind,
			name: string
		): Report | null {
			if (sink !== 'call') return null;
			// A full HTTP(S) URL may belong to this app. The deployment origin is unknown.
			if (name !== 'preloadCode' && /^(?:https?:|[/\\]{2})/iu.test(finding.value)) {
				return strict ? { messageId: 'strictUnknown', data: {}, finding } : null;
			}
			return { messageId: 'externalUrl', data: { name, value: shorten(finding.value) }, finding };
		}

		function decide(finding: Finding, sink: SinkKind, name: string): Report | null {
			switch (finding.kind) {
				case 'ok':
					return null;
				case 'unknown':
					return strict ? { messageId: 'strictUnknown', data: {}, finding } : null;
				case 'unknownSuffix':
					return strict
						? { messageId: 'strictUnknownSuffix', data: { name: finding.name }, finding }
						: null;
				case 'external':
					return externalReport(finding, sink, name);
				case 'rootRelative':
					return {
						messageId:
							// Only links point to files: `asset()` may return a URL on another origin.
							sink !== 'link'
								? 'rootRelative'
								: finding.complete && looksLikeFile(finding.value)
									? 'rootRelativeFile'
									: 'rootRelativeLink',
						data: { value: shorten(finding.value) },
						finding
					};
				case 'pathRelative':
					return allowRelativePaths
						? null
						: { messageId: 'pathRelative', data: { value: shorten(finding.value) }, finding };
				case 'prefix':
					// `goto()` runs only in the browser, where `resolve()` returns an absolute path, so
					// `location.origin + resolve(...)` works there. `page.url` is absolute everywhere.
					// An unknown prefix may be empty.
					if (finding.head === 'unknown') {
						return strict ? { messageId: 'strictUnknown', data: {}, finding } : null;
					}
					if (sink === 'call' || !finding.relativeInSsr) {
						// `page.url.origin + resolve(...)` is a full URL of this app in the browser.
						if (finding.head === 'origin') {
							return strict ? { messageId: 'strictUnknown', data: {}, finding } : null;
						}
						if (finding.head === 'external') {
							return externalReport(finding, sink, name);
						}
					}
					return {
						// Only links are rendered on the server, where the value can be relative.
						messageId:
							sink !== 'call' && finding.relativeInSsr
								? 'prefixBeforeResolved'
								: 'prefixBeforeBase',
						data: { value: finding.value, name: finding.name },
						finding
					};
				case 'appended':
					return {
						messageId: 'appendedToResolved',
						data: { value: finding.value, name: finding.name },
						finding
					};
				default:
					return null;
			}
		}

		function check(value: Value, sink: SinkKind, name: string): Report | null {
			let best: Report | null = null;
			for (const alt of value) {
				const report = decide(classify(alt), sink, name);
				if (
					report !== null &&
					(best === null || PRIORITY.indexOf(report.messageId) < PRIORITY.indexOf(best.messageId))
				) {
					best = report;
				}
			}
			return best;
		}

		// --- Suggestions --------------------------------------------------------

		type Segment = { type: 'text'; value: string } | { type: 'code'; value: string };

		function segmentsOfExpression(node: TSESTree.Node): Segment[] | null {
			if (node.type === 'Literal' && typeof node.value === 'string') {
				return [{ type: 'text', value: node.value }];
			}
			if (node.type === 'TemplateLiteral') {
				const segments: Segment[] = [];
				node.quasis.forEach((quasi, index) => {
					if (quasi.value.cooked == null) return;
					segments.push({ type: 'text', value: quasi.value.cooked });
					const expression = node.expressions[index];
					if (expression) segments.push({ type: 'code', value: sourceCode.getText(expression) });
				});
				return segments.length === node.quasis.length + node.expressions.length ? segments : null;
			}
			return null;
		}

		/**
		 * The code of `{x}` for a template literal, which does not write `null` and `undefined` as an
		 * empty string.
		 */
		function codeOfPart(expression: TSESTree.Expression, mixed: boolean): string {
			const code = sourceCode.getText(expression);
			if (!mixed || !nullishIsEmpty || !mayBeNullish(evaluator.evaluateUrl(expression)))
				return code;
			const simple = ['Identifier', 'MemberExpression', 'CallExpression', 'ChainExpression'];
			return `${simple.includes(expression.type) ? code : `(${code})`} ?? ''`;
		}

		function segmentsOfAttribute(attribute: AST.SvelteAttribute): Segment[] | null {
			const segments: Segment[] = [];
			const mixed = attribute.value.length > 1;
			for (const part of attribute.value) {
				if (part.type === 'SvelteLiteral') {
					// The value may contain HTML entities; do not try to convert them.
					if (sourceCode.text.slice(...part.range).includes('&')) return null;
					segments.push({ type: 'text', value: part.value });
				} else {
					const expression = part.expression;
					const nested = segmentsOfExpression(expression);
					segments.push(...(nested ?? [{ type: 'code', value: codeOfPart(expression, mixed) }]));
				}
			}
			return segments;
		}

		function toArgument(segments: Segment[]): string {
			if (segments.every((s) => s.type === 'text')) {
				const value = segments.map((s) => s.value).join('');
				return `'${value.replace(/\\/gu, '\\\\').replace(/'/gu, "\\'").replace(/\n/gu, '\\n').replace(/\r/gu, '\\r')}'`;
			}
			return `\`${segments
				.map((s) =>
					s.type === 'code' ? `\${${s.value}}` : s.value.replace(/[$\\`]/gu, (c) => `\\${c}`)
				)
				.join('')}\``;
		}

		/** The number of `?` and `#` in the known text. */
		function countQueryMarks(parts: readonly (Part | Segment)[]): number {
			return parts.reduce(
				(count, part) =>
					part.type === 'text' ? count + (part.value.match(/[#?]/gu)?.length ?? 0) : count,
				0
			);
		}

		/** Split the segments at the first `?` or `#`. */
		function splitQuery(segments: Segment[]): [Segment[], Segment[]] {
			const index = segments.findIndex((s) => s.type === 'text' && /[#?]/u.test(s.value));
			if (index === -1) return [segments, []];
			const text = segments[index].value;
			const at = text.search(/[#?]/u);
			const before: Segment[] = text.slice(0, at)
				? [{ type: 'text', value: text.slice(0, at) }]
				: [];
			return [
				[...segments.slice(0, index), ...before],
				[{ type: 'text', value: text.slice(at) }, ...segments.slice(index + 1)]
			];
		}

		/** Whether `resolve()` keeps the path (everything before `?` or `#`) as it is. */
		function keepsPath(parts: readonly (Part | Segment)[]): boolean {
			const url = parts.map((part) => (part.type === 'text' ? part.value : 'x')).join('');
			const path = url.split(/[#?]/u)[0];
			return !(
				// Browsers remove tabs, newlines and trailing spaces from a URL, but `resolve()` does not.
				(
					/[\t\n\r]/u.test(path) ||
					TRAILING_IGNORED.test(path) ||
					// `[` would turn a pathname into a route ID, and `(group)` is a route ID segment.
					// `resolve()` drops empty segments, so `//` would change the URL.
					/[([]|\/\//u.test(path) ||
					// `resolve('/foo/')` is a type error with the default `trailingSlash`.
					(path.length > 1 && path.endsWith('/'))
				)
			);
		}

		/** Convert a root-relative pathname to the argument form of `resolve()` / `asset()`. */
		function adjustForKit(segments: Segment[], fn: 'resolve' | 'asset'): Segment[] | null {
			const [first, ...rest] = segments;
			if (
				first?.type !== 'text' ||
				!first.value.startsWith('/') ||
				PROTOCOL_RELATIVE.test(first.value)
			) {
				return null;
			}
			if (!keepsPath(segments)) return null;
			if (!isKit3) return segments;
			// SvelteKit 3: pathnames are written without the leading slash (`/` stays as the root route ID).
			if (fn === 'resolve' && first.value === '/' && rest.length === 0) return segments;
			// `/${slug}` would become `${slug}`, which is the root when `slug` is empty.
			if (first.value === '/' && rest.length > 0) return null;
			return [{ type: 'text', value: first.value.slice(1) }, ...rest];
		}

		const scripts = (
			sourceCode.ast.body as unknown as (TSESTree.Node | AST.SvelteScriptElement)[]
		).filter((node): node is AST.SvelteScriptElement => node.type === 'SvelteScriptElement');

		/** The script element that contains `node` (null in the template). */
		function scriptOf(node: TSESTree.Node): AST.SvelteScriptElement | null {
			return (
				scripts.find(
					(script) => script.range[0] <= node.range[0] && node.range[1] <= script.range[1]
				) ?? null
			);
		}

		/** The top-level statements whose imports are visible from `node`. */
		function visibleStatements(node: TSESTree.Node): TSESTree.Node[] {
			if (!sourceCode.parserServices.isSvelte)
				return sourceCode.ast.body as unknown as TSESTree.Node[];
			const own = scriptOf(node);
			// Imports of the instance script are not visible from the module script.
			const visible = own && isModuleScript(own) ? [own] : scripts;
			return visible.flatMap((script) => script.body as TSESTree.Node[]);
		}

		function findPathsImport(node: TSESTree.Node): {
			declaration: TSESTree.ImportDeclaration;
			namespace: string | null;
			named: Map<string, string>;
		}[] {
			const result = [];
			for (const statement of visibleStatements(node)) {
				if (statement.type !== 'ImportDeclaration' || statement.source.value !== '$app/paths')
					continue;
				if (statement.importKind === 'type') continue;
				let namespace: string | null = null;
				const named = new Map<string, string>();
				for (const specifier of statement.specifiers) {
					if (specifier.type === 'ImportNamespaceSpecifier') namespace = specifier.local.name;
					else if (specifier.type === 'ImportSpecifier' && specifier.importKind !== 'type') {
						const imported =
							specifier.imported.type === 'Identifier'
								? specifier.imported.name
								: specifier.imported.value;
						named.set(imported, specifier.local.name);
					}
				}
				result.push({ declaration: statement, namespace, named });
			}
			return result;
		}

		/** Whether `name` at `node` refers to the given import (or nothing). */
		function nameIsFree(node: TSESTree.Node, name: string): boolean {
			return findVariableInScope(scopeOf(context, node), name) === null;
		}

		function nameRefersToImport(
			node: TSESTree.Node,
			name: string,
			fn: string,
			namespace: boolean
		): boolean {
			const variable = findVariableInScope(scopeOf(context, node), name);
			const info = variable && getImportInfo(variable);
			return info?.source === '$app/paths' && info.imported === (namespace ? '*' : fn);
		}

		function importFix(fixer: RuleFixer, fn: string, at: TSESTree.Node) {
			const named = findPathsImport(at).find(
				(i) =>
					i.namespace === null && i.declaration.specifiers.some((s) => s.type === 'ImportSpecifier')
			);
			if (named) {
				const specifiers = named.declaration.specifiers;
				return fixer.insertTextAfter(specifiers[specifiers.length - 1] as never, `, ${fn}`);
			}
			const eol = sourceCode.text.includes('\r\n') ? '\r\n' : '\n';
			const statement = `import { ${fn} } from '$app/paths';`;
			const own = scriptOf(at);
			const script = sourceCode.parserServices.isSvelte
				? (own ?? scripts.find((node) => !isModuleScript(node)) ?? scripts[0] ?? null)
				: null;
			const target = (
				script !== null
					? (script.body as TSESTree.Node[])
					: (sourceCode.ast.body as unknown as TSESTree.Node[])
			)
				.filter((node) => node.type === 'ImportDeclaration')
				.pop();
			if (target) {
				const line = sourceCode.lines[target.loc.start.line - 1];
				const indent = /^\s*/u.exec(line)![0];
				return fixer.insertTextAfterRange(target.range, `${eol}${indent}${statement}`);
			}
			if (script !== null) {
				return fixer.insertTextAfterRange(script.startTag.range, `${eol}\t${statement}`);
			}
			if (sourceCode.parserServices.isSvelte) {
				return fixer.insertTextBeforeRange(
					[0, 0],
					`<script>${eol}\t${statement}${eol}</script>${eol}${eol}`
				);
			}
			return fixer.insertTextBeforeRange([0, 0], `${statement}${eol}`);
		}

		function buildSuggestions(
			report: Report,
			value: Value,
			at: TSESTree.Node,
			range: [number, number],
			segments: Segment[] | null,
			wrap: (call: string) => string
		): SuggestionReportDescriptor[] {
			if (report.finding.kind !== 'rootRelative' || segments === null || value.length !== 1)
				return [];
			// `/search${qs}` with `const qs = '?q=1'`: the query cannot be moved out of `resolve()`.
			if (countQueryMarks(value[0] ?? []) > countQueryMarks(segments)) return [];
			const fns: ('resolve' | 'asset')[] =
				// `asset()` does not take a query or a hash.
				report.messageId === 'rootRelativeFile' && !/[#?]/u.test(report.finding.value)
					? ['asset', 'resolve']
					: ['resolve'];
			// `/docs{suffix}` with `const suffix = '/'`: check the text that is known, too.
			if (!keepsPath(pathOf(value[0] ?? []))) return [];
			const suggestions: SuggestionReportDescriptor[] = [];
			const imports = findPathsImport(at);
			const [pathname, query] = splitQuery(segments);
			for (const fn of fns) {
				const adjusted = adjustForKit(pathname, fn);
				if (adjusted === null) continue;
				let callee: string | null = null;
				let needsImport = false;
				for (const i of imports) {
					const local = i.named.get(fn);
					if (local && nameRefersToImport(at, local, fn, false)) callee = local;
					else if (!callee && i.namespace && nameRefersToImport(at, i.namespace, fn, true))
						callee = `${i.namespace}.${fn}`;
				}
				if (callee === null) {
					if (!nameIsFree(at, fn)) continue;
					callee = fn;
					needsImport = true;
				}
				// `resolve()` takes a pathname: the query and the hash go after it.
				const call =
					query.length === 0
						? `${callee}(${toArgument(adjusted)})`
						: query.every((s) => s.type === 'text')
							? `${callee}(${toArgument(adjusted)}) + ${toArgument(query)}`
							: toArgument([
									{ type: 'code', value: `${callee}(${toArgument(adjusted)})` },
									...query
								]);
				suggestions.push({
					messageId: 'suggestWrap',
					data: { call: `${callee}()` },
					fix(fixer) {
						const fixes = [fixer.replaceTextRange(range, wrap(call))];
						if (needsImport) fixes.push(importFix(fixer, fn, at));
						return fixes;
					}
				});
			}
			return suggestions;
		}

		// --- Sinks ----------------------------------------------------------------

		function checkCall(name: NavigationFunction, call: TSESTree.CallExpression) {
			if (name === 'preloadCode' && isKit3) {
				checkKit3PreloadCode(call);
				return;
			}
			const args = call.arguments.slice(0, 1);
			for (const arg of args) {
				if (arg.type === 'SpreadElement') continue;
				const value = evaluator.evaluateUrl(arg);
				if (name === 'preloadCode' && value.some(isNotPathname)) {
					context.report({ node: arg, messageId: 'preloadCodePathname' });
					continue;
				}
				const report = check(value, 'call', name);
				if (report === null) continue;
				context.report({
					node: arg,
					messageId: report.messageId,
					data: report.data,
					suggest: buildSuggestions(
						report,
						value,
						arg,
						arg.range,
						segmentsOfExpression(arg),
						(c) => c
					)
				});
			}
		}

		/** Whether the value cannot start with a single `/`: an absolute or relative URL. */
		function isNotPathname(alt: Alt): boolean {
			if (alt == null) return false;
			const first = alt.find((part) => part.type !== 'text' || part.value !== '');
			if (!first) return true;
			if (first.type === 'unknown') return Boolean(first.origin);
			if (first.type === 'absolute') return true;
			if (first.type === 'based') return ABSOLUTE_LABELS.has(first.label);
			return first.type === 'text' && (isExternalText(first.value) || !first.value.startsWith('/'));
		}

		/** SvelteKit 3 `preloadCode()` takes a route ID, which starts with `/` and has no query or hash. */
		function checkKit3PreloadCode(call: TSESTree.CallExpression) {
			const [arg] = call.arguments;
			if (arg === undefined || arg.type === 'SpreadElement') return;
			const value = evaluator.evaluateUrl(arg);
			const isUrl = value.some(
				(alt) =>
					isNotPathname(alt) ||
					alt?.[0]?.type === 'resolved' ||
					alt?.[0]?.type === 'based' ||
					(alt != null && hasQuery(alt))
			);
			if (isUrl) context.report({ node: arg, messageId: 'preloadCodeRouteId' });
		}

		function attributeValue(attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute): Value {
			if (attribute.type === 'SvelteShorthandAttribute')
				return evaluator.evaluateUrl(attribute.value);
			// `<a href>` is the same as `href=""`.
			if (attribute.value.length === 0) return text('');
			// `href={x}` and `href="{x}"` pass `x` as is (`null` removes the attribute).
			const [first] = attribute.value;
			if (attribute.value.length === 1 && first.type === 'SvelteMustacheTag') {
				return evaluator.evaluateUrl(first.expression);
			}
			return concat(
				attribute.value.map((part) =>
					part.type === 'SvelteLiteral'
						? evaluator.evaluateUrl(part)
						: evaluator
								.evaluateUrl(part.expression)
								.map((alt) => (nullishIsEmpty ? (alt ?? []) : alt))
				)
			);
		}

		function getAttribute(element: AST.SvelteElement, name: string) {
			return element.startTag.attributes.find(
				(attr): attr is AST.SvelteAttribute | AST.SvelteShorthandAttribute =>
					(attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
					attr.key.name.toLowerCase() === name
			);
		}

		function hasSpread(element: AST.SvelteElement): boolean {
			return element.startTag.attributes.some((attr) => attr.type === 'SvelteSpreadAttribute');
		}

		/**
		 * The values of an attribute in lower case. `null` means that there is no attribute (Svelte
		 * removes one that is nullish), and `undefined` that the value is not known.
		 */
		function attributeTexts(
			element: AST.SvelteElement,
			name: string
		): (string | null | undefined)[] {
			const attribute = getAttribute(element, name);
			if (!attribute) return [null];
			return attributeValue(attribute).map((alt) =>
				alt == null ? null : (textOf(alt)?.toLowerCase() ?? undefined)
			);
		}

		const elements: AST.SvelteElement[] = [];

		/**
		 * What an `id` or `form` attribute is, to compare the two: a text, possibly with the result of
		 * `$props.id()`. Null if it is not known.
		 */
		function idOf(alt: Alt): string | null {
			const isKnown = alt?.every(
				(part) => part.type === 'text' || (part.type === 'unknown' && part.id)
			);
			return alt != null && alt.length > 0 && isKnown ? JSON.stringify(alt) : null;
		}

		/** The forms that may own the control. `undefined` means none, or one that is not known. */
		function formOwners(element: AST.SvelteElement): (AST.SvelteElement | undefined)[] {
			const attribute = getAttribute(element, 'form');
			if (!attribute) return [parentForm(element)];
			return attributeValue(attribute).flatMap((alt) => {
				if (alt == null) return [parentForm(element)];
				const id = idOf(alt);
				const forms = id === null ? [] : rendered(getFormsById().get(id) ?? [], element);
				return forms.length > 0 ? forms : [undefined];
			});
		}

		let formsById: Map<string, AST.SvelteElement[]> | null = null;
		/** The forms whose action is used by a control, even if the form has `method="dialog"`. */
		let formsWithUsedAction: Set<AST.SvelteElement | undefined> | null = null;

		/** The forms for each `id`. Used only when all elements are known. */
		function getFormsById(): Map<string, AST.SvelteElement[]> {
			if (formsById === null) {
				formsById = new Map();
				for (const element of elements) {
					if (
						element.kind !== 'html' ||
						element.name.type !== 'SvelteName' ||
						element.name.name !== 'form'
					)
						continue;
					const attribute = getAttribute(element, 'id');
					const value = attribute ? attributeValue(attribute) : [];
					const id = value.length === 1 ? idOf(value[0]) : null;
					if (id === null) continue;
					const forms = formsById.get(id);
					if (forms) forms.push(element);
					else formsById.set(id, [element]);
				}
			}
			return formsById;
		}

		/**
		 * The blocks that decide whether the element is rendered. The `{:else}` branch is its own
		 * block, and does not include the `{#if}`.
		 */
		function blocksOf(element: AST.SvelteElement): Set<AST.SvelteNode> {
			const blocks = new Set<AST.SvelteNode>();
			let node: AST.SvelteNode = element;
			while (node.parent) {
				const { parent } = node as { parent: AST.SvelteNode };
				const isElse = parent.type === 'SvelteIfBlock' && parent.else === node;
				if (parent.type.endsWith('Block') && !isElse) blocks.add(parent);
				node = parent;
			}
			return blocks;
		}

		/**
		 * The forms with the same `id` that can be the first one in the document when the control is
		 * rendered.
		 */
		function rendered(forms: AST.SvelteElement[], control: AST.SvelteElement): AST.SvelteElement[] {
			if (forms.length < 2) return forms;
			const around = blocksOf(control);
			const result: AST.SvelteElement[] = [];
			for (const form of forms) {
				const blocks = [...blocksOf(form)];
				const isExcluded = blocks.some(
					(block) =>
						(block.type === 'SvelteIfBlock' && block.else !== null && around.has(block.else)) ||
						(block.type === 'SvelteElseBlock' && around.has(block.parent))
				);
				if (isExcluded) continue;
				result.push(form);
				if (blocks.every((block) => around.has(block))) break;
			}
			return result;
		}

		function parentForm(element: AST.SvelteElement): AST.SvelteElement | undefined {
			let parent: AST.SvelteNode | null = element.parent;
			while (parent) {
				if (
					parent.type === 'SvelteElement' &&
					parent.kind === 'html' &&
					parent.name.type === 'SvelteName' &&
					parent.name.name === 'form'
				)
					return parent;
				parent = parent.parent;
			}
			return undefined;
		}

		function hasRelExternal(startTag: AST.SvelteStartTag): boolean {
			const rel = startTag.attributes.find(
				(attr): attr is AST.SvelteAttribute | AST.SvelteShorthandAttribute =>
					(attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
					attr.key.name.toLowerCase() === 'rel'
			);
			if (rel === undefined) return false;
			return isExternalRel(attributeValue(rel), strict);
		}

		function isExternalRel(value: Value, isStrict: boolean): boolean {
			// In strict mode, every possible value must contain the complete `external` token.
			// Otherwise, a value that may contain it (e.g. `rel={rel}`) is enough.
			return value[isStrict ? 'every' : 'some']((alt) => {
				if (alt == null) return false;
				if (!isStrict && alt.some((part) => part.type !== 'text')) return true;
				return alt.some(
					(part, index) =>
						part.type === 'text' &&
						part.value.split(/\s+/u).some((token, tokenIndex, tokens) => {
							// SvelteKit compares the token case-sensitively.
							if (token !== 'external') return false;
							// The token must not touch an unknown part.
							const touchesStart = tokenIndex === 0 && index > 0 && !/^\s/u.test(part.value);
							const touchesEnd =
								tokenIndex === tokens.length - 1 &&
								index < alt.length - 1 &&
								!/\s$/u.test(part.value);
							return !touchesStart && !touchesEnd;
						})
				);
			});
		}

		/**
		 * The values of the URL that `rel="external"` does not exempt. In `{#each links as link}`, the
		 * `rel` and the URL are those of the same item.
		 */
		function internalValue(
			element: AST.SvelteElement,
			attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute
		): Value {
			const rel = getAttribute(element, 'rel');
			const each = eachBlockForRel(element);
			if (!rel || each === null) return attributeValue(attribute);
			const outer = evaluator;
			try {
				return union(
					...outer.forEachItem(each).map((itemEvaluator) => {
						evaluator = itemEvaluator;
						return isExternalRel(attributeValue(rel), strict) ? [] : attributeValue(attribute);
					})
				);
			} finally {
				evaluator = outer;
			}
		}

		/** The block whose items have different `rel` values. */
		function eachBlockForRel(element: AST.SvelteElement): AST.SvelteEachBlock | null {
			const tag = element.name.type === 'SvelteName' ? element.name.name.toLowerCase() : '';
			const rel = tag === 'button' || tag === 'input' ? undefined : getAttribute(element, 'rel');
			if (!rel) return null;
			const value = attributeValue(rel);
			if (!isExternalRel(value, false) || isExternalRel(value, true)) return null;
			let node: AST.SvelteNode | null = element.parent;
			while (node && node.type !== 'SvelteEachBlock') node = node.parent;
			return node;
		}

		function checkAttribute(
			element: AST.SvelteElement,
			attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute,
			sink: SinkKind
		) {
			const value = internalValue(element, attribute);
			const segments = attribute.type === 'SvelteAttribute' ? segmentsOfAttribute(attribute) : null;
			const report = check(value, sink, '');
			if (report === null) return;
			const key = sourceCode.getText(attribute.key as never);
			context.report({
				node: attribute as never,
				messageId: report.messageId,
				data: report.data,
				suggest: buildSuggestions(
					report,
					value,
					element as never,
					attribute.range,
					segments,
					(c) => `${key}={${c}}`
				)
			});
		}

		return {
			Program() {
				const tracker = new ReferenceTracker(sourceCode.scopeManager.globalScope!);
				const traceMap = Object.fromEntries(
					NAVIGATION_FUNCTIONS.filter((name) => !ignored[name]).map((name) => [
						name,
						{ [ReferenceTracker.CALL]: name }
					])
				);
				for (const { node: call, info } of tracker.iterateEsmReferences({
					'$app/navigation': { [ReferenceTracker.ESM]: true, ...traceMap }
				})) {
					checkCall(info as NavigationFunction, call as TSESTree.CallExpression);
				}
			},
			SvelteElement(element: AST.SvelteElement) {
				elements.push(element);
			},
			'Program:exit'() {
				elements.forEach(checkElement);
			}
		};

		/** Whether the element is a `<button>` or `<input>` that may submit a form. */
		function isSubmitControl(element: AST.SvelteElement): boolean {
			if (element.kind !== 'html' || element.name.type !== 'SvelteName') return false;
			const tag = element.name.name.toLowerCase();
			const types = attributeTexts(element, 'type');
			if (tag === 'button') return types.some((type) => type !== 'button' && type !== 'reset');
			return (
				tag === 'input' &&
				types.some((type) => type === undefined || type === 'submit' || type === 'image')
			);
		}

		/** Whether every submission by the control to the form uses `method="dialog"`. */
		function submitsAsDialog(
			control: AST.SvelteElement,
			form: AST.SvelteElement | undefined
		): boolean {
			return attributeTexts(control, 'formmethod')
				.flatMap((method) => (method === null && form ? attributeTexts(form, 'method') : [method]))
				.every((method) => method === 'dialog');
		}

		/** Whether the URL of the control does not matter when it submits the form. */
		function isExemptControl(
			control: AST.SvelteElement,
			form: AST.SvelteElement | undefined
		): boolean {
			// A spread may set `rel="external"` or `method="dialog"` on the form.
			if (form && (hasRelExternal(form.startTag) || (!strict && hasSpread(form)))) return true;
			return submitsAsDialog(control, form);
		}

		/** Whether a control submits `<form method="dialog">` to the action of the form. */
		function isActionUsed(form: AST.SvelteElement): boolean {
			formsWithUsedAction ??= new Set(
				elements.filter(submitsToFormAction).flatMap((control) => formOwners(control))
			);
			return formsWithUsedAction.has(form);
		}

		/**
		 * Whether the control submits even `<form method="dialog">` to the action of the form:
		 * `formmethod` replaces the method, and there is no `formaction`.
		 */
		function submitsToFormAction(control: AST.SvelteElement): boolean {
			if (!isSubmitControl(control) || (!strict && hasSpread(control))) return false;
			const methods = attributeTexts(control, 'formmethod');
			const actions = attributeTexts(control, 'formaction');

			function replaces(method: string | null | undefined) {
				return method === undefined ? strict : method !== null && method !== 'dialog';
			}

			function isAbsent(action: string | null | undefined) {
				return action === null || (strict && action === undefined);
			}

			// When both depend on a condition, it may be the same one.
			const isCertain = strict || methods.every(replaces) || actions.every(isAbsent);
			return isCertain && methods.some(replaces) && actions.some(isAbsent);
		}

		function checkElement(element: AST.SvelteElement) {
			if (element.kind !== 'html' || element.name.type !== 'SvelteName') return;
			const config = LINK_ATTRIBUTES[element.name.name.toLowerCase()];
			if (config === undefined) return;
			if (config.kind === 'link' && ignoreLinks) return;
			const tag = element.name.name.toLowerCase();
			if (
				(config.kind === 'link' || tag === 'form') &&
				hasRelExternal(element.startTag) &&
				eachBlockForRel(element) === null
			)
				return;
			if (
				tag === 'form' &&
				attributeTexts(element, 'method').every((method) => method === 'dialog') &&
				!isActionUsed(element)
			)
				return;
			if (tag === 'button' || tag === 'input') {
				if (!isSubmitControl(element)) return;
				if (formOwners(element).every((form) => isExemptControl(element, form))) return;
			}
			// A spread may set `rel="external"` or replace the URL, so nothing can be proven.
			if (!strict && hasSpread(element)) return;
			for (const attribute of element.startTag.attributes) {
				if (
					(attribute.type === 'SvelteAttribute' || attribute.type === 'SvelteShorthandAttribute') &&
					config.attributes.includes(attribute.key.name.toLowerCase())
				) {
					checkAttribute(element, attribute, config.kind);
				}
			}
		}
	}
});
