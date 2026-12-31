import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type { RuleContext } from '../types.js';
import { FindVariableContext } from './ast-utils.js';
import { getSvelteVersion } from './svelte-context.js';

export interface AttributeNames {
	/** Names that the element always has. */
	exact: { name: string; inAttribute: boolean }[];
	/** Names that the element has only for some values, as in `active ? 'on' : 'off'`. */
	conditional: string[];
	/** Names of which only the start or the end is known. */
	partial: { prefix: string; suffix: string }[];
	/** Whether the attribute may also contain any other name. */
	hasUnknown: boolean;
}

interface Text {
	type: 'text';
	text: string;
	// Whether the text is written directly in the attribute, not in an expression.
	inAttribute: boolean;
	// Set if the value is not a string (yet), or if it is one of the values in FALSY.
	kind?: 'nullish' | 'falsy' | 'truthy';
}
interface Unknown {
	type: 'unknown';
}
/** One of the values, as in a conditional expression. */
interface Choice {
	type: 'choice';
	values: Part[][];
}
type Part = Text | Unknown | Choice;
/** A value without choices. */
type Value = (Text | Unknown)[];

const UNKNOWN: Unknown = { type: 'unknown' };
/** Every falsy value. */
const FALSY: Choice = {
	type: 'choice',
	values: [null, undefined, false, 0, NaN, ''].map((value) => [toPrimitive(value)])
};
/** The most combinations of choices to check in a name. */
const MAX_COMBINATIONS = 256;

/**
 * Splits the value of an expression into known texts, unknown parts and choices.
 */
class PartsExtractor {
	/** Whether the value may be any list of names, even if a part of it is known. */
	public mayBeAnyList = false;

	private readonly variables: FindVariableContext;

	/** Results by identifier, as FindVariableContext finds the variable of each identifier only once. */
	private readonly resolved = new Map<TSESTree.Identifier, Part[]>();

	public constructor(context: RuleContext) {
		this.variables = new FindVariableContext(context);
	}

	public extract(expression: TSESTree.Node): Part[] {
		switch (expression.type) {
			case 'Literal':
				if (typeof expression.value === 'string') {
					return [toText(expression.value)];
				}
				return expression.raw === 'null' ||
					typeof expression.value === 'boolean' ||
					typeof expression.value === 'number'
					? [toPrimitive(expression.value as null | boolean | number)]
					: [UNKNOWN];
			case 'TemplateLiteral':
				return expression.quasis.flatMap((quasi, index) => [
					toText(quasi.value.cooked),
					...expression.expressions
						.slice(index, index + 1)
						.flatMap((node) => toStringParts(this.extract(node)))
				]);
			case 'BinaryExpression': {
				if (expression.operator !== '+') {
					return [UNKNOWN];
				}
				const left = this.extract(expression.left);
				const right = this.extract(expression.right);
				// Without a string, `+` adds numbers.
				return isString(left) || isString(right) ? toStringParts([...left, ...right]) : [UNKNOWN];
			}
			case 'ConditionalExpression':
				return [
					{
						type: 'choice',
						values: [this.extract(expression.consequent), this.extract(expression.alternate)]
					}
				];
			case 'LogicalExpression':
				return [{ type: 'choice', values: this.extractLogical(expression) }];
			case 'TSAsExpression':
			case 'TSSatisfiesExpression':
			case 'TSNonNullExpression':
				return this.extractWrapped(expression.expression);
			case 'CallExpression':
				return isRuneWithValue(expression)
					? this.extractWrapped(expression.arguments[0])
					: [UNKNOWN];
			case 'Identifier':
				return this.extractIdentifier(expression);
			default:
				return [UNKNOWN];
		}
	}

	/**
	 * Lists the values that the logical expression may result in.
	 */
	private extractLogical({ operator, left, right }: TSESTree.LogicalExpression): Part[][] {
		const leftValues = combine(this.extract(left));
		if (leftValues === null) {
			return [[UNKNOWN], this.extract(right)];
		}
		if (operator === '&&') {
			return [
				...leftValues.filter(mayBeFalsy).map((value) => (isKnown(value) ? value : [FALSY])),
				...(leftValues.some(mayBeTruthy) ? [this.extract(right)] : [])
			];
		}
		const mayBeSkipped = operator === '??' ? mayBeNullish : mayBeFalsy;
		const mayBeUsed = operator === '??' ? mayBeNonNullish : mayBeTruthy;
		return [
			...leftValues.filter(mayBeUsed),
			...(leftValues.some(mayBeSkipped) ? [this.extract(right)] : [])
		];
	}

	private extractWrapped(expression: TSESTree.Node): Part[] {
		const parts = this.extract(expression);
		if (hasUnknownPart(parts)) {
			this.mayBeAnyList = true;
		}
		return parts;
	}

	private extractIdentifier(node: TSESTree.Identifier): Part[] {
		const resolved = this.resolved.get(node);
		if (resolved !== undefined) {
			return resolved;
		}
		const variable = this.variables.findVariable(node);
		if (node.name === 'undefined' && !variable?.identifiers.length) {
			return [toPrimitive(undefined)];
		}
		const init = variable === null ? null : findConstantInit(variable);
		const parts: Part[] = init === null ? [UNKNOWN] : this.extract(init);
		this.resolved.set(node, parts);
		return parts;
	}
}

/**
 * Extracts the names in a `class` or `id` attribute.
 * Text and expressions that touch each other are parts of the same name.
 */
export function extractAttributeNames(
	context: RuleContext,
	attribute: AST.SvelteAttribute | AST.SvelteShorthandAttribute
): AttributeNames {
	// An ID is always a single name.
	const isId = attribute.key.name === 'id';
	const result: AttributeNames = { exact: [], conditional: [], partial: [], hasUnknown: false };
	const values =
		attribute.type === 'SvelteShorthandAttribute' ? [attribute.value] : attribute.value;
	const isMixed = values.length > 1;
	// Svelte 3 and 4 write `null` and `undefined` as they are next to other text.
	const nullishText = isMixed && getSvelteVersion() === '3/4' ? undefined : '';
	const parts: Part[] = [];
	for (const value of values) {
		if (value.type === 'SvelteLiteral') {
			parts.push(toText(value.value, true));
			continue;
		}
		const extractor = new PartsExtractor(context);
		const expressionParts = extractor.extract(
			value.type === 'SvelteMustacheTag' ? value.expression : value
		);
		if (!isId && (extractor.mayBeAnyList || mayBeUnknown(expressionParts))) {
			result.hasUnknown = true;
		}
		parts.push(...toStringParts(expressionParts, nullishText));
	}

	for (const section of isId ? [parts] : splitByWhitespace(parts)) {
		const combinations = combine(section);
		if (combinations === null) {
			result.hasUnknown = true;
			continue;
		}
		const namesByCombination = combinations.map((combination) =>
			(isId ? [combination] : splitByWhitespace(combination))
				.filter((name) => name.some((part) => part.type === 'unknown' || part.text !== ''))
				.map(toName)
		);
		const knownNames = new Map<string, { count: number; inAttribute: boolean }>();
		for (const names of namesByCombination) {
			const counted = new Set<string>();
			for (const { name, prefix, suffix, inAttribute } of names) {
				if (name !== null) {
					const known = knownNames.get(name) ?? { count: 0, inAttribute: false };
					known.count += counted.has(name) ? 0 : 1;
					known.inAttribute ||= inAttribute;
					knownNames.set(name, known);
					counted.add(name);
				} else if (prefix === '' && suffix === '') {
					result.hasUnknown = true;
				} else if (!isId && isMixed && prefix !== '' && suffix !== '') {
					// The unknown part may have whitespace, so the start and the end may be in different names.
					result.partial.push({ prefix, suffix: '' }, { prefix: '', suffix });
				} else {
					result.partial.push({ prefix, suffix });
				}
			}
		}
		for (const [name, { count, inAttribute }] of knownNames) {
			if (count === namesByCombination.length) {
				result.exact.push({ name, inAttribute });
			} else {
				result.conditional.push(name);
			}
		}
	}
	return result;
}

function toText(text: string, inAttribute = false): Text {
	return { type: 'text', text, inAttribute };
}

function toPrimitive(value: null | undefined | boolean | number | string): Text {
	return {
		...toText(String(value)),
		kind: value === null || value === undefined ? 'nullish' : value ? 'truthy' : 'falsy'
	};
}

function toName(parts: Value): {
	// null if a part of the name is unknown.
	name: string | null;
	prefix: string;
	suffix: string;
	inAttribute: boolean;
} {
	const texts = parts.map((part) => (part.type === 'text' ? part.text : null));
	const firstUnknown = texts.indexOf(null);
	return {
		name: firstUnknown === -1 ? texts.join('') : null,
		prefix: texts.slice(0, firstUnknown).join(''),
		suffix: texts.slice(texts.lastIndexOf(null) + 1).join(''),
		inAttribute: parts.some((part) => part.type === 'text' && part.inAttribute)
	};
}

/**
 * Checks whether the value is always a string.
 */
function isString(parts: Part[]): boolean {
	return (
		// Only strings have several parts.
		parts.length > 1 ||
		(parts[0].type === 'text' && parts[0].kind === undefined) ||
		(parts[0].type === 'choice' && parts[0].values.every(isString))
	);
}

function isKnown(value: Value): boolean {
	return value.every((part) => part.type === 'text');
}

function mayBeNullish([first]: Value): boolean {
	return first.type === 'unknown' || first.kind === 'nullish';
}

function mayBeNonNullish([first]: Value): boolean {
	return first.type === 'unknown' || first.kind !== 'nullish';
}

function mayBeFalsy(value: Value): boolean {
	return value.every(
		(part) =>
			part.type === 'unknown' ||
			part.kind === 'nullish' ||
			part.kind === 'falsy' ||
			part.text === ''
	);
}

function mayBeTruthy(value: Value): boolean {
	return value.some(
		(part) =>
			part.type === 'unknown' ||
			part.kind === 'truthy' ||
			(part.kind === undefined && part.text !== '')
	);
}

/**
 * Converts the values to strings. `null` and `undefined` become the given text, or their names by default.
 */
function toStringParts(parts: Part[], nullishText?: string): Part[] {
	return parts.map((part) => {
		if (part.type === 'choice') {
			return { ...part, values: part.values.map((value) => toStringParts(value, nullishText)) };
		}
		if (part.type === 'unknown') {
			return part;
		}
		return toText(
			part.kind === 'nullish' ? (nullishText ?? part.text) : part.text,
			part.inAttribute
		);
	});
}

/**
 * Checks whether nothing is known about the start and the end of the value, so it may be any list of names.
 */
function mayBeUnknown(parts: Part[]): boolean {
	const visible = parts.filter((part) => part.type !== 'text' || part.text.trim() !== '');
	return (
		hasUnknownPart(parts) &&
		visible[0].type !== 'text' &&
		visible[visible.length - 1].type !== 'text'
	);
}

function hasUnknownPart(parts: Part[]): boolean {
	return parts.some(
		(part) =>
			part.type === 'unknown' || (part.type === 'choice' && part.values.some(hasUnknownPart))
	);
}

/**
 * Splits the parts at whitespace. Whitespace in choices is kept.
 */
function splitByWhitespace<T extends Part>(parts: T[]): (T | Text)[][] {
	const sections: (T | Text)[][] = [[]];
	for (const part of parts) {
		if (part.type !== 'text') {
			sections[sections.length - 1].push(part);
			continue;
		}
		for (const [index, token] of part.text.split(/\s+/u).entries()) {
			if (index > 0) {
				sections.push([]);
			}
			if (token !== '') {
				sections[sections.length - 1].push(toText(token, part.inAttribute));
			}
		}
	}
	return sections;
}

/**
 * Lists all combinations of the choices. Returns null if there are too many.
 */
function combine(parts: Part[]): Value[] | null {
	let combinations: Value[] = [[]];
	for (const part of parts) {
		let values: Value[] = [];
		if (part.type === 'choice') {
			for (const value of part.values) {
				const combined = combine(value);
				if (combined === null) {
					return null;
				}
				values = values.concat(combined);
			}
		} else {
			values.push([part]);
		}
		if (combinations.length * values.length > MAX_COMBINATIONS) {
			return null;
		}
		combinations = combinations.flatMap((before) => values.map((value) => [...before, ...value]));
	}
	return combinations;
}

function isRuneWithValue(node: TSESTree.CallExpression): boolean {
	return (
		node.callee.type === 'Identifier' &&
		(node.callee.name === '$derived' || node.callee.name === '$state') &&
		node.arguments.length === 1
	);
}

/**
 * Finds the value of a variable that is never reassigned.
 */
function findConstantInit(variable: Variable): TSESTree.Expression | null {
	if (variable.identifiers.length !== 1) {
		return null;
	}
	const declarator = variable.identifiers[0].parent;
	if (declarator.type !== 'VariableDeclarator') {
		return null;
	}
	if (
		declarator.parent.kind !== 'const' &&
		// `export let` is a prop.
		(declarator.parent.parent.type === 'ExportNamedDeclaration' ||
			variable.references.some(
				(reference) =>
					(reference.isWrite() && !reference.init) ||
					reference.identifier.parent?.type === 'ExportSpecifier'
			))
	) {
		return null;
	}
	return declarator.init;
}
