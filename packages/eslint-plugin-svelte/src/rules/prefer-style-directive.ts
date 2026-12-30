import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { createRule } from '../utils/index.js';
import type {
	SvelteStyleDeclaration,
	SvelteStyleInline,
	SvelteStyleRoot
} from '../utils/css-utils/index.js';
import { parseStyleAttributeValue, SHORTHAND_PROPERTIES } from '../utils/css-utils/index.js';
import { isHTMLElementLike } from '../utils/ast-utils.js';

/** Older versions write `null !important` on the server when the value of the directive is `null`. */
const canUseNullWithImportant = semver.satisfies(SVELTE_VERSION, '>=5.22.5');

/**
 * Attributes that make Svelte render the element on the server like an element with a spread.
 * It loses `|important` there. An `<option>` is always rendered this way.
 */
const SPREAD_LIKE_ATTRIBUTES = new Map([
	['select', ['value', 'defaultvalue']],
	['input', ['defaultvalue', 'defaultchecked']]
]);

/** Checks wether the given node is string literal or not  */
function isStringLiteral(node: TSESTree.Expression): node is TSESTree.StringLiteral {
	return node.type === 'Literal' && typeof node.value === 'string';
}

/** Normalize a CSS property name for comparison */
function normalizePropName(name: string): string {
	// Custom properties are case-sensitive.
	return name.startsWith('--') ? name : name.toLowerCase();
}

/** A property that the element sets with the style attribute or a style directive */
type StyleProperty = {
	name: string;
	/** Whether the value can change */
	dynamic: boolean;
	important: boolean;
	/** The new style directive. It is null if the element already has a directive for the property. */
	directive: string | null;
};

/** Checks whether the given property is the other one, or a shorthand of the other one */
function includesProperty(name: string, other: string): boolean {
	return name === other || Boolean(SHORTHAND_PROPERTIES.get(name)?.includes(other));
}

/** Checks whether the given properties set the same value, e.g. `margin` and `margin-top` */
function isOverlappingProperty(a: string, b: string): boolean {
	return (
		includesProperty(a, b) ||
		includesProperty(b, a) ||
		// e.g. `border-top` and `border-width`
		Boolean(SHORTHAND_PROPERTIES.get(a)?.some((name) => includesProperty(b, name)))
	);
}

export default createRule('prefer-style-directive', {
	meta: {
		docs: {
			description: 'require style directives instead of style attribute',
			category: 'Stylistic Issues',
			recommended: false,
			conflictWithPrettier: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			unexpected: 'Can use style directives instead.'
		},
		type: 'suggestion'
	},
	create(context) {
		const sourceCode = context.sourceCode;

		/**
		 * Get the style directives that replace the style attribute, in the order of the source code.
		 * Returns null if the fix can change the style. A part can't stay in the attribute, because a
		 * style directive always wins over it, and Svelte rewrites it if the element has a directive.
		 */
		function getStyleDirectives(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): string | null {
			if (!isPlainStyle(attrNode, root)) return null;
			const properties: StyleProperty[] = [];
			for (const attr of attrNode.parent.attributes) {
				if (attr === attrNode) {
					for (const node of root.nodes) {
						const property = getProperty(attrNode, node);
						if (!property) return null;
						properties.push(property);
					}
				} else if (attr.type === 'SvelteStyleDirective') {
					properties.push({
						name: normalizePropName(attr.key.name.name),
						dynamic: attr.shorthand || attr.value.some((value) => value.type !== 'SvelteLiteral'),
						important: attr.key.modifiers.includes('important'),
						directive: null
					});
				} else if (attr.type === 'SvelteSpreadAttribute') {
					// The spread can have a `style`, which replaces the attribute but not the directives.
					return null;
				}
			}
			for (const [index, property] of properties.entries()) {
				for (const later of properties.slice(index + 1)) {
					if (property.important && !later.important && later.dynamic) {
						// Svelte evaluates the values with `|important` last.
						return null;
					}
					if (
						isOverlappingProperty(property.name, later.name) &&
						// If a value is dynamic, an update can set one property without the other.
						(property.name === later.name ||
							property.dynamic ||
							later.dynamic ||
							// The directive wins now, but not after the fix.
							(property.directive === null && later.directive !== null))
					) {
						return null;
					}
				}
			}
			return properties.flatMap(({ directive }) => directive ?? []).join(' ');
		}

		/** Checks whether the text of the style attribute has only declarations that are easy to move */
		function isPlainStyle(
			attrNode: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		): boolean {
			for (const value of attrNode.value) {
				if (
					value.type === 'SvelteLiteral' &&
					// The style is parsed from the source text, so it is wrong if there are character references.
					(sourceCode.getText(value) !== value.value ||
						// The server output of Svelte 5 escapes `"`, `&` and `<` twice if there is a directive.
						// It also removes comments, with the spaces around them.
						/["&<]|\/\*/u.test(value.value))
				) {
					return false;
				}
			}
			// Check the text around the nodes, e.g. `!important` in `{c ? 'color: red' : ''} !important`.
			let start = attrNode.value[0].range[0];
			for (const [index, node] of root.nodes.entries()) {
				const separator = sourceCode.text.slice(start, node.range[0]);
				const previous = root.nodes[index - 1];
				if (
					!/^[\s;]*$/u.test(separator) ||
					(previous?.type === 'inline' &&
						!separator.includes(';') &&
						// e.g. `{c ? 'color: red;' : ''} {d ? 'width: 1px;' : ''}`
						!parseConditionalStyle(previous)?.literal.value.trimEnd().endsWith(';'))
				) {
					return false;
				}
				start = node.range[1];
			}
			return /^[\s;]*$/u.test(
				sourceCode.text.slice(start, attrNode.value[attrNode.value.length - 1].range[1])
			);
		}

		/** Get the property that the given node sets. Returns null if it can't become a directive. */
		function getProperty(
			attrNode: AST.SvelteAttribute,
			node: SvelteStyleRoot<AST.SvelteMustacheTagText>['nodes'][number]
		): StyleProperty | null {
			const conditional = node.type === 'inline' ? parseConditionalStyle(node) : null;
			const decl = node.type === 'inline' ? conditional?.decl : node;
			if (
				// The style is parsed from the source text, so it is wrong if there are escapes, e.g. `\n`.
				(conditional &&
					sourceCode.getText(conditional.literal).slice(1, -1) !== conditional.literal.value) ||
				decl?.type !== 'decl' ||
				!/^[\w-]+$/u.test(decl.prop.name) ||
				decl.prop.interpolations.length ||
				decl.unknownInterpolations.length ||
				!decl.value.value ||
				// e.g. `width: {c ? '1px; color: red' : '2px'}`
				/;|\/\*|!\s*important/iu.test(decl.value.value) ||
				// e.g. `color: red{extra}`, where `extra` can be `; width: 1px`
				decl.value.interpolations.some((tag) =>
					/(?:^|[\s(,])[^\s{}]*["%')a-z_]$/iu.test(
						sourceCode.text.slice(decl.value.range[0], tag.range[0])
					)
				)
			) {
				return null;
			}
			if (decl.important && !(conditional && canUseImportant(attrNode.parent))) {
				return null;
			}
			return {
				name: normalizePropName(decl.prop.name),
				dynamic: node.type === 'inline' || decl.value.interpolations.length > 0,
				important: decl.important,
				directive: conditional
					? `style:${decl.prop.name}${decl.important ? '|important' : ''}={${getConditionalValue(conditional)}}`
					: `style:${decl.prop.name}="${decl.value.value}"`
			};
		}

		/** Checks whether `style:name|important={c ? 'value' : null}` works on the server */
		function canUseImportant(startTag: AST.SvelteStartTag): boolean {
			if (!canUseNullWithImportant) return false;
			const { name } = startTag.parent;
			const elementName = name.type === 'SvelteName' ? name.name.toLowerCase() : '';
			if (elementName === 'option') return false;
			const attributeNames = SPREAD_LIKE_ATTRIBUTES.get(elementName);
			return !startTag.attributes.some(
				(attr) =>
					(attr.type === 'SvelteAttribute' ||
						attr.type === 'SvelteShorthandAttribute' ||
						(attr.type === 'SvelteDirective' && attr.kind === 'Binding')) &&
					attributeNames?.includes(
						(typeof attr.key.name === 'string' ? attr.key.name : attr.key.name.name).toLowerCase()
					)
			);
		}

		/** Parse a ternary with one declaration and an empty string, e.g. `c ? 'color: red' : ''` */
		function parseConditionalStyle(inline: SvelteStyleInline<AST.SvelteMustacheTagText>) {
			const node = inline.node.expression;
			if (
				node.type !== 'ConditionalExpression' ||
				!isStringLiteral(node.consequent) ||
				!isStringLiteral(node.alternate) ||
				// e.g. t ? 'top: 20px' : 'left: 30px'
				(node.consequent.value && node.alternate.value)
			) {
				return null;
			}
			const literal = node.alternate.value ? node.alternate : node.consequent;
			const nodes = inline.getInlineStyle(literal)?.nodes;
			if (nodes?.length !== 1 || nodes[0].type !== 'decl') {
				return null;
			}
			return { node, literal, decl: nodes[0] };
		}

		/** Get the value of the new style directive for a ternary */
		function getConditionalValue({
			node,
			literal,
			decl
		}: NonNullable<ReturnType<typeof parseConditionalStyle>>): string {
			const [start, end] = literal.range;
			const value = sourceCode.text[start] + decl.value.value + sourceCode.text[end - 1];
			const [consequent, alternate] =
				literal === node.consequent ? [value, 'null'] : ['null', value];
			return `${sourceCode.text.slice(node.test.range[0], node.consequent.range[0])}${consequent}${sourceCode.text.slice(node.consequent.range[1], node.alternate.range[0])}${alternate}`;
		}

		/**
		 * Process for `style=" ... "`
		 */
		function processStyleValue(
			node: AST.SvelteAttribute,
			root: SvelteStyleRoot<AST.SvelteMustacheTagText>
		) {
			const directives = getStyleDirectives(node, root);

			for (const child of root.nodes) {
				if (child.type === 'decl') {
					processDeclaration(node, child, directives);
				} else if (child.type === 'inline') {
					processInline(node, child, directives);
				}
			}
		}

		/**
		 * Process for declaration
		 */
		function processDeclaration(
			attrNode: AST.SvelteAttribute,
			decl: SvelteStyleDeclaration<AST.SvelteMustacheTagText>,
			directives: string | null
		) {
			if (decl.important || decl.unknownInterpolations.length || decl.prop.interpolations.length)
				return;
			if (
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' && attr.key.name.name === decl.prop.name
				)
			) {
				// has style directive
				return;
			}
			context.report({
				node: attrNode,
				loc: decl.loc,
				messageId: 'unexpected',
				// All the reports have the same fix, and ESLint applies it once.
				fix: directives === null ? null : (fixer) => fixer.replaceText(attrNode, directives)
			});
		}

		/**
		 * Process for inline
		 */
		function processInline(
			attrNode: AST.SvelteAttribute,
			inline: SvelteStyleInline<AST.SvelteMustacheTagText>,
			directives: string | null
		) {
			const conditional = parseConditionalStyle(inline);
			if (!conditional) {
				return;
			}
			const { node, decl } = conditional;
			if (
				attrNode.parent.attributes.some(
					(attr) => attr.type === 'SvelteStyleDirective' && attr.key.name.name === decl.prop.name
				)
			) {
				// has style directive
				return;
			}

			context.report({
				node,
				messageId: 'unexpected',
				fix: directives === null ? null : (fixer) => fixer.replaceText(attrNode, directives)
			});
		}

		return {
			'SvelteStartTag > SvelteAttribute'(
				node: AST.SvelteAttribute & {
					parent: AST.SvelteStartTag;
				}
			) {
				if (!isHTMLElementLike(node.parent.parent) || node.key.name !== 'style') {
					return;
				}
				const root = parseStyleAttributeValue(node, context);
				if (root) {
					processStyleValue(node, root);
				}
			}
		};
	}
});
