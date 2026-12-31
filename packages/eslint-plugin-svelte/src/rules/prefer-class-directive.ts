import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { getStringIfConstant, isHTMLElementLike, needParentheses } from '../utils/ast-utils.js';
import type { Rule } from 'eslint';

export default createRule('prefer-class-directive', {
	meta: {
		docs: {
			description: 'require class directives instead of ternary expressions',
			category: 'Stylistic Issues',
			recommended: false,
			conflictWithPrettier: false
		},
		fixable: 'code',
		schema: [
			{
				type: 'object',
				properties: {
					prefer: { enum: ['always', 'empty'] }
				},
				additionalProperties: false
			}
		],
		messages: {
			unexpected: 'Unexpected class using the ternary operator.'
		},
		type: 'suggestion'
	},
	create(context) {
		const sourceCode = context.sourceCode;
		const preferEmpty = context.options[0]?.prefer !== 'always';

		type Expr = {
			not?: true;
			node: TSESTree.Expression;
			chains?: Expr;
		};

		/**
		 * Returns a map of expressions and strings from ConditionalExpression.
		 * Returns null if it has an unknown string.
		 */
		function parseConditionalExpression(
			node: TSESTree.ConditionalExpression
		): Map<Expr, string> | null {
			const result = new Map<Expr, string>();

			if (
				!processItems(
					{
						node: node.test
					},
					node.consequent
				)
			) {
				return null;
			}
			if (
				!processItems(
					{
						not: true,
						node: node.test
					},
					node.alternate
				)
			) {
				return null;
			}

			return result;

			/** Process items */
			function processItems(key: Expr, e: TSESTree.Expression) {
				if (e.type === 'ConditionalExpression') {
					const sub = parseConditionalExpression(e);
					if (sub == null) {
						return false;
					}
					for (const [expr, str] of sub) {
						result.set(
							{
								...key,
								chains: expr
							},
							str
						);
					}
				} else {
					const str = getStringIfConstant(e);
					if (str == null) {
						return false;
					}
					result.set(key, str);
				}
				return true;
			}
		}

		/**
		 * Expr to string
		 */
		function exprToString({ node, not }: Expr): string {
			let text = sourceCode.text.slice(...node.range);

			// *Currently not supported.
			// if (chains) {
			//   if (needParentheses(node, "logical")) {
			//     text = `(${text})`
			//   }
			//   let chainsText = exprToString(chains)
			//   const needParenForChains =
			//     !/^[!(]/u.test(chainsText) && needParentheses(chains.node, "logical")
			//   if (needParenForChains) {
			//     chainsText = `(${chainsText})`
			//   }
			//   text = `${text} && ${chainsText}`
			//   if (not) {
			//     text = `!(${text})`
			//   }
			//   return text
			// }
			if (not) {
				if (node.type === 'BinaryExpression') {
					if (
						node.operator === '===' ||
						node.operator === '==' ||
						node.operator === '!==' ||
						node.operator === '!='
					) {
						const left = sourceCode.text.slice(...node.left.range);
						const op = sourceCode.text.slice(node.left.range[1], node.right.range[0]);
						const right = sourceCode.text.slice(...node.right.range);

						return `${left}${
							node.operator === '===' || node.operator === '=='
								? op.replace(/[=](={1,2})/g, '!$1')
								: op.replace(/!(={1,2})/g, '=$1')
						}${right}`;
					}
				} else if (node.type === 'UnaryExpression') {
					if (node.operator === '!' && node.prefix) {
						return sourceCode.text.slice(...node.argument.range);
					}
				}

				if (needParentheses(node, 'not')) {
					text = `(${text})`;
				}
				text = `!${text}`;
			}
			return text;
		}

		/**
		 * Returns all possible strings.
		 */
		function getStrings(node: AST.SvelteAttribute['value'][number]) {
			if (node.type === 'SvelteLiteral') {
				return [node.value];
			}
			if (node.expression.type === 'ConditionalExpression') {
				const values = parseConditionalExpression(node.expression);
				if (values == null) {
					// unknown
					return null;
				}
				return [...values.values()];
			}
			const str = getStringIfConstant(node.expression);
			if (str == null) {
				// unknown
				return null;
			}
			return [str];
		}

		/**
		 * Checks if the last character is a non word.
		 */
		function endsWithNonWord(node: AST.SvelteAttribute, index: number): boolean {
			for (let i = index; i >= 0; i--) {
				const valueNode = node.value[i];
				const strings = getStrings(valueNode);
				if (strings == null) {
					// unknown
					return false;
				}
				for (const str of strings) {
					if (str) {
						return !str[str.length - 1].trim();
					}
				}
				// If the string is empty, check the previous string.
			}
			return true;
		}

		/**
		 * Checks if the first character is a non word.
		 */
		function startsWithNonWord(node: AST.SvelteAttribute, index: number): boolean {
			for (let i = index; i < node.value.length; i++) {
				const valueNode = node.value[i];
				const strings = getStrings(valueNode);
				if (strings == null) {
					// unknown
					return false;
				}
				for (const str of strings) {
					if (str) {
						return !str[0].trim();
					}
				}
				// If the string is empty, check the previous string.
			}
			return true;
		}

		/** Checks if the expression always gives a string, so that `+` joins it. */
		function isString(expr: TSESTree.Expression): boolean {
			return (
				expr.type === 'TemplateLiteral' ||
				(expr.type === 'Literal' && typeof expr.value === 'string') ||
				(expr.type === 'BinaryExpression' &&
					expr.operator === '+' &&
					(isString(expr.left) || isString(expr.right)))
			);
		}

		/**
		 * Checks if the parts of the attribute other than the given node can give one of the class names.
		 * Returns true if a part is unknown, because it can give any class.
		 */
		function canOthersGiveClassNames(
			attr: AST.SvelteAttribute,
			node: AST.SvelteMustacheTagText,
			classNames: Set<string>
		): boolean {
			let result = false;
			// The last names so far. The next part may continue them.
			// Only the names that can become one of the class names are kept. Otherwise their number
			// grows exponentially with adjacent parts, e.g. `{a && ' x'}{b && ' y'}{c && ' z'}`.
			let lastNames = new Set(['']);
			for (const valueNode of attr.value) {
				if (valueNode === node) {
					lastNames = addString(' ', lastNames);
				} else if (valueNode.type === 'SvelteLiteral') {
					lastNames = addString(valueNode.value, lastNames);
				} else {
					lastNames = addExpression(valueNode.expression, lastNames);
				}
			}
			addString(' ', lastNames);
			return result;

			/** Adds a string after the given names, and returns the new last names. */
			function addString(str: string, names: Set<string>): Set<string> {
				const [first, ...rest] = str.split(/\s+/u);
				const continued = [...names].map((name) => name + first);
				if (!rest.length) {
					return keepPrefixes(continued);
				}
				if ([...continued, ...rest.slice(0, -1)].some((name) => classNames.has(name))) {
					result = true;
				}
				return keepPrefixes([rest[rest.length - 1]]);
			}

			/** Keeps the names that are the start of one of the class names. */
			function keepPrefixes(names: string[]): Set<string> {
				return new Set(
					names.filter((name) => [...classNames].some((className) => className.startsWith(name)))
				);
			}

			/** Adds one of the strings after the given names, and returns the new last names. */
			function addStrings(strings: string[], names: Set<string>): Set<string> {
				return new Set(strings.flatMap((str) => [...addString(str, names)]));
			}

			/** Adds the strings that the expression can give after the given names, and returns the new last names. */
			function addExpression(expr: TSESTree.Expression, names: Set<string>): Set<string> {
				if (expr.type === 'Literal') {
					// Svelte 5 writes `null` as an empty string.
					return addStrings(expr.value === null ? ['null', ''] : [String(expr.value)], names);
				}
				if (expr.type === 'ConditionalExpression') {
					return new Set([
						...addExpression(expr.consequent, names),
						...addExpression(expr.alternate, names)
					]);
				}
				if (expr.type === 'LogicalExpression' && expr.operator === '&&') {
					// The left side is written only when it is falsy.
					return new Set([
						...addStrings(['', 'false', '0', 'NaN', 'null', 'undefined'], names),
						...addExpression(expr.right, names)
					]);
				}
				if (expr.type === 'LogicalExpression') {
					return new Set([...addExpression(expr.left, names), ...addExpression(expr.right, names)]);
				}
				if (expr.type === 'TemplateLiteral') {
					let last = names;
					for (const [index, quasi] of expr.quasis.entries()) {
						last = addString(quasi.value.cooked, last);
						if (expr.expressions[index]) {
							last = addExpression(expr.expressions[index], last);
						}
					}
					return last;
				}
				if (
					expr.type === 'BinaryExpression' &&
					expr.operator === '+' &&
					(isString(expr.left) || isString(expr.right))
				) {
					return addExpression(expr.right, addExpression(expr.left, names));
				}
				result = true;
				return names;
			}
		}

		/** Report */
		function report(
			node: AST.SvelteMustacheTagText,
			map: Map<Expr, string>,
			attr: AST.SvelteAttribute
		) {
			context.report({
				node,
				messageId: 'unexpected',
				*fix(fixer) {
					const classDirectives: string[] = [];
					const classNames = new Set<string>();
					let space = ' ';
					for (const [expr, className] of map) {
						const trimmedClassName = className.trim();
						if (trimmedClassName) {
							if (classNames.has(trimmedClassName)) {
								// The fix would add the same directive twice.
								return;
							}
							classNames.add(trimmedClassName);
							classDirectives.push(`class:${trimmedClassName}={${exprToString(expr)}}`);
						} else {
							space = className;
						}
					}
					if (
						attr.parent.attributes.some(
							(a) =>
								a.type === 'SvelteDirective' &&
								a.kind === 'Class' &&
								classNames.has(a.key.name.name)
						)
					) {
						// The element already has a class directive with the same name.
						return;
					}
					if (attr.parent.attributes.some((a) => a.type === 'SvelteSpreadAttribute')) {
						// The spread may have its own `class`, which replaces the attribute but not the directives.
						return;
					}
					if (canOthersGiveClassNames(attr, node, classNames)) {
						// Svelte removes the class when the directive is falsy, even if another part gives it.
						return;
					}

					const fixesBuffer: Rule.Fix[] = [];
					const index = attr.value.indexOf(node);
					const beforeAttrValues = attr.value.slice(0, index);
					const afterAttrValues = attr.value.slice(index + 1);
					let valueNode;
					while ((valueNode = beforeAttrValues[beforeAttrValues.length - 1])) {
						if (valueNode.type === 'SvelteLiteral') {
							if (!valueNode.value.trim()) {
								// Before spaces
								beforeAttrValues.pop();
								fixesBuffer.push(fixer.remove(valueNode));
								continue;
							}
							if (valueNode.value.trimEnd() !== valueNode.value) {
								// Before spaces
								fixesBuffer.push(fixer.replaceText(valueNode, valueNode.value.trimEnd()));
							}
						}
						break;
					}
					while ((valueNode = afterAttrValues[0])) {
						if (valueNode.type === 'SvelteLiteral') {
							if (!valueNode.value.trim()) {
								// After spaces
								afterAttrValues.shift();
								fixesBuffer.push(fixer.remove(valueNode));
								continue;
							}
							if (valueNode.value.trimStart() !== valueNode.value) {
								// After spaces
								fixesBuffer.push(fixer.replaceText(valueNode, valueNode.value.trimStart()));
							}
						}
						break;
					}

					if (!beforeAttrValues.length && !afterAttrValues.length) {
						yield fixer.replaceText(attr, classDirectives.join(' '));
					} else {
						yield* fixesBuffer;
						if (beforeAttrValues.length && afterAttrValues.length) {
							yield fixer.replaceText(node, space || ' ');
						} else {
							yield fixer.remove(node);
						}
						yield fixer.insertTextAfterRange(
							[attr.range[1], attr.range[1]],
							` ${classDirectives.join(' ')}`
						);
					}
				}
			});
		}

		/** verify */
		function verify(node: AST.SvelteMustacheTagText, index: number, attr: AST.SvelteAttribute) {
			if (node.expression.type !== 'ConditionalExpression') {
				return;
			}
			const map = parseConditionalExpression(node.expression);
			if (map == null) {
				// has unknown
				return;
			}
			if (map.size > 2) {
				// It's too complicated.
				return;
			}
			if (preferEmpty && [...map.values()].every((x) => x.trim())) {
				// We prefer directives when there's an empty string, but they're all not empty
				return;
			}

			const prevIsWord = !startsWithNonWord(attr, index + 1);
			const nextIsWord = !endsWithNonWord(attr, index - 1);
			let canTransform = true;
			for (const className of map.values()) {
				if (className) {
					if (!/^[\w-]*$/u.test(className.trim())) {
						// Cannot be transformed to an attribute.
						canTransform = false;
						break;
					}
					if (
						(className[0].trim() && prevIsWord) ||
						(className[className.length - 1].trim() && nextIsWord)
					) {
						// The previous or next may be connected to this element.
						canTransform = false;
						break;
					}
				} else if (prevIsWord && nextIsWord) {
					// The previous and next may be connected.
					canTransform = false;
					break;
				}
			}
			if (!canTransform) {
				return;
			}
			report(node, map, attr);
		}

		return {
			'SvelteStartTag > SvelteAttribute'(
				node: AST.SvelteAttribute & {
					parent: AST.SvelteStartTag;
				}
			) {
				if (!isHTMLElementLike(node.parent.parent) || node.key.name !== 'class') {
					return;
				}

				for (let index = 0; index < node.value.length; index++) {
					const valueElement = node.value[index];
					if (valueElement.type !== 'SvelteMustacheTag') {
						continue;
					}
					verify(valueElement, index, node);
				}
			}
		};
	}
});
