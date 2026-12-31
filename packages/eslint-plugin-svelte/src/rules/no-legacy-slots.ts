import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { Rule } from 'eslint';
import { keyword } from 'esutils';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findShorthandAttribute,
	findVariable,
	getStaticAttributeValue,
	isVoidHtmlElement
} from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';

/** Names that `keyword.isIdentifierES6` accepts, but that cannot be declared in a module. */
const RESTRICTED_NAMES = ['arguments', 'await', 'eval'];

export default createRule('no-legacy-slots', {
	meta: {
		docs: {
			description: 'disallow slots in favor of snippets',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			slotElement: '`<slot>` is deprecated. Use `{@render ...}` instead.',
			slotAttribute:
				'Passing content with the `slot` attribute is deprecated. Use `{#snippet ...}` instead.',
			svelteFragment: '`<svelte:fragment>` is deprecated. Use `{#snippet ...}` instead.',
			letDirective: '`let:` directives are deprecated. Use snippet parameters instead.',
			slotsVariable:
				'`$$slots` is deprecated. Check whether the corresponding snippet prop was passed instead.',
			useSnippet:
				'Use `{#snippet {{name}}(...)}`. The component also receives it as the prop `{{name}}`.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'], svelteFileTypes: ['.svelte'] }]
	},
	create(context) {
		const { sourceCode } = context;
		const slotElements: AST.SvelteElement[] = [];
		const styleElements: AST.SvelteStyleElement[] = [];
		const slotAttributes: { element: AST.SvelteElement; attribute: AST.SvelteAttribute }[] = [];
		/** The nodes that may declare the variable of `bind:group={variable.value}`. */
		const groupBindingDeclarations = new Set<unknown>();
		let isCustomElement = isCustomElementByConfig(context);

		/** Prepares the suggestion that wraps the slotted element in a snippet. */
		function getSnippetFix(
			node: AST.SvelteElement,
			slotAttribute: AST.SvelteAttribute
		): ((fixer: Rule.RuleFixer) => IterableIterator<Rule.Fix>) | null {
			const component = node.parent as AST.SvelteElement;
			const name = getStaticAttributeValue(slotAttribute);
			const letDirectives = getLetDirectives(node);
			const { endTag, startTag } = node;
			if (
				!name ||
				name === 'default' ||
				name === 'children' ||
				!isDeclarableName(name) ||
				// The snippet would end up inside an element that has no end tag.
				component.children.some(
					(child) => child.type === 'SvelteElement' && isImplicitlyClosed(child)
				) ||
				// `[slot="..."]` selectors need the attribute.
				styleElements.some((style) => /\[\s*slot\b/iu.test(sourceCode.getText(style))) ||
				// `let:` on a slotted component has different scoping.
				(letDirectives.length > 0 && isComponent(node)) ||
				// Snippets can use the variables that these declare, but slotted elements cannot.
				getLetDirectives(component).length > 0 ||
				hasConstTag(component) ||
				component.children.some((child) => child.type === 'SvelteDeclarationTag') ||
				usesSiblingSnippetName(component, node) ||
				// Svelte does not allow `bind:group` with snippet parameters.
				(letDirectives.length > 0 && groupBindingDeclarations.has(node)) ||
				// Svelte allows only slotted elements next to `slot="default"`.
				component.children.some(
					(child) => child.type === 'SvelteElement' && getSlotName(child) === 'default'
				) ||
				// Elements can only have `{@const}` children if they have the `slot` attribute.
				(!isSpecial(node, 'svelte:fragment') && !isComponent(node) && hasConstTag(node)) ||
				!isNameAvailable(component, node, name)
			) {
				return null;
			}

			const params: string[] = [];
			for (const directive of letDirectives) {
				const key = directive.key.name.name;
				if (!isDeclarableName(key) || hasComment(directive)) {
					return null;
				}
				const local = directive.expression ? sourceCode.getText(directive.expression) : key;
				params.push(key === local ? key : `${key}: ${local}`);
			}

			const open = `{#snippet ${name}(${params.length ? `{ ${params.join(', ')} }` : ''})}`;
			const close = '{/snippet}';

			if (isSpecial(node, 'svelte:fragment')) {
				const lastChild = node.children.at(-1);
				if (
					!endTag ||
					hasComment(startTag) ||
					// `</svelte:fragment>` also closes this element, but `{/snippet}` does not.
					(lastChild?.type === 'SvelteElement' && isImplicitlyClosed(lastChild))
				) {
					return null;
				}
				return function* (fixer) {
					yield fixer.replaceTextRange(startTag.range, open);
					yield fixer.replaceTextRange(endTag.range, close);
				};
			}
			return function* (fixer) {
				yield fixer.insertTextBeforeRange(node.range, open);
				for (const attribute of [slotAttribute, ...letDirectives]) {
					yield removeAttribute(fixer, node, attribute);
				}
				yield fixer.insertTextAfterRange(node.range, close);
			};
		}

		/**
		 * Checks whether a snippet with the given name can be added to the component.
		 * The snippet is a variable in the component's children and a prop of the component.
		 */
		function isNameAvailable(
			component: AST.SvelteElement,
			node: AST.SvelteElement,
			name: string
		): boolean {
			return (
				!component.startTag.attributes.some(
					(attr) =>
						// The spread object may have the same prop.
						attr.type === 'SvelteSpreadAttribute' ||
						((attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
							attr.key.name === name) ||
						(attr.type === 'SvelteDirective' &&
							attr.kind === 'Binding' &&
							attr.key.name.name === name)
				) &&
				!component.children.some(
					(child) =>
						(child.type === 'SvelteSnippetBlock' && child.id.name === name) ||
						(child !== node && child.type === 'SvelteElement' && getSlotName(child) === name)
				) &&
				// Variables declared inside the children, such as those of `let:`, shadow the snippet.
				!getReferences(component).some(
					(reference) =>
						// `$name` reads the store `name`.
						(reference.identifier.name === name || reference.identifier.name === `$${name}`) &&
						!component.children.some((child) => isDeclaredIn(reference.resolved, child))
				)
			);
		}

		/**
		 * Checks whether the element uses a name that a snippet of the component also declares.
		 * Slotted elements use the variable outside of the component, but snippets see each other.
		 */
		function usesSiblingSnippetName(
			component: AST.SvelteElement,
			node: AST.SvelteElement
		): boolean {
			const names = component.children.flatMap((child) =>
				child.type === 'SvelteSnippetBlock' ? [child.id.name, `$${child.id.name}`] : []
			);
			return getReferences(node).some(
				(reference) =>
					names.includes(reference.identifier.name) && !isDeclaredIn(reference.resolved, node)
			);
		}

		/** Takes the attribute out of the start tag without joining the text around it. */
		function removeAttribute(
			fixer: Rule.RuleFixer,
			node: AST.SvelteElement,
			attribute: AST.SvelteAttribute | AST.SvelteLetDirective
		): Rule.Fix {
			const { text } = sourceCode;
			const { attributes } = node.startTag;
			const previous = attributes[attributes.indexOf(attribute) - 1] ?? node.name;
			const [start, end] = attribute.range;
			// There may be a comment before the attribute.
			const isAfterSpace = text.slice(previous.range[1], start).trim() === '';
			const isBeforeSeparator = [' ', '\t', '\r', '\n', '/', '>'].includes(text[end]);
			return fixer.replaceTextRange(
				[isAfterSpace ? previous.range[1] : start, end],
				isBeforeSeparator ? '' : ' '
			);
		}

		function hasComment(node: AST.SvelteStartTag | AST.SvelteLetDirective): boolean {
			const text = sourceCode.getText(node);
			return text.includes('/*') || text.includes('//');
		}

		function getReferences(node: AST.SvelteElement) {
			return sourceCode.scopeManager.scopes
				.flatMap((scope) => scope.references)
				.filter((reference) => isInRange(reference.identifier.range, node.range));
		}

		return {
			SvelteStyleElement(node) {
				styleElements.push(node);
			},
			SvelteDirective(node) {
				if (node.kind === 'Binding' && node.key.name.name === 'group') {
					const root = getRootObject(node.expression);
					const variable = root?.type === 'Identifier' && findVariable(context, root);
					for (const definition of variable ? variable.defs : []) {
						groupBindingDeclarations.add(definition.node);
						if (isComponentLet(definition)) {
							// The variable may come from any element around the binding instead.
							let ancestor: AST.SvelteNode | null = node.parent;
							while (ancestor) {
								groupBindingDeclarations.add(ancestor);
								ancestor = ancestor.parent as AST.SvelteNode | null;
							}
						}
					}
				}
			},
			SvelteElement(node) {
				const customElement =
					isSpecial(node, 'svelte:options') && findAttribute(node, 'customElement');
				if (customElement && !isNull(customElement)) {
					isCustomElement = true;
				}
				if (node.kind !== 'component' && node.name.name === 'slot' && !isInShadowRoot(node)) {
					slotElements.push(node);
				}

				const slotAttribute = findAttribute(node, 'slot');
				const isSlotted =
					slotAttribute && node.parent.type === 'SvelteElement' && isComponent(node.parent);
				if (isSlotted) {
					slotAttributes.push({ element: node, attribute: slotAttribute });
					return;
				}
				if (isSpecial(node, 'svelte:fragment')) {
					context.report({ node: node.startTag, messageId: 'svelteFragment' });
					return;
				}
				const letDirectives = getLetDirectives(node);
				if (letDirectives.length) {
					context.report({ node: letDirectives[0], messageId: 'letDirective' });
				}
			},
			'Program:exit'() {
				for (const { element, attribute } of slotAttributes) {
					const isFragment = isSpecial(element, 'svelte:fragment');
					const fix = getSnippetFix(element, attribute);
					context.report({
						node: isFragment ? element.startTag : attribute,
						messageId: isFragment ? 'svelteFragment' : 'slotAttribute',
						suggest: fix && [
							{
								messageId: 'useSnippet',
								data: { name: getStaticAttributeValue(attribute)! },
								fix
							}
						]
					});
				}
				// Custom elements use native slots.
				if (isCustomElement) {
					return;
				}
				const slotsVariable = sourceCode.scopeManager.globalScope?.set.get('$$slots');
				for (const { identifier } of slotsVariable?.references ?? []) {
					context.report({
						node: identifier as TSESTree.Identifier,
						messageId: 'slotsVariable'
					});
				}
				for (const node of slotElements) {
					context.report({ node: node.startTag, messageId: 'slotElement' });
				}
			}
		};
	}
});

/** Checks `compilerOptions.customElement` of the Svelte config, which can be a function. */
function isCustomElementByConfig(context: RuleContext): boolean {
	const customElement: unknown =
		context.sourceCode.parserServices.svelteParseContext?.svelteConfig?.compilerOptions
			?.customElement;
	return Boolean(
		typeof customElement === 'function'
			? customElement({ filename: context.filename })
			: customElement
	);
}

/** Checks for `customElement={null}`, which Svelte ignores. */
function isNull(attribute: AST.SvelteAttribute): boolean {
	const [value] = attribute.value;
	return (
		value?.type === 'SvelteMustacheTag' &&
		value.expression.type === 'Literal' &&
		value.expression.raw === 'null'
	);
}

function isSpecial(node: AST.SvelteElement, name: string): node is AST.SvelteSpecialElement {
	return node.kind === 'special' && node.name.name === name;
}

function isComponent(node: AST.SvelteElement): boolean {
	return (
		node.kind === 'component' ||
		isSpecial(node, 'svelte:component') ||
		isSpecial(node, 'svelte:self')
	);
}

function getSlotName(node: AST.SvelteElement): string | null {
	const attribute = findAttribute(node, 'slot');
	return attribute && getStaticAttributeValue(attribute);
}

function getLetDirectives(node: AST.SvelteElement): AST.SvelteLetDirective[] {
	return node.startTag.attributes.filter(
		(attr): attr is AST.SvelteLetDirective => attr.type === 'SvelteDirective' && attr.kind === 'Let'
	);
}

/** Gets `a` of `a.b.c`. Svelte ignores the TypeScript syntax in between. */
function getRootObject(
	node: AST.SvelteBindingDirective['expression']
): AST.SvelteBindingDirective['expression'] {
	switch (node?.type) {
		case 'MemberExpression':
			return getRootObject(node.object);
		case 'TSNonNullExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSTypeAssertion':
			return getRootObject(node.expression);
		default:
			return node;
	}
}

/** Checks whether the variable is certainly declared inside the node. */
function isDeclaredIn(variable: Variable | null, node: AST.SvelteNode): boolean {
	return Boolean(
		variable?.defs.some(
			(definition) => isInRange(definition.name.range, node.range) && !isComponentLet(definition)
		)
	);
}

/**
 * Checks for variables of `let:` on a component. Some versions of `svelte-eslint-parser` also use
 * them for the attributes and the named slots of the component, but Svelte does not.
 */
function isComponentLet(definition: Variable['defs'][number]): boolean {
	const node = definition.node as unknown as AST.SvelteNode;
	return node.type === 'SvelteElement' && isComponent(node);
}

/** Checks for `<template shadowrootmode="open">` around the element. Its `<slot>`s are native. */
function isInShadowRoot(node: AST.SvelteElement): boolean {
	let ancestor: AST.SvelteNode | null = node.parent;
	while (ancestor) {
		if (
			ancestor.type === 'SvelteElement' &&
			ancestor.kind === 'html' &&
			(findAttribute(ancestor, 'shadowrootmode') ||
				findShorthandAttribute(ancestor, 'shadowrootmode'))
		) {
			return true;
		}
		ancestor = ancestor.parent as AST.SvelteNode | null;
	}
	return false;
}

function isImplicitlyClosed(node: AST.SvelteElement): boolean {
	return !node.endTag && !node.startTag.selfClosing && !isVoidHtmlElement(node);
}

function hasConstTag(node: AST.SvelteElement): boolean {
	return node.children.some((child) => child.type === 'SvelteConstTag');
}

/** Checks whether Svelte accepts the name for snippets and snippet parameters. */
function isDeclarableName(name: string): boolean {
	return (
		keyword.isIdentifierES6(name, true) &&
		!RESTRICTED_NAMES.includes(name) &&
		// Svelte reserves this prefix for runes and stores.
		!name.startsWith('$')
	);
}

function isInRange(inner: [number, number], outer: [number, number]): boolean {
	return outer[0] <= inner[0] && inner[1] <= outer[1];
}
