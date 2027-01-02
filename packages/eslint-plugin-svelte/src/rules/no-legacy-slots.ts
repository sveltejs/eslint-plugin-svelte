import type { AST } from 'svelte-eslint-parser';
import type { Reference } from '@typescript-eslint/scope-manager';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { keyword } from 'esutils';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findShorthandAttribute,
	getStaticAttributeValue,
	isVoidHtmlElement
} from '../utils/ast-utils.js';
import { isCustomElementByConfig } from '../utils/svelte-context.js';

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
		/** The `variable` of each `bind:group={variable.value}`. */
		const groupBindingVariables: TSESTree.Identifier[] = [];
		let isCustomElement = isCustomElementByConfig(context);
		/** They are the same for all slotted elements of the file. */
		let identifiers: ReturnType<typeof collectIdentifiers> | undefined;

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
				hasNameConflict(component, node, name, letDirectives) ||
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
				)
			);
		}

		/** Collects the identifiers of all scopes. */
		function collectIdentifiers() {
			const { scopes } = sourceCode.scopeManager;
			const referencesByName = new Map<string, Reference['identifier'][]>();
			for (const scope of scopes) {
				for (const { identifier } of scope.references) {
					const references = referencesByName.get(identifier.name);
					if (references) {
						references.push(identifier);
					} else {
						referencesByName.set(identifier.name, [identifier]);
					}
				}
			}
			return {
				declaredIdentifiers: scopes.flatMap((scope) =>
					scope.variables.flatMap((variable) => variable.identifiers)
				),
				referencesByName
			};
		}

		/**
		 * Checks whether a variable could mean something else in the snippet.
		 * It only compares names, because `svelte-eslint-parser` can resolve variables in the
		 * attributes and the named slots of components to the wrong declaration.
		 */
		function hasNameConflict(
			component: AST.SvelteElement,
			node: AST.SvelteElement,
			name: string,
			letDirectives: AST.SvelteLetDirective[]
		): boolean {
			const { declaredIdentifiers, referencesByName } = (identifiers ??= collectIdentifiers());
			const declarations = declaredIdentifiers.filter((identifier) =>
				isInRange(identifier.range, node.range)
			);
			const parameters = declarations.filter(isParameter).map((identifier) => identifier.name);

			function isParameter(identifier: { range: [number, number] }): boolean {
				return letDirectives.some((directive) => isInRange(identifier.range, directive.range));
			}

			/** Checks for `name` and for `$name`, which reads the store `name`. */
			function isUsed(snippetName: string, target: AST.SvelteElement): boolean {
				const references = [
					...(referencesByName.get(snippetName) ?? []),
					...(referencesByName.get(`$${snippetName}`) ?? [])
				];
				return references.some(
					(identifier) =>
						isInRange(identifier.range, target.range) &&
						!(parameters.includes(snippetName) && isInRange(identifier.range, node.range))
				);
			}

			return (
				declarations.some(
					(identifier) => parameters.includes(identifier.name) && !isParameter(identifier)
				) ||
				// Svelte does not allow `bind:group` with snippet parameters.
				groupBindingVariables.some(
					(identifier) =>
						parameters.includes(identifier.name) && isInRange(identifier.range, node.range)
				) ||
				isUsed(name, component) ||
				// Slotted elements use the variables outside of the component, but snippets see each other.
				component.children.some(
					(child) => child.type === 'SvelteSnippetBlock' && isUsed(child.id.name, node)
				)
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

		return {
			SvelteStyleElement(node) {
				styleElements.push(node);
			},
			SvelteDirective(node) {
				if (node.kind === 'Binding' && node.key.name.name === 'group') {
					const root = getRootObject(node.expression);
					if (root?.type === 'Identifier') {
						groupBindingVariables.push(root);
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
