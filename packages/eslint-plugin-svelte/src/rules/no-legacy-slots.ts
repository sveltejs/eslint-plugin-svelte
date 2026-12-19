import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { keyword } from 'esutils';
import { createRule } from '../utils/index.js';
import { findAttribute, getStaticAttributeValue } from '../utils/ast-utils.js';

export default createRule('no-legacy-slots', {
	meta: {
		docs: {
			description: 'disallow slots in favor of snippets',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			slotElement: '`<slot>` is deprecated. Use `{@render ...}` instead.',
			slotAttribute:
				'Passing content with the `slot` attribute is deprecated. Use `{#snippet ...}` instead.',
			svelteFragment: '`<svelte:fragment>` is deprecated. Use `{#snippet ...}` instead.',
			letDirective: '`let:` directives are deprecated. Use snippet parameters instead.',
			slotsVariable:
				'`$$slots` is deprecated. Check whether the corresponding snippet prop was passed instead.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		const { sourceCode } = context;
		const slotElements: AST.SvelteElement[] = [];
		let isCustomElement = false;

		/** Prepares the fix that wraps the slotted element in a snippet. */
		function getSnippetFix(
			node: AST.SvelteElement,
			slotAttribute: AST.SvelteAttribute
		): ((fixer: Rule.RuleFixer) => IterableIterator<Rule.Fix>) | null {
			const component = node.parent as AST.SvelteElement;
			const name = getStaticAttributeValue(slotAttribute);
			const letDirectives = getLetDirectives(node);
			if (
				!name ||
				name === 'default' ||
				name === 'children' ||
				!keyword.isIdentifierES6(name, true) ||
				// `let:` on a slotted component has different scoping.
				(letDirectives.length > 0 && isComponent(node)) ||
				!isNameAvailable(component, node, name)
			) {
				return null;
			}

			const params: string[] = [];
			for (const directive of letDirectives) {
				const key = directive.key.name.name;
				if (!keyword.isIdentifierES6(key, true)) {
					return null;
				}
				const local = directive.expression ? sourceCode.getText(directive.expression) : key;
				params.push(key === local ? key : `${key}: ${local}`);
			}

			const open = `{#snippet ${name}(${params.length ? `{ ${params.join(', ')} }` : ''})}`;
			const close = '{/snippet}';

			if (isSpecial(node, 'svelte:fragment')) {
				const { endTag } = node;
				if (!endTag) {
					return null;
				}
				return function* (fixer) {
					yield fixer.replaceTextRange(node.startTag.range, open);
					yield fixer.replaceTextRange(endTag.range, close);
				};
			}
			return function* (fixer) {
				const indent = /^\s*/u.exec(sourceCode.lines[node.loc.start.line - 1])![0];
				yield fixer.insertTextBeforeRange(node.range, `${open}\n${indent}`);
				for (const attribute of [slotAttribute, ...letDirectives]) {
					const before = sourceCode.text.slice(0, attribute.range[0]);
					yield fixer.removeRange([before.trimEnd().length, attribute.range[1]]);
				}
				yield fixer.insertTextAfterRange(node.range, `\n${indent}${close}`);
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
						reference.identifier.name === name &&
						!reference.resolved?.defs.some((definition) =>
							component.children.some((child) => isInRange(definition.name.range, child.range))
						)
				)
			);
		}

		function getReferences(node: AST.SvelteElement) {
			return sourceCode.scopeManager.scopes
				.flatMap((scope) => scope.references)
				.filter((reference) => isInRange(reference.identifier.range, node.range));
		}

		return {
			SvelteElement(node) {
				if (isSpecial(node, 'svelte:options') && findAttribute(node, 'customElement')) {
					isCustomElement = true;
					return;
				}
				if (node.kind !== 'component' && node.name.name === 'slot') {
					slotElements.push(node);
				}

				const slotAttribute = findAttribute(node, 'slot');
				const isSlotted =
					slotAttribute && node.parent.type === 'SvelteElement' && isComponent(node.parent);
				if (isSlotted) {
					const isFragment = isSpecial(node, 'svelte:fragment');
					context.report({
						node: isFragment ? node.startTag : slotAttribute,
						messageId: isFragment ? 'svelteFragment' : 'slotAttribute',
						fix: getSnippetFix(node, slotAttribute)
					});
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
			Identifier(node: TSESTree.Identifier) {
				if (node.name === '$$slots') {
					context.report({ node, messageId: 'slotsVariable' });
				}
			},
			'Program:exit'() {
				// Custom elements use native slots.
				if (isCustomElement) {
					return;
				}
				for (const node of slotElements) {
					context.report({ node: node.startTag, messageId: 'slotElement' });
				}
			}
		};
	}
});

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

function isInRange(inner: [number, number], outer: [number, number]): boolean {
	return outer[0] <= inner[0] && inner[1] <= outer[1];
}
