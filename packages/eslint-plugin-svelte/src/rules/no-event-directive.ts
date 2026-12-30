import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import { createRule } from '../utils/index.js';
import {
	findAttribute,
	findShorthandAttribute,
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

/** The messages that recommend an event attribute. */
const ATTRIBUTE_MESSAGES = ['element', 'forward'];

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
				'`on:{{name}}` is deprecated. Use the event attribute `{{attribute}}` instead.{{notes}}',
			capture:
				'`on:{{name}}` is deprecated. The types of Svelte do not have the event attribute `{{attribute}}`, so use `on` from `svelte/events` with `{{options}}` instead.{{notes}}',
			listener:
				'`on:{{name}}` is deprecated and has no equivalent event attribute. Use `on` from `svelte/events`{{withOptions}} instead.{{notes}}',
			forward:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop such as `{{attribute}}` and pass it on instead.{{notes}}',
			forwardListener:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop and listen to the event with `on` from `svelte/events`{{withOptions}} instead.{{notes}}',
			component:
				'Listening to component events with `on:{{name}}` is deprecated. Use a callback prop instead.{{notes}}',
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
				const notes = new Map(directives.map((node) => [node, getNotes(context, node)]));

				/** The notes name every problem with the attribute, so messages and suggestions agree. */
				function canConvert(node: AST.SvelteEventHandlerDirective): boolean {
					return getMessageId(node) === 'element' && !notes.get(node)!.length;
				}

				const canConvertElements = elementDirectives.every(canConvert);

				for (const node of directives) {
					const messageId = getMessageId(node);
					const isInGroup = elementDirectives.length > 1 && elementDirectives.includes(node);
					const nodeNotes = [...notes.get(node)!];
					if (isInGroup && !canConvertElements && ATTRIBUTE_MESSAGES.includes(messageId)) {
						nodeNotes.push(
							'Svelte does not allow mixing both syntaxes, so change all `on:` directives on elements in this file together.'
						);
					}
					const options = getListenerOptions(node, messageId);
					const data = {
						name: [node.key.name.name, ...node.key.modifiers].join('|'),
						attribute: getAttributeName(node),
						notes: nodeNotes.map((note) => ` ${note}`).join(''),
						options,
						withOptions: formatOptions(options)
					};

					const suggest: SuggestionReportDescriptor[] = [];
					if (elementDirectives.includes(node) ? canConvertElements : canConvert(node)) {
						const targets = isInGroup ? elementDirectives : [node];
						suggest.push({
							messageId: isInGroup ? 'useAttributes' : 'useAttribute',
							data,
							fix: (fixer) => targets.map((target) => convert(context, fixer, target))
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
	if (node.key.modifiers.includes('capture') && !hasTypedAttribute(node)) {
		return node.expression ? 'capture' : 'forwardListener';
	}
	return node.expression ? 'element' : 'forward';
}

/**
 * Lists what users have to know when they follow the message.
 * There is only a suggestion if there are none, so everything that prevents one has to be here.
 */
function getNotes(context: RuleContext, node: AST.SvelteEventHandlerDirective): string[] {
	const messageId = getMessageId(node);
	const notes = ATTRIBUTE_MESSAGES.includes(messageId) ? getAttributeWarnings(context, node) : [];
	if (!LISTENER_MESSAGES.includes(messageId) && hasDuplicate(node)) {
		notes.push(
			'There is more than one handler for this event, but an attribute can only be set once. Combine the handlers in one function.'
		);
	}
	const modifiers = getHandlerModifiers(node, messageId);
	if (modifiers.length) {
		const list = modifiers.map((modifier) => `\`${modifier}\``).join(', ');
		notes.push(`The handler has to do what these modifiers do: ${list}.`);
	}
	return notes;
}

/** Lists how the event attribute can behave differently than the directive. */
function getAttributeWarnings(
	context: RuleContext,
	node: AST.SvelteEventHandlerDirective
): string[] {
	const name = node.key.name.name;
	const attributeName = getAttributeName(node);
	const element = node.parent.parent;
	const hasSpread = node.parent.attributes.some((attr) => attr.type === 'SvelteSpreadAttribute');
	if (isComponent(element)) {
		return [];
	}
	const warnings: string[] = [];
	if (PASSIVE_EVENTS.includes(name)) {
		warnings.push(
			'The attribute adds a passive listener, in which `preventDefault()` does nothing.'
		);
	}
	if (isDelegated(node) && (mayBeCustomElement(node.parent) || hasIsAttribute(node.parent))) {
		warnings.push(
			'The attribute does not receive events that do not bubble, which are common on custom elements.'
		);
	}
	if (isDelegated(node) && mayBeDisabledWithChildren(node.parent)) {
		warnings.push(
			'The attribute does not receive events from child elements while the element is disabled.'
		);
	}
	if (warnings.length) {
		const options = formatOptions(getListenerOptions(node, 'element'));
		warnings.push(`If this is a problem, use \`on\` from \`svelte/events\`${options} instead.`);
	}
	if (isBindingEvent(node)) {
		warnings.push(
			'The attribute can run in a different order than the binding that uses the same event.'
		);
	}
	if (hasSpread) {
		warnings.push(
			`The spread attribute may also have \`${attributeName}\`, and only the last one is used. Combine the handlers in one function.`
		);
	}
	if (
		(hasSpread || isSvelteElement(element)) &&
		node.expression &&
		!isFunction(context, node.expression)
	) {
		warnings.push(
			'Svelte reads this attribute when the element renders, not when the event fires. If the handler does not exist by then, wrap it in a function.'
		);
	}
	if (node.expression?.type === 'SequenceExpression') {
		warnings.push('Svelte needs parentheses around the `,` expression in an attribute.');
	}
	if (node.expression && isGlobalEventReference(context, node.expression, attributeName)) {
		warnings.push(
			`\`${attributeName}\` is not declared in this file, so Svelte warns that the attribute uses a global variable.`
		);
	}
	if (!hasTypedAttribute(node) || mayBeCustomElement(node.parent)) {
		warnings.push(
			`If an action or your own types declare \`on:${name}\`, also declare \`${attributeName}\` there.`
		);
	}
	return warnings;
}

/** Gets the options for `on` from `svelte/events` that do the same as the directive. */
function getListenerOptions(node: AST.SvelteEventHandlerDirective, messageId: string): string {
	const { modifiers } = node.key;
	const options: string[] = [];
	if (modifiers.includes('passive')) {
		options.push('passive: true');
	} else if (modifiers.includes('nonpassive') || PASSIVE_EVENTS.includes(node.key.name.name)) {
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

function formatOptions(options: string): string {
	return options && ` with \`${options}\``;
}

/** Names the modifiers that the recommended replacement has no option for. */
function getHandlerModifiers(node: AST.SvelteEventHandlerDirective, messageId: string): string[] {
	const options = ['capture', 'passive', 'nonpassive'];
	if (LISTENER_MESSAGES.includes(messageId)) {
		options.push('once');
	}
	return node.key.modifiers.filter((modifier) => !options.includes(modifier));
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
 * custom events such as `on:ready` without `onready`.
 */
function hasTypedAttribute(node: AST.SvelteEventHandlerDirective): boolean {
	const element = node.parent.parent;
	const attributeName = getAttributeName(node);
	return (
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

/** Checks whether the element has another handler that would use the same event attribute. */
function hasDuplicate(node: AST.SvelteEventHandlerDirective): boolean {
	const attributeName = getAttributeName(node);
	return node.parent.attributes.some((other) => {
		if (other.type === 'SvelteAttribute' || other.type === 'SvelteShorthandAttribute') {
			return other.key.name === attributeName;
		}
		return (
			other !== node &&
			other.type === 'SvelteDirective' &&
			other.kind === 'EventHandler' &&
			!LISTENER_MESSAGES.includes(getMessageId(other)) &&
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
 * `<svelte:element>` and elements with a spread attribute read an event attribute when they render,
 * but a directive when the event fires.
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

/** Checks whether the element is or may be a custom element. Its types and events are not known. */
function mayBeCustomElement(startTag: AST.SvelteStartTag): boolean {
	const element = startTag.parent;
	return isCustomElement(element) || (isSvelteElement(element) && !isKnownHTMLTag(startTag));
}

/** Checks for `<button is="custom-button">` and `<button {is}>`. */
function hasIsAttribute(startTag: AST.SvelteStartTag): boolean {
	return Boolean(findAttribute(startTag, 'is') || findShorthandAttribute(startTag, 'is'));
}

/**
 * Checks whether the element may be disabled and have child elements.
 * Svelte skips the delegated handler of a disabled element if the event comes from a child element.
 * It only looks at the element itself, so a disabled `<fieldset>` around it does not matter.
 */
function mayBeDisabledWithChildren(startTag: AST.SvelteStartTag): boolean {
	const element = startTag.parent;
	return (
		// These cannot have child elements.
		!(
			element.type === 'SvelteElement' &&
			element.kind === 'html' &&
			['input', 'textarea'].includes(element.name.name)
		) &&
		startTag.attributes.some(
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
