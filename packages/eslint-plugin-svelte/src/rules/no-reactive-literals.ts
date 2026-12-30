import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { findVariable } from '../utils/ast-utils.js';

export default createRule('no-reactive-literals', {
	meta: {
		docs: {
			description: "don't assign literal values in reactive statements",
			category: 'Best Practices',
			recommended: true
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			noReactiveLiterals: `Do not assign literal values inside reactive statements unless absolutely necessary.`,
			fixReactiveLiteral: `Move the literal out of the reactive statement into an assignment`
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['3/4']
			},
			{
				svelteVersions: ['5'],
				runes: [false, 'undetermined']
			}
		]
	},
	create(context) {
		/**
		 * Checks whether the given node can be the target of a new `let` declaration.
		 * `names` collects the names in the pattern, because a declaration can only have each name once.
		 */
		function isDeclarablePattern(
			node: TSESTree.Node | null,
			names: Set<string> = new Set()
		): boolean {
			if (!node) {
				// A hole in an array pattern, e.g. `[, a]`
				return true;
			}
			switch (node.type) {
				case 'Identifier':
					if (
						// Svelte reserves the `$` prefix, e.g. for `$store`.
						node.name.startsWith('$') ||
						names.has(node.name) ||
						// e.g. `$: (a) = 0`
						context.sourceCode.getTokenAfter(node)?.value === ')' ||
						isDeclared(node)
					) {
						return false;
					}
					names.add(node.name);
					return true;
				case 'ArrayPattern':
					return node.elements.every((element) => isDeclarablePattern(element, names));
				case 'ObjectPattern':
					return node.properties.every((property) =>
						property.type === 'RestElement'
							? isDeclarablePattern(property.argument, names)
							: isDeclarablePattern(property.value, names)
					);
				case 'RestElement':
					return isDeclarablePattern(node.argument, names);
				case 'AssignmentPattern':
					return isDeclarablePattern(node.left, names);
				default:
					return false;
			}
		}

		/**
		 * Checks whether the name is already declared (e.g. by `let`, `import` or `function`).
		 * Names that only come from `$: name = ...` have a `ComputedVariable` def.
		 */
		function isDeclared(node: TSESTree.Identifier): boolean {
			const variable = findVariable(context, node);
			return Boolean(
				variable &&
				// A type can have the same name as a variable.
				variable.isValueVariable !== false &&
				variable.defs.some((def) => (def.type as string) !== 'ComputedVariable')
			);
		}

		return {
			[`SvelteReactiveStatement > ExpressionStatement > AssignmentExpression:matches(${[
				// $: foo = "foo";
				// $: foo = 1;
				`[right.type="Literal"]`,

				// $: foo = [];
				`[right.type="ArrayExpression"][right.elements.length=0]`,

				// $: foo = {};
				`[right.type="ObjectExpression"][right.properties.length=0]`
			].join(',')})`](node: TSESTree.AssignmentExpression) {
				// Move upwards to include the entire reactive statement
				const parent = node.parent?.parent;

				if (!parent) {
					return false;
				}

				const source = context.sourceCode;

				// `let` can only be put before a plain `=` to new names or a destructuring of new names.
				const canDeclare = node.operator === '=' && isDeclarablePattern(node.left);

				return context.report({
					node: parent,
					loc: parent.loc,
					messageId: 'noReactiveLiterals',
					suggest: !canDeclare
						? []
						: [
								{
									messageId: 'fixReactiveLiteral',
									fix(fixer) {
										return [
											// Insert "let" + whatever was in there
											fixer.insertTextBefore(parent, `let ${source.getText(node)}`),

											// Remove the original reactive statement
											fixer.remove(parent)
										];
									}
								}
							]
				});
			}
		};
	}
});
