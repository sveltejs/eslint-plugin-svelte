import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type { RuleContext } from '../types.js';
import { FindVariableContext } from './ast-utils.js';

interface Part {
	// null if the text is not known.
	text: string | null;
	// Whether the text is written directly in the attribute, not in an expression.
	inAttribute: boolean;
}

export interface AttributeNames {
	/** Names that are fully known. */
	exact: { name: string; inAttribute: boolean }[];
	/** Names of which only the start or the end is known. */
	partial: { prefix: string; suffix: string }[];
	/** Whether the attribute may also contain any other name. */
	hasUnknown: boolean;
}

/**
 * Extracts the names in a `class` or `id` attribute.
 * Text and expressions that touch each other are parts of the same name.
 */
export function extractAttributeNames(
	context: RuleContext,
	attribute: AST.SvelteAttribute
): AttributeNames {
	const result: AttributeNames = { exact: [], partial: [], hasUnknown: false };
	const parts: Part[] = [];
	const isId = attribute.key.name === 'id';
	for (const value of attribute.value) {
		if (value.type === 'SvelteLiteral') {
			parts.push({ text: value.value, inAttribute: true });
			continue;
		}
		const { texts, maySeparate } = extractTexts(
			{ variables: new FindVariableContext(context), resolved: new Map() },
			value.expression
		);
		const visible = texts.filter((text) => text === null || text.trim() !== '');
		if (
			!isId &&
			(maySeparate ||
				(visible.length > 0 && visible[0] === null && visible[visible.length - 1] === null))
		) {
			// The expression may contain several names.
			result.hasUnknown = true;
		}
		parts.push(...texts.map((text) => ({ text, inAttribute: false })));
	}

	// An ID is always a single name.
	for (const name of isId ? [parts] : splitByWhitespace(parts)) {
		const texts = name.map((part) => part.text);
		const firstUnknown = texts.indexOf(null);
		if (firstUnknown === -1) {
			if (texts.join('') !== '') {
				result.exact.push({
					name: texts.join(''),
					inAttribute: name.some((part) => part.inAttribute)
				});
			}
			continue;
		}
		const prefix = texts.slice(0, firstUnknown).join('');
		const suffix = texts.slice(texts.lastIndexOf(null) + 1).join('');
		if (prefix === '' && suffix === '') {
			result.hasUnknown = true;
		} else {
			result.partial.push({ prefix, suffix });
		}
	}
	return result;
}

function splitByWhitespace(parts: Part[]): Part[][] {
	const names: Part[][] = [[]];
	for (const { text, inAttribute } of parts) {
		if (text === null) {
			names[names.length - 1].push({ text, inAttribute });
			continue;
		}
		for (const [index, token] of text.split(/\s+/u).entries()) {
			if (index > 0) {
				names.push([]);
			}
			if (token !== '') {
				names[names.length - 1].push({ text: token, inAttribute });
			}
		}
	}
	return names;
}

interface Texts {
	/** Known texts and unknown parts (null), in order. */
	texts: (string | null)[];
	/** Whether an unknown part may contain whitespace, as in `active ? ' on' : ''`. */
	maySeparate: boolean;
}

interface ExtractContext {
	variables: FindVariableContext;
	/** Results by identifier, as FindVariableContext finds the variable of each identifier only once. */
	resolved: Map<TSESTree.Identifier, Texts>;
}

const UNKNOWN: Texts = { texts: [null], maySeparate: false };

/**
 * Splits the value of the expression into known texts and unknown parts.
 */
function extractTexts(context: ExtractContext, expression: TSESTree.Node): Texts {
	function extract(node: TSESTree.Node): Texts {
		return extractTexts(context, node);
	}

	switch (expression.type) {
		case 'Literal':
			return typeof expression.value === 'string'
				? { texts: [expression.value], maySeparate: false }
				: UNKNOWN;
		case 'TemplateLiteral':
			return concat(
				expression.quasis.flatMap((quasi, index) => [
					{ texts: quasi.value.cooked === '' ? [] : [quasi.value.cooked], maySeparate: false },
					...expression.expressions.slice(index, index + 1).map(extract)
				])
			);
		case 'BinaryExpression':
			return expression.operator === '+'
				? concat([extract(expression.left), extract(expression.right)])
				: UNKNOWN;
		case 'ConditionalExpression':
			return either(extract(expression.consequent), extract(expression.alternate));
		case 'LogicalExpression':
			return either(extract(expression.left), extract(expression.right));
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
			return extract(expression.expression);
		case 'Identifier': {
			const resolved = context.resolved.get(expression);
			if (resolved !== undefined) {
				return resolved;
			}
			const variable = context.variables.findVariable(expression);
			const init = variable === null ? null : findConstantInit(variable);
			const result = init === null ? UNKNOWN : extract(init);
			context.resolved.set(expression, result);
			return result;
		}
		default:
			return UNKNOWN;
	}
}

function concat(parts: Texts[]): Texts {
	return {
		texts: parts.flatMap((part) => part.texts),
		maySeparate: parts.some((part) => part.maySeparate)
	};
}

/**
 * Returns an unknown part, with whitespace on the sides where both values always have it.
 */
function either(...values: [Texts, Texts]): Texts {
	return {
		texts: [
			...(values.every(({ texts }) => /^\s/u.test(texts[0] ?? '')) ? [' '] : []),
			null,
			...(values.every(({ texts }) => /\s$/u.test(texts[texts.length - 1] ?? '')) ? [' '] : [])
		],
		maySeparate: values.some(
			({ texts, maySeparate }) => maySeparate || texts.some((text) => /\s/u.test(text ?? ''))
		)
	};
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
	const { init } = declarator;
	if (
		init?.type === 'CallExpression' &&
		init.callee.type === 'Identifier' &&
		(init.callee.name === '$derived' || init.callee.name === '$state') &&
		init.arguments.length === 1 &&
		init.arguments[0].type !== 'SpreadElement'
	) {
		return init.arguments[0];
	}
	return init;
}
