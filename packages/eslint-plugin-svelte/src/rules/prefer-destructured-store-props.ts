import type { TSESTree } from '@typescript-eslint/types';
import {
	getPropertyName,
	getInnermostScope,
	findVariable as findVariableByName
} from '@eslint-community/eslint-utils';
import type { AST } from 'svelte-eslint-parser';
import { keyword } from 'esutils';
import type { SuggestionReportDescriptor } from '../types.js';
import { createRule } from '../utils/index.js';
import {
	isExpressionIdentifier,
	isModuleScript,
	findVariable,
	getScope
} from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import { SVELTE_RUNES } from '../shared/runes.js';

type StoreMemberExpression = TSESTree.MemberExpression & {
	object: TSESTree.Identifier & { name: string };
};

export default createRule('prefer-destructured-store-props', {
	meta: {
		docs: {
			description:
				'destructure values from object stores for better change tracking & fewer redraws',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			useDestructuring: `Destructure {{property}} from {{store}} for better change tracking & fewer redraws`,
			fixUseDestructuring: `Using destructuring like $: ({ {{property}} } = {{store}}); will run faster`,
			fixUseDerivedDestructuring: `Using destructuring like const { {{property}} } = $derived({{store}}); will run faster`,
			fixUseVariable: `Using the predefined reactive variable {{variable}}`
		},
		type: 'suggestion'
	},
	create(context) {
		let mainScript: AST.SvelteScriptElement | null = null;
		const svelteContext = getSvelteContext(context);
		const runes = svelteContext?.runes === true;

		// Store off instances of probably-destructurable statements
		const reports: StoreMemberExpression[] = [];
		let inScriptElement = false;

		const storeMemberAccessStack: {
			node: StoreMemberExpression;
			// A list of Identifiers that make up the member expression.
			identifiers: TSESTree.Identifier[];
		}[] = [];

		/** Find for defined reactive variables. */
		function* findReactiveVariable(
			object: TSESTree.Identifier,
			propName: string
		): Iterable<TSESTree.Identifier> {
			const storeVar = findVariable(context, object);
			if (!storeVar) {
				return;
			}

			for (const reference of storeVar.references) {
				const id = reference.identifier;
				if (id.name !== object.name) continue;
				if (isReactiveVariableDefinitionWithMemberExpression(id)) {
					// $: target = $store.prop
					yield id.parent.parent.left;
				} else if (isReactiveVariableDefinitionWithDestructuring(id)) {
					const prop = id.parent.left.properties.find(
						(prop): prop is TSESTree.Property & { value: TSESTree.Identifier } =>
							prop.type === 'Property' &&
							prop.value.type === 'Identifier' &&
							getPropertyName(prop) === propName
					);
					if (prop) {
						// $: ({prop: target} = $store)
						yield prop.value;
					}
				}
			}

			/** Checks whether the given node is reactive variable definition with member expression. */
			function isReactiveVariableDefinitionWithMemberExpression(
				node: TSESTree.Identifier | TSESTree.JSXIdentifier
			): node is TSESTree.Identifier & {
				parent: TSESTree.MemberExpression & {
					parent: TSESTree.AssignmentExpression & { left: TSESTree.Identifier };
				};
			} {
				return (
					node.type === 'Identifier' &&
					node.parent?.type === 'MemberExpression' &&
					node.parent.object === node &&
					getPropertyName(node.parent) === propName &&
					node.parent.parent?.type === 'AssignmentExpression' &&
					node.parent.parent.right === node.parent &&
					node.parent.parent.left.type === 'Identifier' &&
					node.parent.parent.parent?.type === 'ExpressionStatement' &&
					(node.parent.parent.parent.parent as never as AST.SvelteReactiveStatement)?.type ===
						'SvelteReactiveStatement'
				);
			}

			/** Checks whether the given node is reactive variable definition with destructuring. */
			function isReactiveVariableDefinitionWithDestructuring(
				node: TSESTree.Identifier | TSESTree.JSXIdentifier
			): node is TSESTree.Identifier & {
				parent: TSESTree.AssignmentExpression & {
					left: TSESTree.ObjectPattern;
				};
			} {
				return (
					node.type === 'Identifier' &&
					node.parent?.type === 'AssignmentExpression' &&
					node.parent.right === node &&
					node.parent.left.type === 'ObjectPattern' &&
					node.parent.parent?.type === 'ExpressionStatement' &&
					(node.parent.parent.parent as never as AST.SvelteReactiveStatement)?.type ===
						'SvelteReactiveStatement'
				);
			}
		}

		/** Checks whether the given name is already defined as a variable. */
		function hasTopLevelVariable(name: string) {
			const scopeManager = context.sourceCode.scopeManager;
			if (scopeManager.globalScope?.set.has(name)) {
				return true;
			}
			const moduleScope = scopeManager.globalScope?.childScopes.find((s) => s.type === 'module');
			return moduleScope?.set.has(name) || false;
		}

		/** Checks whether the given name refers to a local variable (e.g. an `{#each}` item) at the given node. */
		function hasLocalVariableAt(name: string, node: TSESTree.Node) {
			const variable = findVariableByName(getInnermostScope(getScope(context, node), node), name);
			return Boolean(
				variable && variable.scope.type !== 'module' && variable.scope.type !== 'global'
			);
		}

		/**
		 * Get the variable that the identifier refers to.
		 * `{#each $foo[id] as { id }}` is in the range of the `{#each}` scope, but the first `id` is from outside.
		 */
		function resolveVariable(id: TSESTree.Identifier) {
			for (const scope of context.sourceCode.scopeManager.scopes) {
				const reference = scope.references.find((reference) => reference.identifier === id);
				if (reference?.resolved) return reference.resolved;
			}
			return findVariable(context, id);
		}

		return {
			SvelteScriptElement(node) {
				inScriptElement = true;
				if (isModuleScript(node)) {
					return;
				}
				mainScript = node;
			},
			'SvelteScriptElement:exit'() {
				inScriptElement = false;
			},

			// {$foo.bar}
			// should be
			// $: ({ bar } = $foo);
			// {bar}
			// Same with {$foo["bar"]}
			"MemberExpression[object.type='Identifier'][object.name=/^\\$[^\\$]/]"(
				node: StoreMemberExpression
			) {
				if (inScriptElement) return; // Within a script tag
				// Skip Svelte 5 runes (e.g., $derived.by, $state.raw, $effect.pre)
				if (runes && SVELTE_RUNES.has(node.object.name)) return;
				storeMemberAccessStack.unshift({ node, identifiers: [] });
			},
			Identifier(node: TSESTree.Identifier) {
				storeMemberAccessStack[0]?.identifiers.push(node);
			},
			"MemberExpression[object.type='Identifier'][object.name=/^\\$[^\\$]/]:exit"(
				node: StoreMemberExpression
			) {
				if (storeMemberAccessStack[0]?.node !== node) return;
				const { identifiers } = storeMemberAccessStack.shift()!;
				if (isWriteTarget(node)) return;

				for (const id of identifiers) {
					if (!isExpressionIdentifier(id)) continue;
					const variable = resolveVariable(id);
					const isTopLevel =
						!variable || variable.scope.type === 'module' || variable.scope.type === 'global';
					if (!isTopLevel) {
						// Member expressions may use variables defined with {#each} etc.
						return;
					}
				}
				reports.push(node);
			},

			'Program:exit'() {
				const scriptEndTag = mainScript && mainScript.endTag;
				for (const node of reports) {
					const store = node.object.name;

					const suggest: SuggestionReportDescriptor[] = [];
					if (
						// Avoid suggestions for:
						//  dynamic accesses like {$foo[bar]}
						!node.computed
					) {
						for (const variable of new Set(findReactiveVariable(node.object, node.property.name))) {
							// The name may be shadowed at the node, e.g. by an `{#each}` item.
							if (hasLocalVariableAt(variable.name, node)) continue;
							suggest.push({
								messageId: 'fixUseVariable',
								data: {
									variable: variable.name
								},

								fix(fixer) {
									return fixer.replaceText(node, variable.name);
								}
							});
						}

						if (
							// Avoid suggestions for:
							//  no <script> tag
							//  no <script> ending
							scriptEndTag &&
							//  `$foo?.bar`, because destructuring throws if the store value is nullish
							!node.optional
						) {
							suggest.push({
								messageId: runes ? 'fixUseDerivedDestructuring' : 'fixUseDestructuring',
								data: {
									store,
									property: node.property.name
								},

								fix(fixer) {
									const propName = node.property.name;

									let varName = propName;
									if (varName.startsWith('$')) {
										varName = varName.slice(1);
									}
									const baseName = varName;
									let suffix = 0;
									if (
										keyword.isReservedWordES6(varName, true) ||
										keyword.isRestrictedWord(varName)
									) {
										varName = `${baseName}${++suffix}`;
									}
									while (hasTopLevelVariable(varName) || hasLocalVariableAt(varName, node)) {
										varName = `${baseName}${++suffix}`;
									}

									const pattern = `{ ${propName}${propName !== varName ? `: ${varName}` : ''} }`;
									return [
										fixer.insertTextAfterRange(
											[scriptEndTag.range[0], scriptEndTag.range[0]],
											runes
												? `const ${pattern} = $derived(${store});\n`
												: `$: (${pattern} = ${store});\n`
										),
										fixer.replaceText(node, varName)
									];
								}
							});
						}
					}

					context.report({
						node,
						messageId: 'useDestructuring',
						data: {
							store,
							property: !node.computed
								? node.property.name
								: context.sourceCode.getText(node.property).replace(/\s+/g, ' ')
						},

						suggest
					});
				}
			}
		};
	}
});

/** Checks whether replacing this access would redirect a store write. */
function isWriteTarget(node: TSESTree.Node): boolean {
	const parent = node.parent as TSESTree.Node | AST.SvelteNode;
	switch (parent.type) {
		case 'AssignmentExpression':
		case 'ForInStatement':
		case 'ForOfStatement':
			return parent.left === node;
		case 'UpdateExpression':
			return parent.argument === node;
		case 'UnaryExpression':
			return parent.operator === 'delete' && parent.argument === node;
		case 'SvelteDirective':
			return parent.kind === 'Binding' && parent.expression === node;
		case 'MemberExpression':
			return parent.object === node && isWriteTarget(parent);
		case 'TSAsExpression':
		case 'TSTypeAssertion':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'ChainExpression':
			return isWriteTarget(parent);
		case 'Property':
			return (
				parent.parent.type === 'ObjectPattern' &&
				parent.value === node &&
				isWriteTarget(parent.parent)
			);
		case 'ArrayPattern':
		case 'ObjectPattern':
		case 'RestElement':
			return isWriteTarget(parent);
		case 'AssignmentPattern':
			return parent.left === node && isWriteTarget(parent);
		default:
			return false;
	}
}
