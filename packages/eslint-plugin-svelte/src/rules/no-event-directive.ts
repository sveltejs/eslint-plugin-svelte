import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { findVariable, isHTMLElementLike } from '../utils/ast-utils.js';
import type { RuleContext } from '../types.js';

/** Svelte adds passive listeners for these event attributes, but not for `on:` directives. */
const PASSIVE_EVENTS = ['touchstart', 'touchmove'];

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
		fixable: 'code',
		schema: [],
		messages: {
			element: '`on:{{name}}` is deprecated. Use the event attribute `{{attribute}}` instead.',
			forward:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop such as `{{attribute}}` and pass it on instead.',
			listener:
				'`on:{{name}}` is deprecated and has no equivalent event attribute. Use `on` from `svelte/events` instead.',
			forwardListener:
				'Forwarding events with `on:{{name}}` is deprecated. Accept a callback prop and listen to the event with `on` from `svelte/events` instead.',
			component:
				'Listening to component events with `on:{{name}}` is deprecated. Use a callback prop instead.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		const directives: AST.SvelteEventHandlerDirective[] = [];
		const htmlComments: AST.SvelteHTMLComment[] = [];

		return {
			SvelteDirective(node) {
				if (node.kind === 'EventHandler') {
					directives.push(node);
				}
			},
			SvelteHTMLComment(node) {
				htmlComments.push(node);
			},
			'Program:exit'() {
				// Svelte throws an error if `on:` directives and event attributes are mixed on elements,
				// so fix either all directives on elements or none of them.
				const elementDirectives = directives.filter((node) =>
					isHTMLElementLike(node.parent.parent)
				);
				const canFixElements =
					elementDirectives.every((node) => canConvert(context, node)) &&
					!hasDisabledDirective(context, elementDirectives, htmlComments);

				for (const node of directives) {
					const element = node.parent.parent;
					const messageId = getMessageId(node);
					const name =
						messageId === 'listener' || messageId === 'forwardListener'
							? [node.key.name.name, ...node.key.modifiers].join('|')
							: node.key.name.name;
					context.report({
						node,
						messageId,
						data: { name, attribute: getAttributeName(node) },
						*fix(fixer) {
							const targets = isHTMLElementLike(element)
								? canFixElements
									? elementDirectives
									: []
								: canConvert(context, node)
									? [node]
									: [];
							for (const target of targets) {
								yield fixer.replaceText(target.key, getAttributeName(target));
							}
						}
					});
				}
			}
		};
	}
});

function getMessageId(node: AST.SvelteEventHandlerDirective) {
	if (isComponent(node.parent.parent)) {
		return node.expression ? 'component' : 'forward';
	}
	if (hasEquivalentAttribute(node)) {
		return node.expression ? 'element' : 'forward';
	}
	return node.expression ? 'listener' : 'forwardListener';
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
		modifiers.includes('nonpassive') ||
		// `preventDefault()` does nothing in a passive listener.
		(modifiers.includes('preventDefault') && PASSIVE_EVENTS.includes(name))
	);
}

/**
 * Checks whether an ESLint comment suppresses the report of any of the directives.
 * ESLint does not apply the fix of a suppressed report, which would leave a mix of both syntaxes.
 */
function hasDisabledDirective(
	context: RuleContext,
	directives: AST.SvelteEventHandlerDirective[],
	htmlComments: AST.SvelteHTMLComment[]
): boolean {
	return [...context.sourceCode.getAllComments(), ...htmlComments].some((comment) => {
		const match = /^\s*eslint-disable(-line|-next-line)?(?=\s|$)(.*)/su.exec(
			comment.value.split(/\s-{2,}\s/u)[0]
		);
		if (!match) {
			return false;
		}
		const [, type, ruleList] = match;
		const rules = ruleList.split(/[\s,]+/u).filter(Boolean);
		if (rules.length && !rules.some((rule) => rule.endsWith('no-event-directive'))) {
			return false;
		}
		const { start, end } = comment.loc;
		return directives.some((node) => {
			const { line } = node.loc.start;
			if (type === '-line') return line === start.line;
			if (type === '-next-line') return line === end.line + 1;
			return comment.range[1] <= node.range[0];
		});
	});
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

/** Checks whether the directive can be replaced with an event attribute without changing behavior. */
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
		isGlobalEventReference(context, node.expression, attributeName)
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
