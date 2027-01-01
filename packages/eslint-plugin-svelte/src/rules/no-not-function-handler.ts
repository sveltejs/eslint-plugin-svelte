import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { createRule } from '../utils/index.js';
import { EVENT_NAMES } from '../utils/events.js';
import { FindVariableContext, findAttribute } from '../utils/ast-utils.js';

const PHRASES = {
	ObjectExpression: 'object',
	ArrayExpression: 'array',
	ClassExpression: 'class',
	Literal(node: TSESTree.Literal): string | null {
		if ('regex' in node) {
			return 'regex value';
		}
		if ('bigint' in node) {
			return 'bigint value';
		}
		if (node.value == null) {
			return null;
		}
		return `${typeof node.value} value`;
	},
	TemplateLiteral: 'string value'
};
export default createRule('no-not-function-handler', {
	meta: {
		docs: {
			description: 'disallow use of not function in event handler',
			category: 'Possible Errors',
			recommended: true
		},
		schema: [],
		messages: {
			unexpected: 'Unexpected {{phrase}} in event handler.'
		},
		type: 'problem'
	},
	create(context) {
		/** Get the phrase for the given value. Returns null if the value may be a function. */
		function getPhrase(ctx: FindVariableContext, node: TSESTree.Expression): string | null {
			if (node.type === 'Identifier') {
				const variable = ctx.findVariable(node);
				// `$handler` resolves to the store `handler`, but its value is not known.
				if (!variable || variable.name !== node.name || variable.defs.length !== 1) {
					return null;
				}
				const def = variable.defs[0];
				if (
					def.type !== 'Variable' ||
					(def.parent.kind !== 'const' &&
						// `{@const h = 1}`
						(def.parent as unknown as AST.SvelteConstTag).type !== 'SvelteConstTag')
				) {
					return null;
				}
				if (!isConstTagInScope(def.parent as unknown as AST.SvelteConstTag, node)) {
					return null;
				}
				const { parent } = def.name;
				if (parent.type === 'RestElement') {
					// `rest` in `const { ...rest } = value` is always an object, and in `const [...rest] = value` always an array.
					return parent.parent.type === 'ObjectPattern' ? 'object' : 'array';
				}
				return def.node.id.type === 'Identifier' && def.node.init
					? getPhrase(ctx, def.node.init)
					: null;
			}
			if (
				node.type !== 'ObjectExpression' &&
				node.type !== 'ArrayExpression' &&
				node.type !== 'ClassExpression' &&
				node.type !== 'Literal' &&
				node.type !== 'TemplateLiteral'
			) {
				return null;
			}
			const phrase = PHRASES[node.type];
			return typeof phrase === 'function' ? phrase(node as never) : phrase;
		}

		/** Verify for `on:` directive value */
		function verify(node: AST.SvelteEventHandlerDirective['expression']) {
			if (!node) {
				return;
			}
			const phrase = getPhrase(new FindVariableContext(context), node);
			if (phrase == null) {
				return;
			}
			context.report({
				node,
				messageId: 'unexpected',
				data: {
					phrase
				}
			});
		}

		return {
			SvelteDirective(node) {
				if (node.kind !== 'EventHandler') {
					return;
				}
				verify(node.expression);
			},
			SvelteAttribute(node) {
				if (node.key.type === 'SvelteName' && EVENT_NAMES.includes(node.key.name)) {
					const { value } = node;
					if (Array.isArray(value)) {
						for (const v of value) {
							if (v.type === 'SvelteMustacheTag') {
								verify(v.expression);
							}
						}
					}
				}
			}
		};
	}
});

/**
 * Checks whether a `{@const}` can be used at the node.
 * One in the children of an element is not in scope in the attributes of the element.
 * One in the children of a component is not in scope in the named slots and the snippets next to it.
 */
function isConstTagInScope(constTag: AST.SvelteConstTag, node: TSESTree.Node): boolean {
	const element = constTag.parent;
	if (element?.type !== 'SvelteElement') {
		return true;
	}
	let child = node as TSESTree.Node | AST.SvelteNode;
	while (child.parent && child.parent !== element) {
		child = child.parent as TSESTree.Node | AST.SvelteNode;
	}
	const isComponent =
		element.kind === 'component' ||
		(element.kind === 'special' && ['svelte:component', 'svelte:self'].includes(element.name.name));
	return !(
		child.type === 'SvelteStartTag' ||
		(isComponent &&
			(child.type === 'SvelteSnippetBlock' ||
				(child.type === 'SvelteElement' && findAttribute(child, 'slot'))))
	);
}
