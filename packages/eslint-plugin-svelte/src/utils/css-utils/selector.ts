import type { Rule } from 'postcss';
import type { Root as SelectorRoot } from 'postcss-selector-parser';

/**
 * Parses the selector of a PostCSS rule. Returns null if it can't be parsed,
 * e.g. `.a <!-- x --> .b`, which is not valid CSS.
 */
export function parseSelector(
	rule: Rule,
	getStyleSelectorAST: (rule: Rule) => SelectorRoot
): SelectorRoot | null {
	try {
		return getStyleSelectorAST(rule);
	} catch {
		return null;
	}
}
