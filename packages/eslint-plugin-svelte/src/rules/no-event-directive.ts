import type { AST } from 'svelte-eslint-parser';
import { createRule } from '../utils/index.js';
import { isHTMLElementLike } from '../utils/ast-utils.js';

/** Svelte adds passive listeners for these event attributes, but not for `on:` directives. */
const PASSIVE_EVENTS = ['touchstart', 'touchmove'];

const COMPONENT_LIKE_ELEMENTS = ['svelte:component', 'svelte:self'];

export default createRule('no-event-directive', {
	meta: {
		docs: {
			description: 'disallow `on:` directives in favor of event attributes and callback props',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			element: '`on:{{name}}` is deprecated. Use the event attribute `{{attribute}}` instead.',
			forward:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop such as `{{attribute}}` and pass it on instead.',
			component:
				'Listening to component events with `on:{{name}}` is deprecated. Use a callback prop instead.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		const directives: AST.SvelteEventHandlerDirective[] = [];

		return {
			SvelteDirective(node) {
				if (node.kind === 'EventHandler') {
					directives.push(node);
				}
			},
			'Program:exit'() {
				// Svelte throws an error if `on:` directives and event attributes are mixed on elements,
				// so fix either all directives on elements or none of them.
				const canFixElements = directives
					.filter((node) => isHTMLElementLike(node.parent.parent))
					.every(canConvert);

				for (const node of directives) {
					const element = node.parent.parent;
					const name = node.key.name.name;
					context.report({
						node,
						messageId: !node.expression
							? 'forward'
							: isComponent(element)
								? 'component'
								: 'element',
						data: { name, attribute: getAttributeName(node) },
						fix: (fixer) =>
							(isHTMLElementLike(element) ? canFixElements : canConvert(node))
								? fixer.replaceText(node.key, getAttributeName(node))
								: null
					});
				}
			}
		};
	}
});

function isComponent(element: AST.SvelteStartTag['parent']): boolean {
	return (
		element.type === 'SvelteElement' &&
		(element.kind === 'component' ||
			(element.kind === 'special' && COMPONENT_LIKE_ELEMENTS.includes(element.name.name)))
	);
}

function getAttributeName(node: AST.SvelteEventHandlerDirective): string {
	const capture = node.key.modifiers.includes('capture') ? 'capture' : '';
	return `on${node.key.name.name}${capture}`;
}

/** Checks whether the directive can be replaced with an event attribute without changing behavior. */
function canConvert(node: AST.SvelteEventHandlerDirective): boolean {
	const name = node.key.name.name;
	if (
		!node.expression ||
		isComponent(node.parent.parent) ||
		node.key.modifiers.some((modifier) => modifier !== 'capture') ||
		PASSIVE_EVENTS.includes(name) ||
		// Svelte reads the `capture` suffix of an event attribute as the `capture` option.
		(name.endsWith('capture') && !/^(?:got|lost)pointercapture$/u.test(name))
	) {
		return false;
	}
	const attributeName = getAttributeName(node);
	return node.parent.attributes.every((other) => {
		if (other === node) return true;
		// The spread object may have the same attribute.
		if (other.type === 'SvelteSpreadAttribute') return false;
		if (other.type === 'SvelteAttribute' || other.type === 'SvelteShorthandAttribute') {
			return other.key.name !== attributeName;
		}
		return !(
			other.type === 'SvelteDirective' &&
			other.kind === 'EventHandler' &&
			getAttributeName(other) === attributeName
		);
	});
}
