import type { TSESTree } from '@typescript-eslint/types';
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
	for (const value of attribute.value) {
		if (value.type === 'SvelteLiteral') {
			parts.push({ text: value.value, inAttribute: true });
			continue;
		}
		const texts = extractTexts(new FindVariableContext(context), value.expression);
		const visible = texts.filter((text) => text === null || text.trim() !== '');
		if (visible.length > 0 && visible[0] === null && visible[visible.length - 1] === null) {
			// The expression may contain several names.
			result.hasUnknown = true;
		}
		parts.push(...texts.map((text) => ({ text, inAttribute: false })));
	}

	// An ID is always a single name.
	for (const name of attribute.key.name === 'id' ? [parts] : splitByWhitespace(parts)) {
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

/**
 * Splits the value of the expression into known texts and unknown parts (null).
 */
function extractTexts(context: FindVariableContext, expression: TSESTree.Node): (string | null)[] {
	switch (expression.type) {
		case 'Literal':
			return [typeof expression.value === 'string' ? expression.value : null];
		case 'TemplateLiteral':
			return expression.quasis
				.flatMap((quasi, index) => [
					quasi.value.cooked,
					...(index < expression.expressions.length
						? extractTexts(context, expression.expressions[index])
						: [])
				])
				.filter((text) => text !== '');
		case 'BinaryExpression':
			return expression.operator === '+'
				? [...extractTexts(context, expression.left), ...extractTexts(context, expression.right)]
				: [null];
		case 'ConditionalExpression': {
			const branches = [expression.consequent, expression.alternate].map((branch) =>
				extractTexts(context, branch)
			);
			// Only whether the value is always separated from the text around it matters here.
			return [
				...(branches.every((texts) => /^\s/u.test(texts[0] ?? '')) ? [' '] : []),
				null,
				...(branches.every((texts) => /\s$/u.test(texts[texts.length - 1] ?? '')) ? [' '] : [])
			];
		}
		case 'Identifier': {
			const init = findConstantInit(context, expression);
			return init === null ? [null] : extractTexts(context, init);
		}
		default:
			return [null];
	}
}

/**
 * Finds the initial value of a variable that never changes.
 */
function findConstantInit(
	context: FindVariableContext,
	node: TSESTree.Identifier
): TSESTree.Expression | null {
	const variable = context.findVariable(node);
	if (variable === null || variable.identifiers.length !== 1) {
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
