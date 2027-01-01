import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { isClosingBraceToken, isOpeningBraceToken } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import { equalTokens, findAttribute } from '../utils/ast-utils.js';
import { getSvelteVersion } from '../utils/svelte-context.js';
import type { RuleContext, SourceCode } from '../types.js';

type LengthCheck = {
	/** The expression whose `length` is checked. e.g. `items` in `items.length > 0` */
	object: TSESTree.Expression;
	/** Whether the condition is true when `object` is not empty. */
	nonEmpty: boolean;
	/** Whether `length` is read through optional chaining. e.g. `items?.length` */
	optional: boolean;
	/**
	 * Whether the condition gives the same result for an `undefined` length as for an empty `object`.
	 * e.g. `items?.length > 0` does, but `items?.length !== 0` does not.
	 */
	nullishSafe: boolean;
};

const NON_EMPTY_COMPARISONS: Partial<Record<TSESTree.BinaryExpression['operator'], number>> = {
	'>': 0,
	'>=': 1,
	'!==': 0,
	'!=': 0
};
const EMPTY_COMPARISONS: Partial<Record<TSESTree.BinaryExpression['operator'], number>> = {
	'===': 0,
	'==': 0,
	'<': 1,
	'<=': 0
};
const FLIPPED_OPERATORS: Partial<
	Record<TSESTree.BinaryExpression['operator'], TSESTree.BinaryExpression['operator']>
> = {
	'>': '<',
	'>=': '<=',
	'<': '>',
	'<=': '>=',
	'===': '===',
	'==': '==',
	'!==': '!==',
	'!=': '!='
};
// The whitespace that Svelte trims from the start and end of a block's content.
const FORMATTING_WHITESPACE = /^[\t\n\r ]*$/u;

/**
 * Get the object of the given `length` property access.
 * e.g. `items` for `items.length` and `items?.length`
 */
function getLengthObject(
	node: TSESTree.Node
): { object: TSESTree.Expression; optional: boolean } | null {
	let optional = false;
	let target = node;
	if (target.type === 'ChainExpression') {
		optional = true;
		target = target.expression;
	}
	if (
		target.type !== 'MemberExpression' ||
		target.computed ||
		target.property.type !== 'Identifier' ||
		target.property.name !== 'length'
	) {
		return null;
	}
	return { object: target.object, optional };
}

/**
 * Get the length check of the given condition.
 * e.g. `items.length`, `!items.length`, `items.length > 0` and `items.length === 0`
 */
function getLengthCheck(node: TSESTree.Expression): LengthCheck | null {
	if (node.type === 'UnaryExpression' && node.operator === '!') {
		const check = getLengthCheck(node.argument);
		return check && { ...check, nonEmpty: !check.nonEmpty };
	}
	if (node.type === 'BinaryExpression') {
		// Normalize `0 < items.length` to `items.length > 0`.
		const left = getLengthObject(node.left);
		const length = left ?? getLengthObject(node.right);
		const other = left ? node.right : node.left;
		const operator = left ? node.operator : FLIPPED_OPERATORS[node.operator];
		if (!length || !operator || other.type !== 'Literal' || typeof other.value !== 'number') {
			return null;
		}
		if (NON_EMPTY_COMPARISONS[operator] === other.value) {
			// `undefined > 0` and `undefined >= 1` are false, the same as for an empty array.
			const nullishSafe = operator === '>' || operator === '>=';
			return { ...length, nonEmpty: true, nullishSafe };
		}
		if (EMPTY_COMPARISONS[operator] === other.value) {
			return { ...length, nonEmpty: false, nullishSafe: false };
		}
		return null;
	}
	const length = getLengthObject(node);
	return length && { ...length, nonEmpty: true, nullishSafe: true };
}

/**
 * Get the range of the content of the `{#if}` branch.
 * e.g. ` A ` in `{#if a} A {:else} B {/if}`
 */
function getConsequentRange(
	node: AST.SvelteIfBlock,
	elseBlock: AST.SvelteElseBlockAlone,
	sourceCode: SourceCode
): AST.Range {
	const openBlockClosingToken = sourceCode.getTokenAfter(node.expression, {
		includeComments: false,
		filter: isClosingBraceToken
	})!;
	return [openBlockClosingToken.range[1], elseBlock.range[0]];
}

/**
 * Get the range of the content of the `{:else}` branch.
 * e.g. ` B ` in `{#if a} A {:else} B {/if}`
 */
function getAlternateRange(
	node: AST.SvelteIfBlock,
	elseBlock: AST.SvelteElseBlockAlone,
	sourceCode: SourceCode
): AST.Range {
	const elseClosingToken = sourceCode.getTokenAfter(sourceCode.getFirstToken(elseBlock), {
		includeComments: false,
		filter: isClosingBraceToken
	})!;
	const closeBlockOpeningToken = sourceCode.getTokenBefore(sourceCode.getLastToken(node), {
		includeComments: false,
		filter: isOpeningBraceToken
	})!;
	return [elseClosingToken.range[1], closeBlockOpeningToken.range[0]];
}

/**
 * Get the `{#each}` block if it is the only non-whitespace child.
 */
function getOnlyEachBlock(
	children: AST.SvelteElseBlockAlone['children']
): AST.SvelteEachBlock | null {
	let eachBlock: AST.SvelteEachBlock | null = null;
	for (const child of children) {
		if (child.type === 'SvelteText' && !child.value.trim()) {
			continue;
		}
		if (child.type !== 'SvelteEachBlock' || eachBlock) {
			return null;
		}
		eachBlock = child;
	}
	return eachBlock;
}

/**
 * Check whether the given node is surrounded only by whitespace within the given range.
 * The parser drops text such as `&nbsp;` next to the node because `trim()` removes it,
 * but Svelte only trims spaces, tabs and line breaks, so this checks the source text.
 * When Svelte keeps the whitespace, nothing may surround the node.
 */
function isOnlyWhitespaceAround(
	node: AST.SvelteEachBlock,
	[start, end]: AST.Range,
	keepsWhitespace: boolean,
	sourceCode: SourceCode
): boolean {
	const before = sourceCode.text.slice(start, node.range[0]);
	const after = sourceCode.text.slice(node.range[1], end);
	if (keepsWhitespace) {
		return !before && !after;
	}
	return FORMATTING_WHITESPACE.test(before) && FORMATTING_WHITESPACE.test(after);
}

/**
 * Check whether the given node is inside a `<pre>` element, where Svelte preserves whitespace.
 */
function isInPre(node: AST.SvelteIfBlock): boolean {
	let ancestor: AST.SvelteNode | null = node.parent;
	while (ancestor) {
		if (
			ancestor.type === 'SvelteElement' &&
			ancestor.kind === 'html' &&
			ancestor.name.name === 'pre'
		) {
			return true;
		}
		ancestor = ancestor.parent as AST.SvelteNode | null;
	}
	return false;
}

/**
 * Get the `preserveWhitespace` option.
 * `<svelte:options preserveWhitespace>` overrides the option of the Svelte config.
 */
function getPreserveWhitespaceOption(context: RuleContext): boolean {
	for (const node of context.sourceCode.ast.body) {
		if (
			node.type !== 'SvelteElement' ||
			node.kind !== 'special' ||
			node.name.name !== 'svelte:options'
		) {
			continue;
		}
		const attribute = findAttribute(node, 'preserveWhitespace');
		if (attribute) {
			return !isFalse(attribute);
		}
	}
	return Boolean(
		context.sourceCode.parserServices.svelteParseContext?.svelteConfig?.compilerOptions
			?.preserveWhitespace
	);
}

/** Checks for `preserveWhitespace={false}`. */
function isFalse(attribute: AST.SvelteAttribute): boolean {
	const [value] = attribute.value;
	return (
		value?.type === 'SvelteMustacheTag' &&
		value.expression.type === 'Literal' &&
		value.expression.value === false
	);
}

export default createRule('prefer-each-else', {
	meta: {
		docs: {
			description:
				'require `{:else}` blocks in `{#each}` blocks instead of checking the length in `{#if}` blocks',
			category: 'Stylistic Issues',
			recommended: false,
			conflictWithPrettier: false
		},
		schema: [],
		messages: {
			unexpected:
				'Use an `{:else}` block in the `{#each}` block instead of checking its length in an `{#if}` block.'
		},
		type: 'suggestion'
	},
	create(context) {
		const sourceCode = context.sourceCode;
		// Svelte 5 treats a nullish value in `{#each}` as an empty array,
		// while older versions throw an error.
		const allowsNullishEach = getSvelteVersion() === '5';
		const preserveWhitespace = getPreserveWhitespaceOption(context);

		return {
			SvelteIfBlock(node) {
				if (!node.else || node.else.elseif) {
					return;
				}
				const check = getLengthCheck(node.expression);
				if (!check || (check.optional && !(check.nullishSafe && allowsNullishEach))) {
					return;
				}
				const eachBlock = getOnlyEachBlock(check.nonEmpty ? node.children : node.else.children);
				if (!eachBlock || eachBlock.else) {
					return;
				}
				const branchRange = check.nonEmpty
					? getConsequentRange(node, node.else, sourceCode)
					: getAlternateRange(node, node.else, sourceCode);
				const keepsWhitespace = preserveWhitespace || isInPre(node);
				if (!isOnlyWhitespaceAround(eachBlock, branchRange, keepsWhitespace, sourceCode)) {
					return;
				}
				if (!equalTokens(check.object, eachBlock.expression, sourceCode)) {
					return;
				}
				context.report({
					node: node.expression,
					messageId: 'unexpected'
				});
			}
		};
	}
});
