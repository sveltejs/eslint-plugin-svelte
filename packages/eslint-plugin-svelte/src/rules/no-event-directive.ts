import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findVariable,
	getStaticAttributeValue,
	isHTMLElementLike
} from '../utils/ast-utils.js';
import type { RuleContext, SuggestionReportDescriptor } from '../types.js';

/** Svelte adds passive listeners for these event attributes, but not for `on:` directives. */
const PASSIVE_EVENTS = ['touchstart', 'touchmove'];

/** Svelte listens to these event attributes on the root, and to `on:` directives on the element. */
const DELEGATED_EVENTS = [
	'beforeinput',
	'click',
	'change',
	'dblclick',
	'contextmenu',
	'focusin',
	'focusout',
	'input',
	'keydown',
	'keyup',
	'mousedown',
	'mousemove',
	'mouseout',
	'mouseover',
	'mouseup',
	'pointerdown',
	'pointermove',
	'pointerout',
	'pointerover',
	'pointerup',
	'touchend',
	'touchmove',
	'touchstart'
];

/** The events that `bind:` listens to. Bindings that are not in this list may use any event. */
const BINDING_EVENTS = new Map([
	['this', []],
	['clientWidth', []],
	['clientHeight', []],
	['offsetWidth', []],
	['offsetHeight', []],
	['value', ['input', 'change']],
	['checked', ['change']],
	['group', ['change']],
	['files', ['change']],
	['indeterminate', ['change']],
	['innerHTML', ['input']],
	['innerText', ['input']],
	['textContent', ['input']],
	['focused', ['focus', 'blur']],
	['open', ['toggle']]
] as [string, string[]][]);

/** Svelte rejects these characters in attribute names, and warns about `:`. */
const ILLEGAL_ATTRIBUTE_CHARACTER = /[!#$%&()*+:;?@[\]^{|}~]/u;

const COMPONENT_LIKE_ELEMENTS = ['svelte:component', 'svelte:self'];

export default createRule('no-event-directive', {
	meta: {
		docs: {
			description: 'disallow `on:` directives in favor of event attributes and callback props',
			category: 'Best Practices',
			recommended: false
		},
		hasSuggestions: true,
		schema: [],
		messages: {
			element: '`on:{{name}}` is deprecated. Use the event attribute `{{attribute}}` instead.',
			touch:
				'`on:{{name}}` is deprecated. The event attribute `{{attribute}}` adds a passive listener, in which `preventDefault()` does nothing. If the handler needs it, use `on` from `svelte/events` with `{ passive: false }`. Otherwise use `{{attribute}}`.',
			forward:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop such as `{{attribute}}` and pass it on instead.',
			listener:
				'`on:{{name}}` is deprecated and has no equivalent event attribute. Use `on` from `svelte/events` instead.',
			forwardListener:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop and listen to the event with `on` from `svelte/events` instead.',
			component:
				'Listening to component events with `on:{{name}}` is deprecated. Use a callback prop instead.',
			useAttribute:
				'Use the event attribute `{{attribute}}`. It can run in a different order than `on:{{name}}`.',
			useAttributes:
				'Use event attributes for all `on:` directives on elements in this file. They can run in a different order.'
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
				// so the suggestion changes either all directives on elements or none of them.
				const elementDirectives = directives.filter((node) =>
					isHTMLElementLike(node.parent.parent)
				);
				const canConvertElements = elementDirectives.every((node) => canConvert(context, node));

				for (const node of directives) {
					const messageId = getMessageId(node);
					const name =
						messageId === 'listener' || messageId === 'forwardListener'
							? [node.key.name.name, ...node.key.modifiers].join('|')
							: node.key.name.name;
					const data = { name, attribute: getAttributeName(node) };

					const suggest: SuggestionReportDescriptor[] = [];
					if (elementDirectives.includes(node)) {
						if (canConvertElements) {
							suggest.push({
								messageId: elementDirectives.length > 1 ? 'useAttributes' : 'useAttribute',
								data,
								fix: (fixer) =>
									elementDirectives.map((target) =>
										fixer.replaceText(target.key, getAttributeName(target))
									)
							});
						}
					} else if (canConvert(context, node)) {
						suggest.push({
							messageId: 'useAttribute',
							data,
							fix: (fixer) => fixer.replaceText(node.key, getAttributeName(node))
						});
					}
					context.report({ node, messageId, data, suggest });
				}
			}
		};
	}
});

function getMessageId(node: AST.SvelteEventHandlerDirective) {
	if (isComponent(node.parent.parent)) {
		return node.expression ? 'component' : 'forward';
	}
	if (!hasEquivalentAttribute(node)) {
		return node.expression ? 'listener' : 'forwardListener';
	}
	if (PASSIVE_EVENTS.includes(node.key.name.name)) {
		return node.expression ? 'touch' : 'forwardListener';
	}
	return node.expression ? 'element' : 'forward';
}

/** Checks whether an event attribute can listen to the same event with the same options. */
function hasEquivalentAttribute(node: AST.SvelteEventHandlerDirective): boolean {
	const name = node.key.name.name;
	const { modifiers } = node.key;
	return !(
		ILLEGAL_ATTRIBUTE_CHARACTER.test(name) ||
		// Svelte reads the `capture` suffix of an event attribute as the `capture` option.
		(name.endsWith('capture') && !/^(?:got|lost)pointercapture$/u.test(name)) ||
		modifiers.includes('passive') ||
		modifiers.includes('nonpassive')
	);
}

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

/** Checks whether an event attribute is valid here and is not known to behave differently. */
function canConvert(context: RuleContext, node: AST.SvelteEventHandlerDirective): boolean {
	const attributeName = getAttributeName(node);
	if (
		!node.expression ||
		isComponent(node.parent.parent) ||
		!hasEquivalentAttribute(node) ||
		node.key.modifiers.some((modifier) => modifier !== 'capture') ||
		PASSIVE_EVENTS.includes(node.key.name.name) ||
		// Svelte rejects sequence expressions without parentheses in attributes.
		node.expression.type === 'SequenceExpression' ||
		isGlobalEventReference(context, node.expression, attributeName) ||
		isReadTooEarly(node, node.expression) ||
		isDelegatedOnCustomElement(node) ||
		runsBeforeBinding(node)
	) {
		return false;
	}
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

/** Svelte warns about `onclick={onclick}` if `onclick` is not declared in the component. */
function isGlobalEventReference(
	context: RuleContext,
	expression: TSESTree.Expression,
	attributeName: string
): boolean {
	return (
		expression.type === 'Identifier' &&
		expression.name === attributeName &&
		!findVariable(context, expression)?.defs.length
	);
}

/**
 * `<svelte:element>` reads the value of an event attribute when it renders, but the value of a
 * directive when the event fires. So `actions.click` may not exist yet and `create()` runs too early.
 */
function isReadTooEarly(
	node: AST.SvelteEventHandlerDirective,
	expression: TSESTree.Expression
): boolean {
	const element = node.parent.parent;
	return (
		element.type === 'SvelteElement' &&
		element.kind === 'special' &&
		element.name.name === 'svelte:element' &&
		!['ArrowFunctionExpression', 'FunctionExpression', 'Identifier'].includes(expression.type)
	);
}

/** Events of custom elements often do not bubble, so a delegated listener does not receive them. */
function isDelegatedOnCustomElement(node: AST.SvelteEventHandlerDirective): boolean {
	const element = node.parent.parent;
	if (
		element.type !== 'SvelteElement' ||
		node.key.modifiers.includes('capture') ||
		!DELEGATED_EVENTS.includes(node.key.name.name)
	) {
		return false;
	}
	if (element.kind === 'html') {
		return element.name.name.includes('-') || findAttribute(element, 'is') != null;
	}
	const thisAttribute = findAttribute(element, 'this');
	const tag = thisAttribute && getStaticAttributeValue(thisAttribute);
	return (
		tag?.includes('-') ||
		node.parent.attributes.some(
			(attr) =>
				attr.type === 'SvelteSpecialDirective' &&
				attr.expression.type === 'Literal' &&
				String(attr.expression.value).includes('-')
		)
	);
}

/**
 * A directive before a binding runs before the binding updates the variable,
 * but an event attribute always runs after it.
 */
function runsBeforeBinding(node: AST.SvelteEventHandlerDirective): boolean {
	const { attributes } = node.parent;
	return attributes
		.slice(attributes.indexOf(node))
		.some(
			(attr) =>
				attr.type === 'SvelteDirective' &&
				attr.kind === 'Binding' &&
				(BINDING_EVENTS.get(attr.key.name.name)?.includes(node.key.name.name) ?? true)
		);
}
