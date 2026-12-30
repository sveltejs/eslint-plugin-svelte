import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { getStaticValue } from '@eslint-community/eslint-utils';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findVariable,
	getScope,
	getStaticAttributeValue,
	getStringIfConstant
} from '../utils/ast-utils.js';

// The `class` attribute accepts objects and arrays since Svelte 5.16.0, and on custom elements since 5.16.3.
const shouldRun = semver.satisfies(SVELTE_VERSION, '>=5.16.3');

type Conversion = {
	fix: (fixer: Rule.RuleFixer) => IterableIterator<Rule.Fix>;
	messageId: 'useClassAttribute' | 'useClassAttributeWithDynamicClass';
};

export default createRule('no-class-directive', {
	meta: {
		docs: {
			description: 'disallow `class:` directives in favor of the `class` attribute',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			unexpected:
				'`class:` directives are deprecated. Use a `class` attribute with an object or array instead.',
			useClassAttribute: 'Use the `class` attribute.',
			useClassAttributeWithDynamicClass:
				'Use the `class` attribute. A class that is also in the existing `class` value may not be removed when its condition is falsy.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		if (!shouldRun) {
			return {};
		}
		const { sourceCode } = context;

		function convert(
			startTag: AST.SvelteStartTag,
			directives: AST.SvelteClassDirective[]
		): Conversion | null {
			const names = directives.map((directive) => directive.key.name.name);
			if (
				// The spread object may have `class`, which directives are added to.
				startTag.attributes.some(
					(attr) =>
						attr.type === 'SvelteSpreadAttribute' ||
						// These can add classes, which are lost when the whole attribute is updated.
						attr.type === 'SvelteAttachTag' ||
						(attr.type === 'SvelteDirective' && attr.kind === 'Action') ||
						// Svelte reads `CLASS` as `class`.
						((attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
							attr.key.name !== 'class' &&
							attr.key.name.toLowerCase() === 'class')
				) ||
				directives.some(hasComment)
			) {
				return null;
			}
			const classAttribute = findAttribute(startTag, 'class');
			const attributes = [...directives, ...(classAttribute ? [classAttribute] : [])];
			if (
				// All conditions would wait for it.
				attributes.some(hasAwait) ||
				// It would also run again when the other expressions change.
				(attributes.some(hasCall) &&
					directives.length + (classAttribute ? getExpressions(classAttribute).length : 0) > 1)
			) {
				return null;
			}

			const object = `{ ${directives.map(getPropertyText).join(', ')} }`;
			if (!classAttribute) {
				return {
					messageId: 'useClassAttribute',
					fix: (fixer) => replace(fixer, directives[0], object)
				};
			}
			if (classAttribute.boolean || hasComment(classAttribute)) {
				return null;
			}

			const { value } = classAttribute;
			// The directive removes the static class if its condition is falsy.
			if (
				[
					...getWholeClassNames(value),
					...getExpressions(classAttribute).flatMap(getKnownClassNames)
				].some((name) => names.includes(name))
			) {
				return null;
			}
			const staticClass = getStaticAttributeValue(classAttribute);
			if (staticClass != null) {
				// Escapes are not worth handling.
				if (/['\\]/u.test(staticClass)) {
					return null;
				}
				const classNames = staticClass.split(/[\t\n\f\r ]+/u).filter(Boolean);
				const text = classNames.length ? `['${classNames.join(' ')}', ${object}]` : object;
				return {
					messageId: 'useClassAttribute',
					fix: (fixer) => replace(fixer, classAttribute, text)
				};
			}

			const valueText = getDynamicClassText(value);
			return valueText == null
				? null
				: {
						messageId: 'useClassAttributeWithDynamicClass',
						fix: (fixer) => replace(fixer, classAttribute, `[${valueText}, ${object}]`)
					};

			function* replace(
				fixer: Rule.RuleFixer,
				target: AST.SvelteAttribute | AST.SvelteClassDirective,
				text: string
			): IterableIterator<Rule.Fix> {
				yield fixer.replaceTextRange(target.range, `class={${text}}`);
				for (const directive of directives) {
					if (directive !== target) {
						const before = sourceCode.text.slice(0, directive.range[0]);
						yield fixer.removeRange([before.trimEnd().length, directive.range[1]]);
					}
				}
			}
		}

		function hasComment(node: AST.SvelteAttribute | AST.SvelteClassDirective): boolean {
			return (
				sourceCode.ast.comments.some(
					(comment) => comment.range[0] >= node.range[0] && comment.range[1] <= node.range[1]
				) || getExpressions(node).some(hasTextAround)
			);

			/** The parser does not collect the comments next to parentheses around the expression. */
			function hasTextAround(expression: TSESTree.Expression): boolean {
				const { text } = sourceCode;
				const [start, end] = expression.range;
				return (
					!/\{[\s(]*$/u.test(text.slice(node.range[0], start)) ||
					!/^[\s)]*\}/u.test(text.slice(end, node.range[1]))
				);
			}
		}

		function hasAwait(node: AST.SvelteAttribute | AST.SvelteClassDirective): boolean {
			return getExpressions(node).some((expression) =>
				sourceCode
					.getTokens(expression as never)
					.some((token) => token.value === 'await' && token.type !== 'String')
			);
		}

		function hasCall(node: AST.SvelteAttribute | AST.SvelteClassDirective): boolean {
			return getExpressions(node).some(containsCall);
		}

		function containsCall(node: TSESTree.Node): boolean {
			return (
				[
					'CallExpression',
					'NewExpression',
					'TaggedTemplateExpression',
					'ImportExpression'
				].includes(node.type) || getChildren(node).some(containsCall)
			);
		}

		function getChildren(node: TSESTree.Node): TSESTree.Node[] {
			return (sourceCode.visitorKeys[node.type] ?? [])
				.flatMap((key) => (node as never)[key] as TSESTree.Node | TSESTree.Node[] | null)
				.filter((child) => child != null);
		}

		/** Get the initial value of the variable that the identifier refers to. */
		function getInitialValue(node: TSESTree.Identifier): TSESTree.Expression | null {
			const variable = findVariable(context, node);
			const definition = variable?.defs[0];
			return definition?.type === 'Variable' &&
				definition.node.id.type === 'Identifier' &&
				variable!.references.some((reference) => reference.identifier === node)
				? definition.node.init
				: null;
		}

		function getKnownText(node: TSESTree.Node): string | null {
			if (node.type === 'TemplateElement') {
				return node.value.cooked;
			}
			if (node.type === 'Identifier') {
				const value = getStaticValue(node, getScope(context, node))?.value;
				return typeof value === 'string' ? value : null;
			}
			return getStringIfConstant(node as TSESTree.Expression);
		}

		/** Get the class names in the strings of the expression, e.g. `['btn rounded', extra]`. */
		function getKnownClassNames(node: TSESTree.Node): string[] {
			return collectKnownClassNames(node, new Set());
		}

		function collectKnownClassNames(node: TSESTree.Node, visited: Set<TSESTree.Node>): string[] {
			if (visited.has(node)) {
				return [];
			}
			visited.add(node);
			const text = getKnownText(node);
			if (text != null) {
				return splitClassNames(text);
			}
			// The strings in `size === 'large'` are not class names.
			if (node.type === 'BinaryExpression' && node.operator !== '+') {
				return [];
			}
			const names =
				node.type === 'Property' && !node.computed && node.key.type === 'Identifier'
					? [node.key.name]
					: [];
			const initialValue = node.type === 'Identifier' ? getInitialValue(node) : null;
			return [
				...names,
				...[...getChildren(node), ...(initialValue ? [initialValue] : [])].flatMap((child) =>
					collectKnownClassNames(child, visited)
				)
			];
		}

		function getExpressions(
			node: AST.SvelteAttribute | AST.SvelteClassDirective
		): TSESTree.Expression[] {
			if (node.type === 'SvelteDirective') {
				return node.expression && !node.shorthand ? [node.expression] : [];
			}
			return node.value
				.filter((part) => part.type === 'SvelteMustacheTag')
				.map((part) => part.expression);
		}

		function getPropertyText(directive: AST.SvelteClassDirective): string {
			const name = directive.key.name.name;
			const key = /^[$a-z_][\w$]*$/iu.test(name) ? name : `'${name.replace(/['\\]/gu, '\\$&')}'`;
			const value = directive.expression ? getExpressionText(directive.expression) : name;
			const isIdentifier = !directive.expression || directive.expression.type === 'Identifier';
			return isIdentifier && key === value ? key : `${key}: ${value}`;
		}

		function getExpressionText(node: TSESTree.Expression): string {
			const text = sourceCode.getText(node);
			return node.type === 'SequenceExpression' ? `(${text})` : text;
		}

		/** Get the text of an expression that has the same value as the attribute. */
		function getDynamicClassText(value: AST.SvelteAttribute['value']): string | null {
			if (value.length === 1 && value[0].type === 'SvelteMustacheTag') {
				return getExpressionText(value[0].expression);
			}
			let text = '';
			for (const part of value) {
				if (part.type === 'SvelteLiteral') {
					if (/[$\\`]/u.test(part.value)) {
						return null;
					}
					text += part.value;
				} else {
					const expression = part.expression;
					const expressionText = sourceCode.getText(expression);
					if (isNonNullish(expression)) {
						// TypeScript reports an error for `??` after these.
						text += `\${${expressionText}}`;
						continue;
					}
					// Svelte renders nullish values as an empty string.
					text += ['Identifier', 'MemberExpression', 'CallExpression'].includes(expression.type)
						? `\${${expressionText} ?? ''}`
						: `\${(${expressionText}) ?? ''}`;
				}
			}
			return `\`${text}\``;
		}

		return {
			SvelteStartTag(node) {
				const directives = node.attributes.filter(
					(attr): attr is AST.SvelteClassDirective =>
						attr.type === 'SvelteDirective' && attr.kind === 'Class'
				);
				if (!directives.length) {
					return;
				}
				const conversion = convert(node, directives);
				context.report({
					node: directives[0],
					messageId: 'unexpected',
					suggest: conversion ? [conversion] : []
				});
			}
		};
	}
});

/** Get the class names in the text of the attribute, without parts of names such as `size-` in `size-{size}`. */
function getWholeClassNames(value: AST.SvelteAttribute['value']): string[] {
	return splitClassNames(
		value.map((part) => (part.type === 'SvelteLiteral' ? part.value : '{}')).join('')
	);
}

function splitClassNames(text: string): string[] {
	// Svelte also reads `\v`, `\u00a0` and `\ufeff` as spaces when it removes a class.
	return text.split(/[\t\n\v\f\r \u00a0\ufeff]+/u);
}

/** Checks whether the syntax of the expression shows that its value is never nullish. */
function isNonNullish(node: TSESTree.Expression): boolean {
	switch (node.type) {
		case 'Literal':
			return node.raw !== 'null';
		case 'UnaryExpression':
			return node.operator !== 'void';
		case 'ArrayExpression':
		case 'ArrowFunctionExpression':
		case 'BinaryExpression':
		case 'ClassExpression':
		case 'FunctionExpression':
		case 'NewExpression':
		case 'ObjectExpression':
		case 'TemplateLiteral':
		case 'UpdateExpression':
			return true;
		case 'ConditionalExpression':
			return isNonNullish(node.consequent) && isNonNullish(node.alternate);
		case 'LogicalExpression':
			return isNonNullish(node.right) && (node.operator !== '&&' || isNonNullish(node.left));
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion':
			return isNonNullish(node.expression);
		default:
			return false;
	}
}
