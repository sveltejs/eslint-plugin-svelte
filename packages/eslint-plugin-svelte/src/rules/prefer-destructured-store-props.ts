import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from '@typescript-eslint/scope-manager';
import {
	getPropertyName,
	findVariable as findVariableByName
} from '@eslint-community/eslint-utils';
import type { AST } from 'svelte-eslint-parser';
import { keyword } from 'esutils';
import type { SuggestionReportDescriptor } from '../types.js';
import { createRule } from '../utils/index.js';
import { isModuleScript, findVariable } from '../utils/ast-utils.js';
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

		const references = new Map(
			context.sourceCode.scopeManager.scopes
				.flatMap((scope) => scope.references)
				.map((reference) => [reference.identifier as TSESTree.Node, reference])
		);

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

		/** Checks whether the given name refers to a local variable (e.g. an `{#each}` item) at the given store access. */
		function hasLocalVariableAt(name: string, node: StoreMemberExpression) {
			// `{#each $foo.bar as { id }}` is in the range of the `{#each}` scope, but `id` is not defined at `$foo.bar`.
			const scope = references.get(node.object)?.from;
			const variable = scope && findVariableByName(scope, name);
			return Boolean(variable && isLocalScope(variable.scope));
		}

		/**
		 * Checks whether the access only runs if a check of the store value passes, e.g. `$foo && $foo.bar`.
		 * Destructuring would run without the check, and it throws if the store value is nullish.
		 */
		function isGuarded(node: StoreMemberExpression): boolean {
			const checks: (TSESTree.Node | AST.SvelteNode)[] = [];
			let child: TSESTree.Node | AST.SvelteNode = node;
			let parent = node.parent as TSESTree.Node | AST.SvelteNode | null;
			while (parent) {
				if (parent.type === 'LogicalExpression' && parent.right === child) {
					checks.push(parent.left);
				} else if (
					(parent.type === 'ConditionalExpression' || parent.type === 'IfStatement') &&
					parent.test !== child
				) {
					checks.push(parent.test);
				} else if (
					(parent.type === 'SvelteIfBlock' ||
						// The body does not run if the list is empty, e.g. `{#each $foo?.items ?? [] as item}`.
						parent.type === 'SvelteEachBlock' ||
						parent.type === 'SvelteAwaitBlock') &&
					parent.expression !== child
				) {
					checks.push(parent.expression);
				}
				child = parent;
				parent = parent.parent as TSESTree.Node | AST.SvelteNode | null;
			}
			if (!checks.length) return false;
			return [...references.keys()].some(
				(id) =>
					id.type === 'Identifier' &&
					id.name === node.object.name &&
					// `$foo.a && $foo.b` already throws if `$foo` is nullish.
					!(
						id.parent.type === 'MemberExpression' &&
						id.parent.object === id &&
						!id.parent.optional
					) &&
					checks.some((check) => check.range[0] <= id.range[0] && id.range[1] <= check.range[1])
			);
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
				// An outer access also depends on the variables in an inner access, e.g. `$foo[$bar[i]]`.
				for (const { identifiers } of storeMemberAccessStack) identifiers.push(node);
			},
			"MemberExpression[object.type='Identifier'][object.name=/^\\$[^\\$]/]:exit"(
				node: StoreMemberExpression
			) {
				if (storeMemberAccessStack[0]?.node !== node) return;
				const { identifiers } = storeMemberAccessStack.shift()!;
				if (isWriteTarget(node)) return;

				for (const id of identifiers) {
					const variable = references.get(id)?.resolved;
					if (variable && isLocalScope(variable.scope)) {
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
						!node.computed &&
						//  method calls like {$foo.bar()}, because `bar` would lose `this`
						!isCalled(node) &&
						//  reads in event handlers, because a reactive variable is not updated right after a write to the store
						(runes || !isInDeferredFunction(node))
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
							!node.optional &&
							!isGuarded(node)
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

/** Checks whether the scope is in a block or a function. */
function isLocalScope(scope: Scope): boolean {
	return scope.type !== 'module' && scope.type !== 'global';
}

/**
 * Checks whether the node is in a function that runs after rendering, e.g. an event handler.
 * Callbacks of calls, e.g. `items.map((item) => ...)`, usually run while rendering.
 */
function isInDeferredFunction(node: TSESTree.Node): boolean {
	for (let current: TSESTree.Node | undefined = node; current; current = current.parent) {
		if (
			(current.type === 'ArrowFunctionExpression' || current.type === 'FunctionExpression') &&
			current.parent.type !== 'CallExpression'
		) {
			return true;
		}
	}
	return false;
}

/** Checks whether the member is called as a method. */
function isCalled(node: TSESTree.Node): boolean {
	const { parent } = node;
	switch (parent?.type) {
		case 'CallExpression':
			return parent.callee === node;
		case 'TaggedTemplateExpression':
			return parent.tag === node;
		case 'TSAsExpression':
		case 'TSTypeAssertion':
		case 'TSNonNullExpression':
		case 'TSSatisfiesExpression':
		case 'ChainExpression':
			return isCalled(parent);
		default:
			return false;
	}
}
