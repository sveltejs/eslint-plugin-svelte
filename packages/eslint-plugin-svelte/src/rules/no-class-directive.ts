import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { getPropertyName, getStaticValue } from '@eslint-community/eslint-utils';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	getScope,
	getStaticAttributeValue,
	getStringIfConstant
} from '../utils/ast-utils.js';

// The `class` attribute accepts objects and arrays since Svelte 5.16.0, and on custom elements since 5.16.3.
const shouldRun = semver.satisfies(SVELTE_VERSION, '>=5.16.3');

const CALL_NODE_TYPES = [
	'CallExpression',
	'NewExpression',
	'TaggedTemplateExpression',
	'ImportExpression'
];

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
		const variables = new Map(
			sourceCode.scopeManager.scopes
				.flatMap((scope) => scope.references)
				.map((reference) => [reference.identifier as TSESTree.Node, reference.resolved])
		);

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
			const expressions = [...directives, ...(classAttribute ? [classAttribute] : [])].flatMap(
				getExpressions
			);
			const isCombined =
				directives.length + (classAttribute ? getExpressions(classAttribute).length : 0) > 1;
			// All conditions would wait for `await`, and calls would run again when another one changes.
			if (
				expressions.some((expression) =>
					containsNode(
						expression,
						isCombined ? ['AwaitExpression', ...CALL_NODE_TYPES] : ['AwaitExpression']
					)
				)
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

		function containsNode(node: TSESTree.Node, types: string[]): boolean {
			return (
				types.includes(node.type) || getChildren(node).some((child) => containsNode(child, types))
			);
		}

		function getChildren(node: TSESTree.Node): TSESTree.Node[] {
			return (sourceCode.visitorKeys[node.type] ?? [])
				.flatMap((key) => (node as never)[key] as TSESTree.Node | TSESTree.Node[] | null)
				.filter((child) => child != null);
		}

		/**
		 * Get the initial values of the variable that the identifier refers to.
		 * There are two for `{ a = 'default' } = { a: 'value' }`.
		 */
		function getInitialValues(
			node: TSESTree.Identifier,
			visited: Set<TSESTree.Node>
		): TSESTree.Node[] {
			const definition = variables.get(node)?.defs[0];
			if (definition?.type !== 'Variable') {
				return [];
			}
			const values: TSESTree.Node[] = [];
			const keys: string[] = [];
			let current: TSESTree.Node = definition.name;
			while (current !== definition.node.id) {
				const parent: TSESTree.Node = current.parent;
				if (parent.type === 'AssignmentPattern') {
					if (!keys.length) {
						values.push(parent.right);
					}
				} else if (parent.type === 'Property') {
					const key = getPropertyName(parent);
					if (key == null) {
						return values;
					}
					keys.unshift(key);
				} else if (parent.type === 'ArrayPattern') {
					keys.unshift(String(parent.elements.indexOf(current as never)));
				} else if (parent.type !== 'ObjectPattern') {
					return values;
				}
				current = parent;
			}
			let value: TSESTree.Node | null = definition.node.init;
			for (const key of keys) {
				value = value && getMember(value, key, visited);
			}
			return value ? [...values, value] : values;
		}

		/** Get the object or array literal that the expression refers to. */
		function getLiteral(
			node: TSESTree.Node,
			visited: Set<TSESTree.Node>
		): TSESTree.ObjectExpression | TSESTree.ArrayExpression | null {
			if (visited.has(node)) {
				return null;
			}
			switch (node.type) {
				case 'ObjectExpression':
				case 'ArrayExpression':
					return node;
				case 'TSAsExpression':
				case 'TSSatisfiesExpression':
				case 'TSNonNullExpression':
					return getLiteral(node.expression, visited);
				case 'Identifier': {
					const values = getInitialValues(node, new Set([...visited, node]));
					return values.length === 1 ? getLiteral(values[0], new Set([...visited, node])) : null;
				}
				case 'MemberExpression': {
					const member = getMemberValue(node, new Set([...visited, node]));
					return member && getLiteral(member, new Set([...visited, node]));
				}
				default:
					return null;
			}
		}

		function getMemberValue(
			node: TSESTree.MemberExpression,
			visited: Set<TSESTree.Node>
		): TSESTree.Node | null {
			const key = getPropertyName(node, getScope(context, node));
			return key == null ? null : getMember(node.object, key, visited);
		}

		/** Get the value of `key` in the object or array literal that the expression refers to. */
		function getMember(
			node: TSESTree.Node,
			key: string,
			visited: Set<TSESTree.Node>
		): TSESTree.Node | null {
			const literal = getLiteral(node, visited);
			if (literal?.type === 'ArrayExpression') {
				const elements = literal.elements.slice(0, Number(key) + 1);
				return elements.some((element) => element?.type === 'SpreadElement')
					? null
					: (elements[Number(key)] ?? null);
			}
			// A later spread or an unknown key can override the property.
			for (const property of [...(literal?.properties ?? [])].reverse()) {
				const name = property.type === 'Property' ? getPropertyName(property) : null;
				if (property.type !== 'Property' || name == null) {
					return null;
				}
				if (name === key) {
					return property.value;
				}
			}
			return null;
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
			if (node.type === 'MemberExpression') {
				const value = getMemberValue(node, new Set());
				if (value) {
					return collectKnownClassNames(value, visited);
				}
				const literal = getLiteral(node.object, new Set());
				if (literal?.type === 'ObjectExpression') {
					// e.g. `sizes[size]`. The keys are not class names.
					return literal.properties.flatMap((property) =>
						collectKnownClassNames(
							property.type === 'Property' ? property.value : property.argument,
							visited
						)
					);
				}
			}
			const names =
				node.type === 'Property' && !node.computed && node.key.type === 'Identifier'
					? [node.key.name]
					: [];
			const initialValues = node.type === 'Identifier' ? getInitialValues(node, new Set()) : [];
			return [
				...names,
				...[...getChildren(node), ...initialValues].flatMap((child) =>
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
