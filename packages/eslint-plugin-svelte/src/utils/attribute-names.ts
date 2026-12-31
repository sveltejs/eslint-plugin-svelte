import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type { RuleContext } from '../types.js';
import { FindVariableContext } from './ast-utils.js';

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

const UNKNOWN: Unknown = { type: 'unknown' };
/** Text of every falsy value. The text depends on where the value is used. */
const FALSY: Choice = {
	type: 'choice',
	values: ['', 'false', 'null', 'undefined', '0', 'NaN'].map((text) => [toText(text)])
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
				return expression.raw === 'null' || expression.value === false ? [FALSY] : [UNKNOWN];
			case 'TemplateLiteral':
				return expression.quasis.flatMap((quasi, index) => [
					toText(quasi.value.cooked),
					...expression.expressions.slice(index, index + 1).flatMap((node) => this.extract(node))
				]);
			case 'BinaryExpression':
				return expression.operator === '+'
					? [...this.extract(expression.left), ...this.extract(expression.right)]
					: [UNKNOWN];
			case 'ConditionalExpression':
				return [
					{
						type: 'choice',
						values: [this.extract(expression.consequent), this.extract(expression.alternate)]
					}
				];
			case 'LogicalExpression':
				return [
					{
						type: 'choice',
						values: [
							// The left side of `&&` is used only when it is falsy.
							expression.operator === '&&' ? [FALSY] : this.extract(expression.left),
							this.extract(expression.right)
						]
					}
				];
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
			return [FALSY];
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
	attribute: AST.SvelteAttribute
): AttributeNames {
	// An ID is always a single name.
	const isId = attribute.key.name === 'id';
	const result: AttributeNames = { exact: [], conditional: [], partial: [], hasUnknown: false };
	const parts: Part[] = [];
	for (const value of attribute.value) {
		if (value.type === 'SvelteLiteral') {
			parts.push(toText(value.value, true));
			continue;
		}
		const extractor = new PartsExtractor(context);
		const expressionParts = extractor.extract(value.expression);
		if (!isId && (extractor.mayBeAnyList || mayBeUnknown(expressionParts))) {
			result.hasUnknown = true;
		}
		parts.push(...expressionParts);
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
		for (const [index, names] of namesByCombination.entries()) {
			for (const { name, prefix, suffix, inAttribute } of names) {
				if (name === null) {
					if (prefix === '' && suffix === '') {
						result.hasUnknown = true;
					} else {
						result.partial.push({ prefix, suffix });
					}
				} else if (
					!namesByCombination.every((others) => others.some((other) => other.name === name))
				) {
					result.conditional.push(name);
				} else if (index === 0) {
					result.exact.push({ name, inAttribute });
				}
			}
		}
	}
	return result;
}

function toText(text: string, inAttribute = false): Text {
	return { type: 'text', text, inAttribute };
}

function toName(parts: (Text | Unknown)[]): {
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
 * Checks whether the value may start and end with an unknown part, so nothing is known about its names.
 */
function mayBeUnknown(parts: Part[]): boolean {
	const visible = parts.filter((part) => part.type !== 'text' || part.text.trim() !== '');
	return (
		visible.length > 0 &&
		[visible[0], visible[visible.length - 1]].every(
			(part) =>
				part.type === 'unknown' || (part.type === 'choice' && part.values.some(mayBeUnknown))
		)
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
function combine(parts: Part[]): (Text | Unknown)[][] | null {
	let combinations: (Text | Unknown)[][] = [[]];
	for (const part of parts) {
		let values: (Text | Unknown)[][] = [];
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
