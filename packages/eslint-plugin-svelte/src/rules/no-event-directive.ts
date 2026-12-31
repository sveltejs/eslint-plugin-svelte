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

/**
 * The events that `bind:` listens to on elements in any version of Svelte 5.
 * Bindings that are not in this list may use any event.
 */
const BINDING_EVENTS: Record<string, string[]> = {
	borderBoxSize: [],
	buffered: ['loadedmetadata', 'progress', 'timeupdate', 'seeking', 'emptied'],
	checked: ['change'],
	clientHeight: [],
	clientWidth: [],
	contentBoxSize: [],
	contentRect: [],
	currentTime: ['timeupdate'],
	devicePixelContentBoxSize: [],
	duration: ['durationchange'],
	ended: ['timeupdate', 'ended'],
	files: ['change'],
	focused: ['focus', 'blur'],
	group: ['change'],
	indeterminate: ['change'],
	innerHTML: ['input'],
	innerText: ['input'],
	muted: ['volumechange'],
	naturalHeight: ['load'],
	naturalWidth: ['load'],
	offsetHeight: [],
	offsetWidth: [],
	open: ['toggle'],
	paused: ['play', 'pause', 'canplay', 'emptied'],
	playbackRate: ['ratechange'],
	played: ['timeupdate', 'emptied'],
	readyState: [
		'loadedmetadata',
		'loadeddata',
		'canplay',
		'canplaythrough',
		'playing',
		'waiting',
		'emptied'
	],
	seekable: ['loadedmetadata', 'durationchange', 'emptied'],
	seeking: ['seeking', 'seeked', 'emptied'],
	textContent: ['input'],
	this: [],
	videoHeight: ['resize'],
	videoWidth: ['resize'],
	volume: ['volumechange']
};

/** Svelte replays the `load` and `error` events of these elements when it hydrates them. */
const REPLAYED_ELEMENTS = [
	'body',
	'embed',
	'iframe',
	'img',
	'link',
	'object',
	'script',
	'style',
	'track'
];

/** The elements that have a `disabled` property and can have child elements. */
const DISABLEABLE_ELEMENTS = ['button', 'fieldset', 'optgroup', 'option', 'select'];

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
					// Only the first directive has the suggestion for all of them. ESLint creates the text of
					// every suggestion, so one for each directive would be slow in large files.
					if (isInGroup ? canConvertElements && node === elementDirectives[0] : canConvert(node)) {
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
	const isSetOnRender = hasSpread || isSpecialElement(element, 'svelte:element');
	const warnings: string[] = [];
	if (PASSIVE_EVENTS.includes(name)) {
		warnings.push(
			'The attribute can add a passive listener, in which `preventDefault()` does nothing.'
		);
	}
	if (isDelegated(node) && (mayBeCustomElement(node.parent) || hasIsAttribute(node.parent))) {
		warnings.push(
			'The attribute does not receive events that do not bubble, which are common on custom elements.'
		);
	}
	if (isDelegated(node) && mayBeDisabled(node.parent, hasSpread)) {
		warnings.push(
			'The attribute does not receive events from child elements while the element is disabled.'
		);
	}
	if (isDelegated(node) && getTagNames(node.parent).includes('form')) {
		warnings.push(
			'The attribute does not receive events from child elements if a control of the form has the name or ID `disabled`.'
		);
	}
	if (
		isSetOnRender &&
		!isDelegated(node) &&
		getTagNames(node.parent).some((tag) => tag == null || tag === 'audio' || tag === 'video')
	) {
		warnings.push(
			'Svelte does not remove the listener of this attribute when an `<audio>` or `<video>` element is removed. The function that `on` returns removes it.'
		);
	}
	if (warnings.length) {
		const options = formatOptions(getListenerOptions(node, 'element'));
		warnings.push(`If this is a problem, use \`on\` from \`svelte/events\`${options} instead.`);
	}
	if (isBindingEvent(node)) {
		warnings.push(
			'A binding of this element can use the same event, and the attribute can run in a different order.'
		);
	}
	if (isReplayed(node)) {
		warnings.push(
			'With server-side rendering, Svelte also calls the attribute for an event that fired before hydration. The handler may run when it did not before.'
		);
	}
	if (mayMissSetupEvents(node)) {
		warnings.push(
			'The attribute receives events that actions, attachments or child elements fire during their setup, but the directive does not.'
		);
	}
	if (hasSpread) {
		warnings.push(
			`The spread attribute may also have \`${attributeName}\`, and only the last one is used. Combine the handlers in one function.`
		);
	}
	if (isSetOnRender && node.expression && !isFunction(context, node.expression)) {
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
	const isBeforeSeparator = /^(?:\s|\/?>)/u.test(text.slice(end, end + 2));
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
		(isSpecialElement(element, 'svelte:window') && WINDOW_EVENT_NAMES.includes(attributeName))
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

function isSpecialElement(element: AST.SvelteStartTag['parent'], name: string): boolean {
	return (
		element.type === 'SvelteElement' && element.kind === 'special' && element.name.name === name
	);
}

/** Gets the tag names that the element can have. `null` is a name that is not known. */
function getTagNames(startTag: AST.SvelteStartTag): (string | null)[] {
	const element = startTag.parent;
	if (!isSpecialElement(element, 'svelte:element')) {
		return element.type === 'SvelteElement' && element.kind === 'html' ? [element.name.name] : [];
	}
	for (const attr of startTag.attributes) {
		// `<svelte:element this="div">`
		if (attr.type === 'SvelteAttribute' && attr.key.name === 'this') {
			return [getStaticAttributeValue(attr)];
		}
		if (attr.type === 'SvelteSpecialDirective') {
			return getStaticNames(attr.expression);
		}
	}
	return [null];
}

function getStaticNames(node: TSESTree.Expression): (string | null)[] {
	if (node.type === 'ConditionalExpression') {
		return [...getStaticNames(node.consequent), ...getStaticNames(node.alternate)];
	}
	return [node.type === 'Literal' ? String(node.value) : null];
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
	return getTagNames(startTag).some((name) => name == null || name.includes('-'));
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
function mayBeDisabled(startTag: AST.SvelteStartTag, hasSpread: boolean): boolean {
	return (
		getTagNames(startTag).some((name) => name == null || DISABLEABLE_ELEMENTS.includes(name)) &&
		(hasSpread ||
			startTag.attributes.some(
				(attr) =>
					(attr.type === 'SvelteAttribute' || attr.type === 'SvelteShorthandAttribute') &&
					attr.key.name.toLowerCase() === 'disabled'
			))
	);
}

/**
 * Checks whether the event attribute is also called for events that fired before hydration.
 * Elements with `use:` or a spread attribute already replay them for directives.
 */
function isReplayed(node: AST.SvelteEventHandlerDirective): boolean {
	return (
		['load', 'error'].includes(node.key.name.name) &&
		!node.key.modifiers.includes('capture') &&
		isHTMLElementLike(node.parent.parent) &&
		REPLAYED_ELEMENTS.includes(node.parent.parent.name.name) &&
		!node.parent.attributes.some(
			(attr) =>
				attr.type === 'SvelteSpreadAttribute' ||
				(attr.type === 'SvelteDirective' && attr.kind === 'Action')
		)
	);
}

/**
 * Checks whether the directive can miss events that the event attribute receives.
 * On elements with `use:`, Svelte adds directives in the order of the attributes and after the child
 * elements are set up, but it adds event attributes before that.
 */
function mayMissSetupEvents(node: AST.SvelteEventHandlerDirective): boolean {
	const element = node.parent.parent;
	const { attributes } = node.parent;
	return (
		element.type === 'SvelteElement' &&
		element.kind === 'html' &&
		attributes.some((attr) => attr.type === 'SvelteDirective' && attr.kind === 'Action') &&
		(attributes
			.slice(0, attributes.indexOf(node))
			.some(
				(attr) =>
					attr.type === 'SvelteAttachTag' ||
					(attr.type === 'SvelteDirective' && attr.kind === 'Action')
			) ||
			element.children.some(
				(child) => !['SvelteText', 'SvelteMustacheTag', 'SvelteHTMLComment'].includes(child.type)
			))
	);
}

function isDelegated(node: AST.SvelteEventHandlerDirective): boolean {
	return !node.key.modifiers.includes('capture') && DELEGATED_EVENTS.includes(node.key.name.name);
}

/**
 * Checks whether a binding of the element can listen to the same event.
 * An event attribute can run before or after the binding in a different order than the directive.
 * `capture` listeners always run before it, and Svelte does not change the order on `<svelte:window>`,
 * `<svelte:document>` and `<svelte:body>`.
 */
function isBindingEvent(node: AST.SvelteEventHandlerDirective): boolean {
	if (node.key.modifiers.includes('capture') || !isHTMLElementLike(node.parent.parent)) {
		return false;
	}
	return node.parent.attributes.some((attr) => {
		if (attr.type !== 'SvelteDirective' || attr.kind !== 'Binding') return false;
		const name = attr.key.name.name;
		const events =
			name === 'value'
				? [getTagNames(node.parent).includes('select') ? 'change' : 'input']
				: BINDING_EVENTS[name];
		return events?.includes(node.key.name.name) ?? true;
	});
}
