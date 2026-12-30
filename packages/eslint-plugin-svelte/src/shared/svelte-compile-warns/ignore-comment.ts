import type { AST } from 'svelte-eslint-parser';
import type { RuleContext } from '../../types.js';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';

const SVELTE_IGNORE_PATTERN = /^\s*svelte-ignore\s+/;

/**
 * Matches the characters between codes.
 * Svelte v5 reads codes with `/[\w$-]+/`, so any other character is a separator.
 * Svelte v3/v4 splits codes on whitespace only, but we also split on commas.
 */
const SEPARATOR_PATTERN = semver.satisfies(SVELTE_VERSION, '>=5.0.0-0')
	? /[^\w$-]+/g
	: /\s*[\s,]\s*/g;

/** Matches parenthetical notes in svelte-ignore comments, e.g. "(because of reasons)" */
const PARENTHETICAL_NOTE_PATTERN = /\([^)]*\)/gu;

/**
 * Map of legacy code -> new code
 * See https://github.com/sveltejs/svelte/blob/c9202a889612df3c2fcb369096a5573668be99d6/packages/svelte/src/compiler/utils/extract_svelte_ignore.js#L6
 */
const V5_REPLACEMENTS: Record<string, string | undefined> = {
	'non-top-level-reactive-declaration': 'reactive_declaration_invalid_placement',
	'module-script-reactive-declaration': 'reactive_declaration_module_script',
	'empty-block': 'block_empty',
	'avoid-is': 'attribute_avoid_is',
	'invalid-html-attribute': 'attribute_invalid_property_name',
	'a11y-structure': 'a11y_figcaption_parent',
	'illegal-attribute-character': 'attribute_illegal_colon',
	'invalid-rest-eachblock-binding': 'bind_invalid_each_rest',
	'unused-export-let': 'export_let_unused'
};

/**
 * Runtime warnings that Svelte v5 lets you silence with `svelte-ignore`.
 * The compiler never reports them, so we can't tell whether the comment is used.
 * Keep in sync with `IGNORABLE_RUNTIME_WARNINGS` in the Svelte compiler:
 * https://github.com/sveltejs/svelte/blob/70afafe18e48a9973c5f711d62d87d088234655e/packages/svelte/src/constants.js#L47-L56
 */
export const RUNTIME_WARNING_CODES = new Set([
	'await_reactivity_loss',
	'await_waterfall',
	'binding_property_non_reactive',
	'hydration_attribute_changed',
	'hydration_html_changed',
	'ownership_invalid_binding',
	'ownership_invalid_mutation',
	'state_snapshot_uncloneable'
]);

/**
 * Warning codes of the Svelte v5 compiler.
 * Keep in sync with `codes` in the Svelte compiler:
 * https://github.com/sveltejs/svelte/blob/70afafe18e48a9973c5f711d62d87d088234655e/packages/svelte/src/compiler/warnings.js#L41-L123
 */
export const COMPILER_WARNING_CODES = new Set([
	'a11y_accesskey',
	'a11y_aria_activedescendant_has_tabindex',
	'a11y_aria_attributes',
	'a11y_autocomplete_valid',
	'a11y_autofocus',
	'a11y_click_events_have_key_events',
	'a11y_consider_explicit_label',
	'a11y_distracting_elements',
	'a11y_figcaption_index',
	'a11y_figcaption_parent',
	'a11y_hidden',
	'a11y_img_redundant_alt',
	'a11y_incorrect_aria_attribute_type',
	'a11y_incorrect_aria_attribute_type_boolean',
	'a11y_incorrect_aria_attribute_type_id',
	'a11y_incorrect_aria_attribute_type_idlist',
	'a11y_incorrect_aria_attribute_type_integer',
	'a11y_incorrect_aria_attribute_type_token',
	'a11y_incorrect_aria_attribute_type_tokenlist',
	'a11y_incorrect_aria_attribute_type_tristate',
	'a11y_interactive_supports_focus',
	'a11y_invalid_attribute',
	'a11y_label_has_associated_control',
	'a11y_media_has_caption',
	'a11y_misplaced_role',
	'a11y_misplaced_scope',
	'a11y_missing_attribute',
	'a11y_missing_content',
	'a11y_mouse_events_have_key_events',
	'a11y_no_abstract_role',
	'a11y_no_interactive_element_to_noninteractive_role',
	'a11y_no_noninteractive_element_interactions',
	'a11y_no_noninteractive_element_to_interactive_role',
	'a11y_no_noninteractive_tabindex',
	'a11y_no_redundant_roles',
	'a11y_no_static_element_interactions',
	'a11y_positive_tabindex',
	'a11y_role_has_required_aria_props',
	'a11y_role_supports_aria_props',
	'a11y_role_supports_aria_props_implicit',
	'a11y_unknown_aria_attribute',
	'a11y_unknown_role',
	'bidirectional_control_characters',
	'legacy_code',
	'unknown_code',
	'options_deprecated_accessors',
	'options_deprecated_immutable',
	'options_missing_custom_element',
	'options_removed_enable_sourcemap',
	'options_removed_hydratable',
	'options_removed_loop_guard_timeout',
	'options_renamed_ssr_dom',
	'custom_element_props_identifier',
	'export_let_unused',
	'legacy_component_creation',
	'non_reactive_update',
	'perf_avoid_inline_class',
	'perf_avoid_nested_class',
	'reactive_declaration_invalid_placement',
	'reactive_declaration_module_script_dependency',
	'state_referenced_locally',
	'store_rune_conflict',
	'css_unused_selector',
	'attribute_avoid_is',
	'attribute_global_event_reference',
	'attribute_illegal_colon',
	'attribute_invalid_property_name',
	'attribute_quoted',
	'bind_invalid_each_rest',
	'block_empty',
	'component_name_lowercase',
	'element_implicitly_closed',
	'element_invalid_self_closing_tag',
	'event_directive_deprecated',
	'node_invalid_placement_ssr',
	'script_context_deprecated',
	'script_unknown_attribute',
	'slot_element_deprecated',
	'svelte_component_deprecated',
	'svelte_element_invalid_this',
	'svelte_self_deprecated'
]);

export type IgnoreItemWithoutCode = {
	range: [number, number];
	code: null;
	token: AST.Token | AST.Comment;
};
export type IgnoreItem = {
	range: [number, number];
	code: string;
	codeForV5: string; // Code targeting Svelte v5.
	/**
	 * Whether Svelte v5 reads this code in runes mode.
	 * In runes mode, codes must be separated by commas, and everything after is prose.
	 */
	readInRunesMode: boolean;
	token: AST.Token | AST.Comment;
};

/** Extract all svelte-ignore comment items */
export function getSvelteIgnoreItems(context: RuleContext): (IgnoreItem | IgnoreItemWithoutCode)[] {
	const sourceCode = context.sourceCode;

	const ignoreComments: (IgnoreItem | IgnoreItemWithoutCode)[] = [];
	for (const comment of sourceCode.getAllComments()) {
		const match = SVELTE_IGNORE_PATTERN.exec(comment.value);
		if (!match) {
			continue;
		}
		const codeListStart = match.index + match[0].length;
		const codeList = comment.value.slice(codeListStart);
		if (hasMissingCodeIgnore(codeList)) {
			ignoreComments.push({
				range: comment.range,
				code: null,
				token: comment
			});
		} else {
			const ignores = extractSvelteIgnore(comment.range[0] + 2, comment, codeList, codeListStart);
			if (ignores) {
				ignoreComments.push(...ignores);
			}
		}
	}
	for (const token of sourceCode.ast.tokens) {
		if (token.type === 'HTMLComment') {
			const text = token.value.slice(4, -3);
			const match = SVELTE_IGNORE_PATTERN.exec(text);
			if (!match) {
				continue;
			}
			const codeListStart = match.index + match[0].length;
			const codeList = text.slice(codeListStart);
			if (hasMissingCodeIgnore(codeList)) {
				ignoreComments.push({
					range: token.range,
					code: null,
					token
				});
			} else {
				const ignores = extractSvelteIgnore(token.range[0] + 4, token, codeList, codeListStart);
				if (ignores) {
					ignoreComments.push(...ignores);
				}
			}
		}
	}
	ignoreComments.sort((a, b) => b.range[0] - a.range[0]);
	return ignoreComments;
}

/** Extract svelte-ignore rule names */
function extractSvelteIgnore(
	startIndex: number,
	token: AST.Token | AST.Comment,
	codeList: string,
	ignoreStart: number
): IgnoreItem[] | null {
	const start = startIndex + ignoreStart;
	const results: IgnoreItem[] = [];
	const runesModeCodeStarts = getRunesModeCodeStarts(codeList);
	// Replace parenthetical notes (e.g., "(because of reasons)") with spaces of the same length
	// to preserve character positions while preventing note words from being treated as rule names.
	const processedCodeList = codeList.replace(PARENTHETICAL_NOTE_PATTERN, (match) =>
		' '.repeat(match.length)
	);
	const separators = processedCodeList.matchAll(SEPARATOR_PATTERN);
	let lastSeparatorEnd = 0;
	for (const separator of separators) {
		const code = processedCodeList.slice(lastSeparatorEnd, separator.index);
		if (code) {
			results.push({
				code,
				codeForV5: V5_REPLACEMENTS[code] || code.replace(/-/gu, '_'),
				readInRunesMode: runesModeCodeStarts.has(lastSeparatorEnd),
				range: [start + lastSeparatorEnd, start + separator.index],
				token
			});
		}
		lastSeparatorEnd = separator.index + separator[0].length;
	}
	if (lastSeparatorEnd < processedCodeList.length) {
		// The last code is not followed by a separator, e.g. at the end of a `//` comment.
		const code = processedCodeList.slice(lastSeparatorEnd);
		results.push({
			code,
			codeForV5: V5_REPLACEMENTS[code] || code.replace(/-/gu, '_'),
			readInRunesMode: runesModeCodeStarts.has(lastSeparatorEnd),
			range: [start + lastSeparatorEnd, start + processedCodeList.length],
			token
		});
	}

	return results;
}

/**
 * Get the start indexes of the codes that Svelte v5 reads in runes mode.
 * See https://github.com/sveltejs/svelte/blob/70afafe18e48a9973c5f711d62d87d088234655e/packages/svelte/src/compiler/utils/extract_svelte_ignore.js#L38-L63
 */
function getRunesModeCodeStarts(codeList: string): Set<number> {
	const starts = new Set<number>();
	for (const match of codeList.matchAll(/[\w$-]+(,)?/gu)) {
		starts.add(match.index);
		if (!match[1]) {
			break;
		}
	}
	return starts;
}

/** Checks whether given comment has missing code svelte-ignore */
function hasMissingCodeIgnore(codeList: string) {
	return !codeList.replace(PARENTHETICAL_NOTE_PATTERN, '').trim();
}
