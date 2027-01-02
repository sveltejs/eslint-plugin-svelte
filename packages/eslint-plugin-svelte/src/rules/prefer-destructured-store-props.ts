import type { TSESTree } from '@typescript-eslint/types';
import type { Scope, Variable } from '@typescript-eslint/scope-manager';
import { getPropertyName } from '@eslint-community/eslint-utils';
import type { AST } from 'svelte-eslint-parser';
import { keyword } from 'esutils';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import type { SuggestionReportDescriptor } from '../types.js';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findVariable,
	getStaticAttributeValue,
	isIn,
	isModuleScript
} from '../utils/ast-utils.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import { SVELTE_RUNES } from '../shared/runes.js';

type Identifier = TSESTree.Identifier | TSESTree.JSXIdentifier;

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

		/** The scope of each reference. It is built only if the file has a store member access. */
		let referenceScopes: Map<TSESTree.Node, Scope> | undefined,
			/** The scopes of blocks and functions by the name of their variables. */
			localScopesByName: Map<string, Scope[]> | undefined;
		/** The references in reactive assignments, e.g. `$: target = $store.prop` or `$: ({ target } = $store)`. */
		const reactiveAssignmentIds = new Map<Variable, Identifier[]>();

		function getReferenceScope(id: TSESTree.Identifier): Scope | null {
			if (!referenceScopes) {
				referenceScopes = new Map();
				for (const scope of context.sourceCode.scopeManager.scopes) {
					for (const reference of scope.references) {
						referenceScopes.set(reference.identifier, reference.from);
					}
				}
			}
			return referenceScopes.get(id) ?? null;
		}

		function getLocalScopes(name: string): Scope[] {
			if (!localScopesByName) {
				localScopesByName = new Map();
				for (const scope of context.sourceCode.scopeManager.scopes) {
					if (!isLocalScope(scope)) continue;
					for (const variableName of scope.set.keys()) {
						const scopes = localScopesByName.get(variableName);
						if (scopes) {
							scopes.push(scope);
						} else {
							localScopesByName.set(variableName, [scope]);
						}
					}
				}
			}
			return localScopesByName.get(name) ?? [];
		}

		function getReactiveAssignmentIds(variable: Variable): Identifier[] {
			let ids = reactiveAssignmentIds.get(variable);
			if (!ids) {
				ids = variable.references
					.map((reference) => reference.identifier)
					.filter((id) => {
						const value = id.parent?.type === 'MemberExpression' ? id.parent : id;
						return (
							value.parent?.type === 'AssignmentExpression' &&
							value.parent.parent?.type === 'ExpressionStatement'
						);
					});
				reactiveAssignmentIds.set(variable, ids);
			}
			return ids;
		}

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

			for (const id of getReactiveAssignmentIds(storeVar)) {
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

		/** Checks whether a block or a function around the given node has a variable with the given name. */
		function hasLocalVariable(name: string, node: StoreMemberExpression) {
			return getLocalScopes(name).some(
				(scope) => scope.block.range[0] <= node.range[0] && node.range[1] <= scope.block.range[1]
			);
		}

		/** Finds the scope of the local variable (e.g. an `{#each}` item) that the given name refers to at the given identifier. */
		function findLocalScopeAt(name: string, id: TSESTree.Identifier): Scope | null {
			// `{#each $foo.bar as { id }}` is in the range of the `{#each}` scope, but `id` is not defined at `$foo.bar`.
			let scope = getReferenceScope(id);
			while (scope && (!scope.set.has(name) || isOutsideLetScope(scope, id))) {
				scope = scope.upper;
			}
			return scope && isLocalScope(scope) ? scope : null;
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
					const scope = findLocalScopeAt(id.name, id);
					// The parameters of a function in the member expression move together with it.
					if (scope && !isIn(scope.block, node)) {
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
						//  names that a block also uses like {#each items as { bar }}{$foo.bar}{/each}
						!hasLocalVariable(node.property.name, node) &&
						//  stores that a block hides like {#each $foo.bar as foo}. Svelte 3/4 allows it
						!hasLocalVariable(store.slice(1), node)
					) {
						for (const variable of new Set(findReactiveVariable(node.object, node.property.name))) {
							if (findLocalScopeAt(variable.name, node.object)) continue;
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
							scriptEndTag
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
									while (hasTopLevelVariable(varName) || hasLocalVariable(varName, node)) {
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
 * Checks whether the scope has the `let:` variables of a component, and the node is in the props or a named slot of that component.
 * The variables are only defined in the default slot, unless the component itself is in a named slot.
 * In Svelte 3 they are also defined in the named slots.
 */
function isOutsideLetScope(scope: Scope, node: TSESTree.Node): boolean {
	const element = scope.block as TSESTree.Node | AST.SvelteElement;
	return (
		element.type === 'SvelteElement' &&
		(element.kind === 'component' ||
			(element.kind === 'special' &&
				['svelte:component', 'svelte:self'].includes(element.name.name))) &&
		!findAttribute(element, 'slot') &&
		(node.range[1] <= element.startTag.range[1] ||
			(!SVELTE_VERSION.startsWith('3.') &&
				element.children.some(
					(child) =>
						child.type === 'SvelteElement' &&
						isInNamedSlot(child) &&
						child.range[0] <= node.range[0] &&
						node.range[1] <= child.range[1]
				)))
	);
}

/** Checks whether the element has a `slot` attribute for a slot other than the default one. */
function isInNamedSlot(element: AST.SvelteElement): boolean {
	const attribute = findAttribute(element, 'slot');
	return Boolean(
		attribute?.type === 'SvelteAttribute' && getStaticAttributeValue(attribute) !== 'default'
	);
}
