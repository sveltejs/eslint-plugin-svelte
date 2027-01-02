import type { ASTNode, RuleContext, SourceCode } from '../types.js';
import type { TSESTree } from '@typescript-eslint/types';
import type { Scope, Variable } from '@typescript-eslint/scope-manager';
import type { AST as SvAST } from 'svelte-eslint-parser';
import * as eslintUtils from '@eslint-community/eslint-utils';
import { voidElements, svgElements, mathmlElements } from './element-types.js';

/**
 * Checks whether or not the tokens of two given nodes are same.
 * @param left A node 1 to compare.
 * @param right A node 2 to compare.
 * @param sourceCode The ESLint source code object.
 * @returns  the source code for the given node.
 */
export function equalTokens(left: ASTNode, right: ASTNode, sourceCode: SourceCode): boolean {
	const tokensL = sourceCode.getTokens(left);
	const tokensR = sourceCode.getTokens(right);

	if (tokensL.length !== tokensR.length) {
		return false;
	}
	for (let i = 0; i < tokensL.length; ++i) {
		if (tokensL[i].type !== tokensR[i].type || tokensL[i].value !== tokensR[i].value) {
			return false;
		}
	}

	return true;
}

/**
 * Get the value of a given node if it's a literal or a template literal.
 */
export function getStringIfConstant(
	node: TSESTree.Expression | TSESTree.PrivateIdentifier
): string | null {
	if (node.type === 'Literal') {
		if (typeof node.value === 'string') return node.value;
	} else if (node.type === 'TemplateLiteral') {
		let str = '';
		const quasis = [...node.quasis];
		const expressions = [...node.expressions];
		let quasi: TSESTree.TemplateElement | undefined, expr: TSESTree.Expression | undefined;
		while ((quasi = quasis.shift())) {
			str += quasi.value.cooked;
			expr = expressions.shift();
			if (expr) {
				const exprStr = getStringIfConstant(expr);
				if (exprStr == null) {
					return null;
				}
				str += exprStr;
			}
		}
		return str;
	} else if (node.type === 'BinaryExpression') {
		if (node.operator === '+') {
			const left = getStringIfConstant(node.left);
			if (left == null) {
				return null;
			}
			const right = getStringIfConstant(node.right);
			if (right == null) {
				return null;
			}
			return left + right;
		}
	}
	return null;
}

/**
 * Check if it need parentheses.
 */
export function needParentheses(node: TSESTree.Expression, kind: 'not' | 'logical'): boolean {
	if (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'AssignmentExpression' ||
		node.type === 'BinaryExpression' ||
		node.type === 'ConditionalExpression' ||
		node.type === 'LogicalExpression' ||
		node.type === 'SequenceExpression' ||
		node.type === 'UnaryExpression' ||
		node.type === 'UpdateExpression'
	)
		return true;
	if (kind === 'logical') {
		return node.type === 'FunctionExpression';
	}
	return false;
}

/** Checks whether the given node is the html element node or <svelte:element> node. */
export function isHTMLElementLike(
	node: SvAST.SvelteElement | SvAST.SvelteScriptElement | SvAST.SvelteStyleElement
): node is
	| SvAST.SvelteHTMLElement
	| (SvAST.SvelteSpecialElement & {
			name: SvAST.SvelteName & { name: 'svelte:element' };
	  }) {
	if (node.type !== 'SvelteElement') {
		return false;
	}

	switch (node.kind) {
		case 'html':
			return true;
		case 'special':
			return node.name.name === 'svelte:element';
		default:
			return false;
	}
}

/**
 * Find the attribute from the given element node
 */
export function findAttribute<N extends string>(
	node:
		| SvAST.SvelteElement
		| SvAST.SvelteScriptElement
		| SvAST.SvelteStyleElement
		| SvAST.SvelteStartTag,
	name: N
):
	| (SvAST.SvelteAttribute & {
			key: SvAST.SvelteAttribute['key'] & { name: N };
	  })
	| null {
	const startTag = node.type === 'SvelteStartTag' ? node : node.startTag;
	for (const attr of startTag.attributes) {
		if (attr.type === 'SvelteAttribute') {
			if (attr.key.name === name) {
				return attr as never;
			}
		}
	}
	return null;
}
/**
 * Checks whether the given script element is the module script.
 * e.g. <script module>, <script context="module">
 */
export function isModuleScript(node: SvAST.SvelteScriptElement): boolean {
	if (findAttribute(node, 'module')) {
		return true;
	}
	const contextAttr = findAttribute(node, 'context');
	const contextValue = contextAttr?.value.length === 1 && contextAttr.value[0];
	return Boolean(
		contextValue && contextValue.type === 'SvelteLiteral' && contextValue.value === 'module'
	);
}
/**
 * Find the shorthand attribute from the given element node
 */
export function findShorthandAttribute<N extends string>(
	node:
		| SvAST.SvelteElement
		| SvAST.SvelteScriptElement
		| SvAST.SvelteStyleElement
		| SvAST.SvelteStartTag,
	name: N
):
	| (SvAST.SvelteShorthandAttribute & {
			key: SvAST.SvelteShorthandAttribute['key'] & { name: N };
	  })
	| null {
	const startTag = node.type === 'SvelteStartTag' ? node : node.startTag;
	for (const attr of startTag.attributes) {
		if (attr.type === 'SvelteShorthandAttribute') {
			if (attr.key.name === name) {
				return attr as never;
			}
		}
	}
	return null;
}

/**
 * Find the bind directive from the given element node
 */
export function findBindDirective<N extends string>(
	node:
		| SvAST.SvelteElement
		| SvAST.SvelteScriptElement
		| SvAST.SvelteStyleElement
		| SvAST.SvelteStartTag,
	name: N
):
	| (SvAST.SvelteBindingDirective & {
			key: SvAST.SvelteDirectiveKey & {
				name: SvAST.SvelteDirectiveKey['name'] & { name: N };
			};
	  })
	| null {
	const startTag = node.type === 'SvelteStartTag' ? node : node.startTag;
	for (const attr of startTag.attributes) {
		if (attr.type === 'SvelteDirective') {
			if (attr.kind === 'Binding' && attr.key.name.name === name) {
				return attr as never;
			}
		}
	}
	return null;
}

/**
 * Get the static attribute value from given attribute
 */
export function getStaticAttributeValue(node: SvAST.SvelteAttribute): string | null {
	let str = '';
	for (const value of node.value) {
		if (value.type === 'SvelteLiteral') {
			str += value.value;
		} else {
			return null;
		}
	}
	return str;
}
/**
 * Get the static attribute value from given attribute
 */
export function getLangValue(
	node: SvAST.SvelteScriptElement | SvAST.SvelteStyleElement
): string | null {
	const langAttr = findAttribute(node, 'lang');
	return langAttr && getStaticAttributeValue(langAttr);
}

/**
 * Find the variable of a given name.
 */
export function findVariable(context: RuleContext, node: TSESTree.Identifier): Variable | null {
	const initialScope = getInnermostScope(getScope(context, node), node);
	// Pass the name instead of the node, because the node makes it search for the innermost scope again.
	const variable = eslintUtils.findVariable(initialScope, node.name);
	if (variable) {
		return variable;
	}
	if (!node.name.startsWith('$')) {
		return variable;
	}
	// Remove the $ and search for the variable again, as it may be a store access variable.
	return eslintUtils.findVariable(initialScope, node.name.slice(1));
}

/**
 * The source text divided at the borders of child scopes.
 * `scopes[i]` is the child scope for the locations from `starts[i]` to `starts[i + 1]`.
 */
type ChildScopeIndex = { starts: number[]; scopes: (Scope | undefined)[] };

/** The value is null if the child scopes can't be indexed. */
const childScopeIndexes = new WeakMap<Scope, ChildScopeIndex | null>();

/**
 * Child scopes can be nested, e.g. the scope of `{:else}` is next to the scope of `{#if}`.
 * In that case, the first one in `childScopes` is used.
 */
function createChildScopeIndex({ childScopes }: Scope): ChildScopeIndex | null {
	const starts: number[] = [];
	const scopes: (Scope | undefined)[] = [];
	const stack: { end: number; order: number }[] = [];

	function closeUntil(location: number) {
		while (stack.length && stack[stack.length - 1].end <= location) {
			starts.push(stack.pop()!.end);
			scopes.push(stack.length ? childScopes[stack[stack.length - 1].order] : undefined);
		}
	}

	const sorted = childScopes
		.map(({ block: { range } }, order) => ({ start: range[0], end: range[1], order }))
		.sort((a, b) => a.start - b.start || b.end - a.end);
	for (const { start, end, order } of sorted) {
		closeUntil(start);
		const outer = stack.length ? stack[stack.length - 1] : null;
		if (outer && outer.end < end) {
			return null;
		}
		const first = outer ? Math.min(outer.order, order) : order;
		stack.push({ end, order: first });
		starts.push(start);
		scopes.push(childScopes[first]);
	}
	closeUntil(Infinity);
	return { starts, scopes };
}

/**
 * Finds the child scope that contains the given location.
 * The top-level scope of a large file has many child scopes, so it uses a binary search for them.
 */
function findChildScope(scope: Scope, location: number): Scope | undefined {
	let index: ChildScopeIndex | null | undefined = null;
	if (scope.childScopes.length > 8) {
		index = childScopeIndexes.get(scope);
		if (index === undefined) {
			index = createChildScopeIndex(scope);
			childScopeIndexes.set(scope, index);
		}
	}
	if (!index) {
		return scope.childScopes.find(
			({ block }) => block.range[0] <= location && location < block.range[1]
		);
	}
	const { starts, scopes } = index;
	let low = 0;
	let high = starts.length;
	while (low < high) {
		const mid = (low + high) >> 1;
		if (starts[mid] <= location) {
			low = mid + 1;
		} else {
			high = mid;
		}
	}
	return low > 0 ? scopes[low - 1] : undefined;
}

/**
 * Get the innermost scope which contains the start of the given node.
 */
function getInnermostScope(initialScope: Scope, node: TSESTree.Node): Scope {
	let scope = initialScope;
	let child: Scope | undefined;
	while ((child = findChildScope(scope, node.range[0]))) {
		scope = child;
	}
	return scope;
}

/**
 * Context for safely finding variables, avoiding infinite recursion.
 * This should be used when the caller function may be called recursively, instead of `findVariable()`.
 *
 * Create an instance of this class at the top of the call stack where you want to start searching for identifiers,
 * and then use it within the recursion.
 */
export class FindVariableContext {
	public readonly findVariable: (node: TSESTree.Identifier) => Variable | null;

	public readonly scopeFor: (node: TSESTree.Node) => Scope;

	public constructor(context: RuleContext) {
		const visited = new Set<TSESTree.Identifier>();
		this.findVariable = (node: TSESTree.Identifier) => {
			if (visited.has(node)) {
				return null;
			}
			visited.add(node);
			return findVariable(context, node);
		};
		this.scopeFor = (node: TSESTree.Node) => getScope(context, node);
	}
}

/**
 * Iterate the identifiers of a given pattern node.
 */
export function* iterateIdentifiers(
	node: TSESTree.DestructuringPattern
): Iterable<TSESTree.Identifier> {
	const buffer = [node];
	let pattern: TSESTree.DestructuringPattern | undefined;
	while ((pattern = buffer.shift())) {
		if (pattern.type === 'Identifier') {
			yield pattern;
		} else if (pattern.type === 'ArrayPattern') {
			for (const element of pattern.elements) {
				if (element) {
					buffer.push(element);
				}
			}
		} else if (pattern.type === 'ObjectPattern') {
			for (const property of pattern.properties) {
				if (property.type === 'Property') {
					buffer.push(property.value as TSESTree.DestructuringPattern);
				} else if (property.type === 'RestElement') {
					buffer.push(property);
				}
			}
		} else if (pattern.type === 'AssignmentPattern') {
			buffer.push(pattern.left);
		} else if (pattern.type === 'RestElement') {
			buffer.push(pattern.argument);
		} else if (pattern.type === 'MemberExpression') {
			// noop
		}
	}
}

/**
 * Gets the scope for the current node
 */
export function getScope(context: RuleContext, currentNode: TSESTree.Node): Scope {
	const scopeManager = context.sourceCode.scopeManager;

	let node: TSESTree.Node | null = currentNode;
	for (; node; node = node.parent || null) {
		const scope = scopeManager.acquire(node, false);

		if (scope) {
			if (scope.type === 'function-expression-name') {
				return scope.childScopes[0];
			}
			return scope;
		}
	}

	return scopeManager.scopes[0];
}

/** Get the parent node from the given node */
export function getParent(node: TSESTree.Node): TSESTree.Node | null {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ignore
	return (node as any).parent || null;
}

export type QuoteAndRange = {
	quote: 'unquoted' | 'double' | 'single';
	range: [number, number];
	firstToken: SvAST.Token | SvAST.Comment;
	lastToken: SvAST.Token | SvAST.Comment;
};
/** Get the quote and range from given attribute values */
export function getAttributeValueQuoteAndRange(
	attr:
		| SvAST.SvelteAttribute
		| SvAST.SvelteDirective
		| SvAST.SvelteStyleDirective
		| SvAST.SvelteSpecialDirective,
	sourceCode: SourceCode
): QuoteAndRange | null {
	const valueTokens = getAttributeValueRangeTokens(attr, sourceCode);
	if (valueTokens == null) {
		return null;
	}
	const { firstToken: valueFirstToken, lastToken: valueLastToken } = valueTokens;
	const eqToken = sourceCode.getTokenAfter(attr.key);
	if (!eqToken || eqToken.value !== '=' || valueFirstToken.range[0] < eqToken.range[1]) {
		// invalid
		return null;
	}
	const beforeTokens = sourceCode.getTokensBetween(eqToken, valueFirstToken);
	if (beforeTokens.length === 0) {
		return {
			quote: 'unquoted',
			range: [valueFirstToken.range[0], valueLastToken.range[1]],
			firstToken: valueFirstToken,
			lastToken: valueLastToken
		};
	} else if (
		beforeTokens.length > 1 ||
		(beforeTokens[0].value !== '"' && beforeTokens[0].value !== "'")
	) {
		// invalid
		return null;
	}
	const beforeToken = beforeTokens[0];
	const afterToken = sourceCode.getTokenAfter(valueLastToken);
	if (!afterToken || afterToken.value !== beforeToken.value) {
		// invalid
		return null;
	}

	return {
		quote: beforeToken.value === '"' ? 'double' : 'single',
		range: [beforeToken.range[0], afterToken.range[1]],
		firstToken: beforeToken,
		lastToken: afterToken
	};
}
export function getMustacheTokens(
	node:
		| SvAST.SvelteMustacheTag
		| SvAST.SvelteShorthandAttribute
		| SvAST.SvelteSpreadAttribute
		| SvAST.SvelteDebugTag
		| SvAST.SvelteDeclarationTag
		| SvAST.SvelteRenderTag,
	sourceCode: SourceCode
): {
	openToken: SvAST.Token;
	closeToken: SvAST.Token;
};
export function getMustacheTokens(
	node:
		| SvAST.SvelteDirective
		| SvAST.SvelteSpecialDirective
		| SvAST.SvelteMustacheTag
		| SvAST.SvelteShorthandAttribute
		| SvAST.SvelteSpreadAttribute
		| SvAST.SvelteDebugTag
		| SvAST.SvelteDeclarationTag
		| SvAST.SvelteRenderTag,
	sourceCode: SourceCode
): {
	openToken: SvAST.Token;
	closeToken: SvAST.Token;
} | null;
/** Get the mustache tokens from given node */
export function getMustacheTokens(
	node:
		| SvAST.SvelteDirective
		| SvAST.SvelteSpecialDirective
		| SvAST.SvelteMustacheTag
		| SvAST.SvelteShorthandAttribute
		| SvAST.SvelteSpreadAttribute
		| SvAST.SvelteDebugTag
		| SvAST.SvelteDeclarationTag
		| SvAST.SvelteRenderTag,
	sourceCode: SourceCode
): {
	openToken: SvAST.Token;
	closeToken: SvAST.Token;
} | null {
	if (isWrappedInBraces(node)) {
		const openToken = sourceCode.getFirstToken(node);
		const closeToken = sourceCode.getLastToken(node);
		return {
			openToken,
			closeToken
		};
	}
	if (node.expression == null) {
		return null;
	}
	if (
		node.key.range[0] <= node.expression.range[0] &&
		node.expression.range[1] <= node.key.range[1]
	) {
		// shorthand
		return null;
	}
	let openToken = sourceCode.getTokenBefore(node.expression);
	let closeToken = sourceCode.getTokenAfter(node.expression);
	while (
		openToken &&
		closeToken &&
		eslintUtils.isOpeningParenToken(openToken) &&
		eslintUtils.isClosingParenToken(closeToken)
	) {
		openToken = sourceCode.getTokenBefore(openToken);
		closeToken = sourceCode.getTokenAfter(closeToken);
	}
	if (
		!openToken ||
		!closeToken ||
		eslintUtils.isNotOpeningBraceToken(openToken) ||
		eslintUtils.isNotClosingBraceToken(closeToken)
	) {
		return null;
	}
	return {
		openToken,
		closeToken
	};
}

function isWrappedInBraces(
	node:
		| SvAST.SvelteDirective
		| SvAST.SvelteSpecialDirective
		| SvAST.SvelteMustacheTag
		| SvAST.SvelteShorthandAttribute
		| SvAST.SvelteSpreadAttribute
		| SvAST.SvelteDebugTag
		| SvAST.SvelteDeclarationTag
		| SvAST.SvelteRenderTag
): node is
	| SvAST.SvelteMustacheTag
	| SvAST.SvelteShorthandAttribute
	| SvAST.SvelteSpreadAttribute
	| SvAST.SvelteDebugTag
	| SvAST.SvelteDeclarationTag
	| SvAST.SvelteRenderTag {
	return (
		node.type === 'SvelteMustacheTag' ||
		node.type === 'SvelteShorthandAttribute' ||
		node.type === 'SvelteSpreadAttribute' ||
		node.type === 'SvelteDebugTag' ||
		node.type === 'SvelteDeclarationTag' ||
		node.type === 'SvelteRenderTag'
	);
}

/** Get attribute key text */
export function getAttributeKeyText(
	node:
		| SvAST.SvelteAttribute
		| SvAST.SvelteShorthandAttribute
		| SvAST.SvelteStyleDirective
		| SvAST.SvelteDirective
		| SvAST.SvelteSpecialDirective
		| SvAST.SvelteGenericsDirective
		| SvAST.SvelteAttachTag,
	context: RuleContext
): string {
	switch (node.type) {
		case 'SvelteAttribute':
		case 'SvelteShorthandAttribute':
		case 'SvelteGenericsDirective':
			return node.key.name;
		case 'SvelteStyleDirective':
			return `style:${node.key.name.name}`;
		case 'SvelteSpecialDirective':
			return node.kind;
		case 'SvelteDirective': {
			const dir = getDirectiveName(node);
			return `${dir}:${getSimpleNameFromNode(node.key.name, context)}${
				node.key.modifiers.length ? `|${node.key.modifiers.join('|')}` : ''
			}`;
		}
		case 'SvelteAttachTag':
			return '@attach';
		default:
			throw new Error(
				`Unknown node type: ${
					// eslint-disable-next-line @typescript-eslint/no-explicit-any -- error
					(node as any).type
				}`
			);
	}
}

/** Get directive name */
export function getDirectiveName(node: SvAST.SvelteDirective): string {
	switch (node.kind) {
		case 'Action':
			return 'use';
		case 'Animation':
			return 'animate';
		case 'Binding':
			return 'bind';
		case 'Class':
			return 'class';
		case 'EventHandler':
			return 'on';
		case 'Let':
			return 'let';
		case 'Transition':
			return node.intro && node.outro ? 'transition' : node.intro ? 'in' : 'out';
		case 'Ref':
			return 'ref';
		default:
			throw new Error('Unknown directive kind');
	}
}

/** Get the value tokens from given attribute */
function getAttributeValueRangeTokens(
	attr:
		| SvAST.SvelteAttribute
		| SvAST.SvelteDirective
		| SvAST.SvelteStyleDirective
		| SvAST.SvelteSpecialDirective,
	sourceCode: SourceCode
) {
	if (attr.type === 'SvelteAttribute' || attr.type === 'SvelteStyleDirective') {
		if (!attr.value.length) {
			return null;
		}
		const first = attr.value[0];
		const last = attr.value[attr.value.length - 1];
		return {
			firstToken: sourceCode.getFirstToken(first),
			lastToken: sourceCode.getLastToken(last)
		};
	}
	const tokens = getMustacheTokens(attr, sourceCode);
	if (!tokens) {
		return null;
	}
	return {
		firstToken: tokens.openToken,
		lastToken: tokens.closeToken
	};
}

/**
 * Extract all class names used in a HTML element attribute.
 */
export function findClassesInAttribute(
	attribute:
		| SvAST.SvelteAttribute
		| SvAST.SvelteShorthandAttribute
		| SvAST.SvelteSpreadAttribute
		| SvAST.SvelteDirective
		| SvAST.SvelteStyleDirective
		| SvAST.SvelteSpecialDirective
		| SvAST.SvelteGenericsDirective
		| SvAST.SvelteAttachTag
): string[] {
	if (attribute.type === 'SvelteAttribute' && attribute.key.name === 'class') {
		return attribute.value.flatMap((value) =>
			value.type === 'SvelteLiteral' ? value.value.trim().split(/\s+/u) : []
		);
	}
	if (attribute.type === 'SvelteDirective' && attribute.kind === 'Class') {
		return [attribute.key.name.name];
	}
	return [];
}

/**
 * Returns name of SvelteElement
 */
export function getNodeName(node: SvAST.SvelteElement): string {
	return getSimpleNameFromNode(node.name);
}

/**
 * Returns true if element is known void element
 * {@link https://developer.mozilla.org/en-US/docs/Glossary/Empty_element}
 */
export function isVoidHtmlElement(node: SvAST.SvelteElement): boolean {
	return voidElements.includes(getNodeName(node));
}

/**
 * Returns true if element is known foreign (SVG or MathML) element
 */
export function isForeignElement(node: SvAST.SvelteElement): boolean {
	return svgElements.includes(getNodeName(node)) || mathmlElements.includes(getNodeName(node));
}

export function isSvgElement(node: SvAST.SvelteElement): boolean {
	return svgElements.includes(getNodeName(node));
}

export function isMathMLElement(node: SvAST.SvelteElement): boolean {
	return mathmlElements.includes(getNodeName(node));
}

function getSimpleNameFromNode(
	node: SvAST.SvelteName | SvAST.SvelteMemberExpressionName | TSESTree.Identifier,
	context?: RuleContext
): string;
function getSimpleNameFromNode(
	node:
		| SvAST.SvelteName
		| SvAST.SvelteMemberExpressionName
		| TSESTree.PrivateIdentifier
		| TSESTree.Expression,
	context: RuleContext
): string;
/** Get simple name from give node */
function getSimpleNameFromNode(
	node:
		| SvAST.SvelteName
		| SvAST.SvelteMemberExpressionName
		| TSESTree.PrivateIdentifier
		| TSESTree.Expression,
	context: RuleContext | undefined
): string {
	if (node.type === 'Identifier' || node.type === 'SvelteName') {
		return node.name;
	}
	if (
		node.type === 'SvelteMemberExpressionName' ||
		(node.type === 'MemberExpression' && !node.computed)
	) {
		return `${getSimpleNameFromNode(node.object, context!)}.${getSimpleNameFromNode(
			node.property,
			context!
		)}`;
	}

	// No nodes other than those listed above are currently expected to be used in names.

	if (!context) {
		throw new Error('Rule context is required');
	}

	return context.sourceCode.getText(node);
}

/**
 * Finds the variable for a given name in the specified node's scope.
 * Also determines if the replacement name is already in use.
 *
 * If the `name` is set to null, this assumes you're adding a new variable
 * and reports if it is already in use.
 */
export function findVariableForReplacement(
	context: RuleContext,
	node: TSESTree.Node,
	name: string | null,
	replacementName: string
): { hasConflict: boolean; variable: Variable | null } {
	const scope = getScope(context, node);
	let variable: Variable | null = null;

	for (const ref of scope.references) {
		if (ref.identifier.name === replacementName) {
			return { hasConflict: true, variable: null };
		}
	}

	for (const v of scope.variables) {
		if (v.name === replacementName) {
			return { hasConflict: true, variable: null };
		}
		if (v.name === name) {
			variable = v;
		}
	}

	return { hasConflict: false, variable };
}

/**
 * Check if one node is contained withing the subtree of another node.
 */
export function isIn(needle: TSESTree.Node, haystack: TSESTree.Node): boolean {
	if (needle === haystack) {
		return true;
	}
	if (needle.parent == null) {
		return false;
	}
	return isIn(needle.parent, haystack);
}
