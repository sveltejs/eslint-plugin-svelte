import type { AST } from 'svelte-eslint-parser';
import { createRule } from '../utils/index.js';
import { getAttributeKeyText } from '../utils/ast-utils.js';
import { toRegExp } from '../utils/regexp.js';

type UserOrderObjectOption = {
	match: string | string[];
	sort: 'alphabetical' | 'ignore';
};
type UserOrderOption = string | string[] | UserOrderObjectOption;

type SortKey = {
	text: string;
	/** The first group in the order that matches the attribute, or null if the attribute is ignored. */
	group: { index: number; sort: CompiledOption['sort'] } | null;
};

type CompiledOption = {
	match: (str: string) => boolean;
	sort: 'alphabetical' | 'ignore';
};

type Attr = AST.SvelteStartTag['attributes'][number];
type HasKeyAttr = Exclude<Attr, AST.SvelteSpreadAttribute>;

const DEFAULT_ORDER: UserOrderOption[] = [
	// `this` property.
	'this',
	// `bind:this` directive.
	'bind:this',
	// `id` attribute.
	'id',
	// `name` attribute.
	'name',
	// `slot` attribute.
	'slot',
	// `--style-props` (Alphabetical order within the same group.)
	{ match: '/^--/u', sort: 'alphabetical' },
	// `style` attribute, and `style:` directives.
	['style', '/^style:/u'],
	// `class` attribute.
	'class',
	// `class:` directives. (Alphabetical order within the same group.)
	{ match: '/^class:/u', sort: 'alphabetical' },
	// other attributes. (Alphabetical order within the same group.)
	{
		match: ['!/:/u', '!/^(?:this|id|name|style|class)$/u', '!/^--/u'],
		sort: 'alphabetical'
	},
	// `bind:` directives (other then `bind:this`), and `on:` directives.
	['/^bind:/u', '!bind:this', '/^on:/u'],
	// `use:` directives. (Alphabetical order within the same group.)
	{ match: '/^use:/u', sort: 'alphabetical' },
	// `transition:` directives. (Alphabetical order within the same group.)
	{ match: '/^transition:/u', sort: 'alphabetical' },
	// `in:` directives. (Alphabetical order within the same group.)
	{ match: '/^in:/u', sort: 'alphabetical' },
	// `out:` directives. (Alphabetical order within the same group.)
	{ match: '/^out:/u', sort: 'alphabetical' },
	// `animate:` directives. (Alphabetical order within the same group.)
	{ match: '/^animate:/u', sort: 'alphabetical' },
	// `let:` directives. (Alphabetical order within the same group.)
	{ match: '/^let:/u', sort: 'alphabetical' }
];

let defaultOrder: CompiledOption[] | undefined;

/** Parse options */
function parseOption(option?: { order: UserOrderOption[] }): (text: string) => SortKey {
	const order =
		option?.order.map(compileOption) ?? (defaultOrder ??= DEFAULT_ORDER.map(compileOption));
	const cache = new Map<string, SortKey>();

	return (text) => {
		let key = cache.get(text);
		if (!key) {
			const index = order.findIndex((o) => o.match(text));
			key = { text, group: index < 0 ? null : { index, sort: order[index].sort } };
			cache.set(text, key);
		}
		return key;
	};
}

/** Checks whether the attribute `a` must go after the attribute `b`. */
function isAfter(a: SortKey, b: SortKey): boolean {
	if (!a.group || !b.group) {
		return false;
	}
	if (a.group.index !== b.group.index) {
		return a.group.index > b.group.index;
	}
	return a.group.sort === 'alphabetical' && a.text > b.text;
}

/** Compile order option */
function compileOption(option: UserOrderOption): CompiledOption {
	if (typeof option === 'string') {
		return { match: compileMatcher([option]), sort: 'ignore' };
	}
	if (Array.isArray(option)) {
		return { match: compileMatcher(option), sort: 'ignore' };
	}
	return { match: compileOption(option.match).match, sort: option.sort || 'ignore' };
}

/** Compile matcher */
function compileMatcher(pattern: string[]): (str: string) => boolean {
	const rules: { negative: boolean; match: (str: string) => boolean }[] = [];
	for (const p of pattern) {
		let negative: boolean, patternStr: string;
		if (p.startsWith('!')) {
			// If there is `!` at the beginning, it will be parsed with a negative pattern.
			negative = true;
			patternStr = p.substring(1);
		} else {
			negative = false;
			patternStr = p;
		}
		const regex = toRegExp(patternStr);
		rules.push({ negative, match: (str) => regex.test(str) });
	}
	return (str) => {
		// If the first rule is a negative pattern, they are considered to match if they do not match that pattern.
		let result = Boolean(rules[0]?.negative);
		for (const { negative, match } of rules) {
			if (result === !negative) {
				// Even if it matches, the result does not change, so skip it.
				continue;
			}
			if (match(str)) {
				result = !negative;
			}
		}
		return result;
	};
}

export default createRule('sort-attributes', {
	meta: {
		docs: {
			description: 'enforce order of attributes',
			category: 'Stylistic Issues',
			recommended: false,
			conflictWithPrettier: false
		},
		schema: [
			{
				type: 'object',
				properties: {
					order: {
						type: 'array',
						items: {
							anyOf: [
								{ type: 'string' },
								{
									type: 'array',
									items: {
										type: 'string'
									},
									uniqueItems: true,
									minItems: 1
								},
								{
									type: 'object',
									properties: {
										match: {
											anyOf: [
												{ type: 'string' },
												{
													type: 'array',
													items: {
														type: 'string'
													},
													uniqueItems: true,
													minItems: 1
												}
											]
										},
										sort: {
											enum: ['alphabetical', 'ignore']
										}
									},
									required: ['match', 'sort'],
									additionalProperties: false
								}
							]
						},
						uniqueItems: true,
						additionalItems: false
					},
					alphabetical: { type: 'boolean' }
				},
				additionalProperties: false
			}
		],
		messages: {
			shouldBefore: "Attribute '{{currentKey}}' should go before '{{prevKey}}'."
		},
		type: 'layout',
		fixable: 'code'
	},
	create(context) {
		const toSortKey = parseOption(context.options[0]);

		/** Get sort key */
		function getSortKey(node: HasKeyAttr) {
			return toSortKey(getAttributeKeyText(node, context));
		}

		/** Report */
		function report(node: HasKeyAttr, previousNode: HasKeyAttr) {
			const currentKey = getAttributeKeyText(node, context);
			const prevKey = getAttributeKeyText(previousNode, context);
			context.report({
				node,
				messageId: 'shouldBefore',
				data: {
					currentKey,
					prevKey
				},

				fix(fixer) {
					const attributes = node.parent.attributes;

					const previousNodes = attributes.slice(
						attributes.indexOf(previousNode),
						attributes.indexOf(node)
					);
					const moveNodes = [node, ...previousNodes];
					const sourceCode = context.sourceCode;
					return moveNodes.map((moveNode, index) => {
						const text = sourceCode.getText(moveNode);
						return fixer.replaceText(previousNodes[index] || node, text);
					});
				}
			});
		}

		/**
		 * Checks whether have a spread attribute between the node and the previous node.
		 */
		function hasSpreadAttribute(node: HasKeyAttr, previousNode: HasKeyAttr): boolean {
			const attributes = node.parent.attributes;
			const previousNodes = attributes.slice(
				attributes.indexOf(previousNode),
				attributes.indexOf(node)
			);
			return previousNodes.some((a) => a.type === 'SvelteSpreadAttribute');
		}

		/**
		 * Verify the order for which the spread attribute exists.
		 */
		function verifyForSpreadAttributeExist(node: HasKeyAttr) {
			const previousNodes: HasKeyAttr[] = [];
			const attributes = node.parent.attributes;
			for (const previousNode of attributes.slice(0, attributes.indexOf(node)).reverse()) {
				if (previousNode.type === 'SvelteSpreadAttribute') {
					break;
				}
				previousNodes.unshift(previousNode);
			}
			const key = getSortKey(node);
			const invalidPreviousNode = previousNodes.find((previousNode) =>
				isAfter(getSortKey(previousNode), key)
			);

			if (invalidPreviousNode) {
				report(node, invalidPreviousNode);
			}
		}

		return {
			SvelteStartTag(node) {
				const validPreviousNodes: { node: HasKeyAttr; key: SortKey }[] = [];
				for (const attr of node.attributes) {
					if (attr.type === 'SvelteSpreadAttribute') {
						continue;
					}
					const key = getSortKey(attr);
					if (!key.group) {
						continue;
					}
					const invalidPreviousNode = validPreviousNodes.find((previous) =>
						isAfter(previous.key, key)
					)?.node;
					if (invalidPreviousNode) {
						if (!hasSpreadAttribute(attr, invalidPreviousNode)) {
							report(attr, invalidPreviousNode);
						} else {
							// Verify the order for which the spread attribute exists.
							verifyForSpreadAttributeExist(attr);
						}
						continue;
					}

					validPreviousNodes.push({ node: attr, key });
				}
			}
		};
	}
});
