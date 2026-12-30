import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findVariable,
	getStaticAttributeValue,
	isHTMLElementLike
} from '../utils/ast-utils.js';
import { EVENT_NAMES } from '../utils/events.js';
import type { RuleContext, RuleFixer, SuggestionReportDescriptor } from '../types.js';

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

/** The event attributes that only `<svelte:window>` has. */
const WINDOW_EVENT_NAMES = [
	'onafterprint',
	'onbeforeinstallprompt',
	'onbeforeprint',
	'onbeforeunload',
	'ondevicelight',
	'ondevicemotion',
	'ondeviceorientation',
	'ondeviceorientationabsolute',
	'ondeviceproximity',
	'onhashchange',
	'onlanguagechange',
	'onoffline',
	'ononline',
	'onorientationchange',
	'onpagehide',
	'onpageshow',
	'onpaint',
	'onpopstate',
	'onrejectionhandled',
	'onstorage',
	'onunhandledrejection',
	'onunload',
	'onuserproximity'
];

/** The messages that only recommend `on` from `svelte/events`. It has a `once` option. */
const LISTENER_MESSAGES = ['capture', 'listener', 'forwardListener'];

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
			element:
				'`on:{{name}}` is deprecated. Use the event attribute `{{attribute}}` instead.{{note}}',
			touch:
				'`on:{{name}}` is deprecated. The event attribute `{{attribute}}` adds a passive listener, in which `preventDefault()` does nothing. If the handler needs it, use `on` from `svelte/events` with `{{options}}`. Otherwise use `{{attribute}}`.{{note}}',
			customElement:
				'`on:{{name}}` is deprecated. The event attribute `{{attribute}}` does not receive events that do not bubble, which are common on custom elements. Use `on` from `svelte/events` for them. Otherwise use `{{attribute}}`.{{note}}',
			disabled:
				'`on:{{name}}` is deprecated. While the element is disabled, the event attribute `{{attribute}}` does not receive events from its child elements. If the handler needs them, use `on` from `svelte/events`. Otherwise use `{{attribute}}`.{{note}}',
			customEvent:
				'`on:{{name}}` is deprecated. Use the event attribute `{{attribute}}` instead. The types of Svelte do not have it, so if an action or your own types declare `on:{{name}}`, also declare `{{attribute}}` there.{{note}}',
			capture:
				'`on:{{name}}` is deprecated. The types of Svelte do not have the event attribute `{{attribute}}`, so use `on` from `svelte/events` with `{{options}}` instead.{{note}}',
			listener:
				'`on:{{name}}` is deprecated and has no equivalent event attribute. Use `on` from `svelte/events`{{withOptions}} instead.{{note}}',
			forward:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop such as `{{attribute}}` and pass it on instead.{{note}}',
			forwardListener:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop and listen to the event with `on` from `svelte/events`{{withOptions}} instead.{{note}}',
			component:
				'Listening to component events with `on:{{name}}` is deprecated. Use a callback prop instead.{{note}}',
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
					const options = getListenerOptions(node, messageId);
					const data = {
						name: [node.key.name.name, ...node.key.modifiers].join('|'),
						attribute: getAttributeName(node),
						note: getModifierNote(node, messageId),
						options,
						withOptions: options && ` with \`${options}\``
					};

					const suggest: SuggestionReportDescriptor[] = [];
					if (elementDirectives.includes(node)) {
						if (canConvertElements) {
							suggest.push({
								messageId: elementDirectives.length > 1 ? 'useAttributes' : 'useAttribute',
								data,
								fix: (fixer) => elementDirectives.map((target) => convert(context, fixer, target))
							});
						}
					} else if (canConvert(context, node)) {
						suggest.push({
							messageId: 'useAttribute',
							data,
							fix: (fixer) => convert(context, fixer, node)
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
	if (!node.expression) {
		return PASSIVE_EVENTS.includes(node.key.name.name) ||
			(node.key.modifiers.includes('capture') && !hasTypedAttribute(node)) ||
			mayMissEvents(node)
			? 'forwardListener'
			: 'forward';
	}
	if (PASSIVE_EVENTS.includes(node.key.name.name)) {
		return 'touch';
	}
	if (!hasTypedAttribute(node)) {
		return node.key.modifiers.includes('capture') ? 'capture' : 'customEvent';
	}
	if (mayMissEvents(node)) {
		return 'customElement';
	}
	return mayMissChildEvents(node) ? 'disabled' : 'element';
}

/** Gets the options for `on` from `svelte/events` that do the same as the directive. */
function getListenerOptions(node: AST.SvelteEventHandlerDirective, messageId: string): string {
	const { modifiers } = node.key;
	const options: string[] = [];
	if (modifiers.includes('passive')) {
		options.push('passive: true');
	} else if (modifiers.includes('nonpassive') || messageId === 'touch') {
		options.push('passive: false');
	}
	if (modifiers.includes('capture')) {
		options.push('capture: true');
	}
	if (modifiers.includes('once') && LISTENER_MESSAGES.includes(messageId)) {
		options.push('once: true');
	}
	return options.length ? `{ ${options.join(', ')} }` : '';
}

/** Names the modifiers that the recommended replacement has no option for. */
function getModifierNote(node: AST.SvelteEventHandlerDirective, messageId: string): string {
	const options = ['capture', 'passive', 'nonpassive'];
	if (LISTENER_MESSAGES.includes(messageId)) {
		options.push('once');
	}
	const modifiers = node.key.modifiers.filter((modifier) => !options.includes(modifier));
	return modifiers.length
		? ` The handler has to do what these modifiers do: ${modifiers.map((modifier) => `\`${modifier}\``).join(', ')}.`
		: '';
}

/** Replaces the directive with an event attribute. */
function convert(
	context: RuleContext,
	fixer: RuleFixer,
	node: AST.SvelteEventHandlerDirective
): Rule.Fix {
	const { text } = context.sourceCode;
	const [, end] = node.range;
	// Svelte warns about quotes around the expression of an attribute on custom elements.
	const quoted = /^\s*=\s*(["'])(\{.*\})\1$/su.exec(text.slice(node.key.range[1], end));
	if (!quoted) {
		return fixer.replaceText(node.key, getAttributeName(node));
	}
	const isBeforeSeparator = [' ', '\t', '\r', '\n', '/', '>'].includes(text[end]);
	return fixer.replaceTextRange(
		[node.key.range[0], end],
		`${getAttributeName(node)}=${quoted[2]}${isBeforeSeparator ? '' : ' '}`
	);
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

/**
 * Checks whether the types of Svelte have the event attribute.
 * They have `onclickcapture`, but not `onmouseentercapture`. Actions and `svelteHTML` can declare
 * custom events such as `on:ready` without `onready`. Custom elements accept any attribute.
 */
function hasTypedAttribute(node: AST.SvelteEventHandlerDirective): boolean {
	const element = node.parent.parent;
	const attributeName = getAttributeName(node);
	return (
		isCustomElement(element) ||
		EVENT_NAMES.includes(attributeName) ||
		(element.type === 'SvelteElement' &&
			element.name.type === 'SvelteName' &&
			element.name.name === 'svelte:window' &&
			WINDOW_EVENT_NAMES.includes(attributeName))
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
		!hasTypedAttribute(node) ||
		mayMissEvents(node) ||
		mayMissChildEvents(node) ||
		isBindingEvent(node) ||
		(isSvelteElement(node.parent.parent) &&
			(!isKnownHTMLTag(node.parent) || !isFunction(context, node.expression)))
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

function isCustomElement(element: AST.SvelteStartTag['parent']): boolean {
	return (
		element.type === 'SvelteElement' && element.kind === 'html' && element.name.name.includes('-')
	);
}

function isSvelteElement(element: AST.SvelteStartTag['parent']): boolean {
	return (
		element.type === 'SvelteElement' &&
		element.kind === 'special' &&
		element.name.name === 'svelte:element'
	);
}

/** Checks whether `<svelte:element this={...}>` never renders a custom element. */
function isKnownHTMLTag(startTag: AST.SvelteStartTag): boolean {
	return startTag.attributes.some((attr) => {
		if (attr.type === 'SvelteAttribute') {
			// `<svelte:element this="div">`
			return attr.key.name === 'this' && getStaticAttributeValue(attr)?.includes('-') === false;
		}
		return attr.type === 'SvelteSpecialDirective' && isKnownTagName(attr.expression);
	});
}

function isKnownTagName(node: TSESTree.Expression): boolean {
	if (node.type === 'ConditionalExpression') {
		return isKnownTagName(node.consequent) && isKnownTagName(node.alternate);
	}
	return node.type === 'Literal' && !String(node.value).includes('-');
}

/**
 * Checks whether the expression is always a function.
 * `<svelte:element>` reads an event attribute when it renders, but a directive when the event fires.
 * So other values, such as `actions.click`, may not exist yet.
 */
function isFunction(context: RuleContext, node: TSESTree.Expression): boolean {
	if (node.type === 'Identifier') {
		const definition = findVariable(context, node)?.defs[0];
		return (
			definition?.type === 'FunctionName' ||
			(definition?.type === 'Variable' &&
				definition.parent.kind === 'const' &&
				definition.node.id.type === 'Identifier' &&
				isFunctionExpression(definition.node.init))
		);
	}
	return isFunctionExpression(node);
}

function isFunctionExpression(node: TSESTree.Expression | null): boolean {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

/**
 * Checks for delegated events on elements that are or may be custom elements.
 * Their events often do not bubble, so a delegated listener does not receive them.
 */
function mayMissEvents(node: AST.SvelteEventHandlerDirective): boolean {
	const element = node.parent.parent;
	if (element.type !== 'SvelteElement' || !isDelegated(node)) {
		return false;
	}
	return (
		findAttribute(element, 'is') != null ||
		isCustomElement(element) ||
		(isSvelteElement(element) && !isKnownHTMLTag(node.parent))
	);
}

/**
 * Checks for delegated events on elements that may be disabled.
 * Svelte skips the delegated handler of a disabled element if the event comes from a child element.
 * It only looks at the element itself, so a disabled `<fieldset>` around it does not matter.
 */
function mayMissChildEvents(node: AST.SvelteEventHandlerDirective): boolean {
	const element = node.parent.parent;
	return (
		isDelegated(node) &&
		// These cannot have child elements.
		!(
			element.type === 'SvelteElement' &&
			element.kind === 'html' &&
			['input', 'textarea'].includes(element.name.name)
		) &&
		node.parent.attributes.some(
			(attr) =>
				(attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
				attr.key.name.toLowerCase() === 'disabled'
		)
	);
}

function isDelegated(node: AST.SvelteEventHandlerDirective): boolean {
	return !node.key.modifiers.includes('capture') && DELEGATED_EVENTS.includes(node.key.name.name);
}

/**
 * Checks whether a binding of the element listens to the same event.
 * An event attribute can run before or after the binding in a different order than the directive.
 */
function isBindingEvent(node: AST.SvelteEventHandlerDirective): boolean {
	return node.parent.attributes.some(
		(attr) =>
			attr.type === 'SvelteDirective' &&
			attr.kind === 'Binding' &&
			(BINDING_EVENTS.get(attr.key.name.name)?.includes(node.key.name.name) ?? true)
	);
}
