import type { AST } from 'svelte-eslint-parser';
import * as compiler from 'svelte/compiler';
import type { SourceMapMappings } from '@jridgewell/sourcemap-codec';
import { decode } from '@jridgewell/sourcemap-codec';
import type { ASTNodeWithParent, RuleContext } from '../../types.js';
import { LinesAndColumns } from '../../utils/lines-and-columns.js';
import type { TransformResult } from './transform/types.js';
import { hasTypeScript, transform as transformWithTypescript } from './transform/typescript.js';
import { transform as transformWithBabel } from './transform/babel.js';
import { transform as transformWithPostCSS } from './transform/postcss.js';
import { transform as transformWithSass } from './transform/sass.js';
import { transform as transformWithLess } from './transform/less.js';
import { transform as transformWithStylus } from './transform/stylus.js';
import type { IgnoreItem } from './ignore-comment.js';
import { extractLeadingComments } from './extract-leading-comments.js';
import { findAttribute, getLangValue } from '../../utils/ast-utils.js';
import { getSvelteVersion, isCustomElementByConfig } from '../../utils/svelte-context.js';
import path from 'path';
import fs from 'fs';

type WarningTargetNode =
	| (AST.SvelteProgram & ASTNodeWithParent)
	| (AST.SvelteElement & ASTNodeWithParent)
	| (AST.SvelteStyleElement & ASTNodeWithParent)
	| (AST.SvelteScriptElement['body'][number] & ASTNodeWithParent);
type IgnoreTargetNode =
	| WarningTargetNode
	| (AST.SvelteIfBlock & ASTNodeWithParent)
	| (AST.SvelteKeyBlock & ASTNodeWithParent)
	| (AST.SvelteEachBlock & ASTNodeWithParent)
	| (AST.SvelteAwaitBlock & ASTNodeWithParent);

const STYLE_TRANSFORMS: Record<string, typeof transformWithPostCSS | undefined> = {
	postcss: transformWithPostCSS,
	pcss: transformWithPostCSS,
	scss: (node, text, context) => transformWithSass(node, text, context, 'scss'),
	sass: (node, text, context) => transformWithSass(node, text, context, 'sass'),
	less: transformWithLess,
	stylus: transformWithStylus,
	styl: transformWithStylus
};

const CSS_WARN_CODES = new Set([
	'css-unused-selector',
	'css_unused_selector',
	'css-invalid-global',
	'css-invalid-global-selector'
]);
const svelteVersion = getSvelteVersion();
type TransformedStyles = {
	stripStyleElements: AST.SvelteStyleElement[];
	transformResults: TransformResult[];
};
const stylesCache = new WeakMap<AST.SvelteProgram, TransformedStyles>();
/** Some rules need the same warnings, and compiling is slow. */
const compileWarningsCache = new WeakMap<AST.SvelteProgram, SvelteCompileWarnings>();
export type SvelteCompileWarnings = {
	warnings: Warning[];
	kind: 'warn' | 'error';
	/** Whether the Svelte v5 compiler compiled the component in runes mode. */
	runes?: boolean;
};
export type Loc = {
	start?: {
		line: number;
		column: number;
		character: number;
	};
	end?: {
		line: number;
		column: number;
		character: number;
	};
};
export type Warning = (
	| {
			code: string;
			message: string;
	  }
	| {
			code?: undefined;
			message: string;
	  }
) &
	Loc;

/**
 * Get svelte compile warnings.
 * `svelte-ignore` comments are kept in the code, so the compiler itself applies them.
 */
export function getSvelteCompileWarnings(context: RuleContext): SvelteCompileWarnings {
	const program = context.sourceCode.ast;
	let result = compileWarningsCache.get(program);
	if (!result) {
		const { stripStyleElements } = transformStyles(context);
		result = compile(context, buildStrippedText(context, [], stripStyleElements));
		compileWarningsCache.set(program, result);
	}
	return result;
}

/**
 * Get the items of the given `svelte-ignore` comments that do not ignore any warning.
 * This compiles the code without the comments to know what is reported when they are absent.
 */
export function getUnusedSvelteIgnores(
	context: RuleContext,
	ignoreComments: IgnoreItem[]
): Pick<SvelteCompileWarnings, 'kind' | 'runes'> & { unusedIgnores: IgnoreItem[] } {
	const { stripStyleElements } = transformStyles(context);
	const { warnings, kind, runes } = compile(
		context,
		buildStrippedText(context, ignoreComments, stripStyleElements)
	);
	return {
		kind,
		runes,
		unusedIgnores:
			kind === 'error'
				? ignoreComments
				: findUnusedIgnores(warnings, stripStyleElements, ignoreComments, context, runes)
	};
}

/** Transform the styles written in languages other than CSS. */
function transformStyles(context: RuleContext): TransformedStyles {
	const program = context.sourceCode.ast;
	const cache = stylesCache.get(program);
	if (cache) {
		return cache;
	}
	const result: TransformedStyles = { stripStyleElements: [], transformResults: [] };
	for (const style of extractStyleElementsWithLangOtherThanCSS(context)) {
		const transformed = STYLE_TRANSFORMS[style.lang]?.(
			style.node,
			context.sourceCode.text,
			context
		);
		if (transformed) {
			result.transformResults.push(transformed);
		} else {
			result.stripStyleElements.push(style.node);
		}
	}
	stylesCache.set(program, result);
	return result;
}

/** Compile the given text after transforming the languages that the compiler can't read. */
function compile(context: RuleContext, text: string): SvelteCompileWarnings {
	const styleResults = transformStyles(context).transformResults;
	if (svelteVersion === '5' && isUseTypeScript(context)) {
		// Svelte 5 reads most TypeScript syntax by itself. Prefer it,
		// because TypeScript may drop `svelte-ignore` comments from its output.
		const result = compileWithTransforms(context, text, styleResults);
		if (result.kind === 'warn') {
			return result;
		}
		// The script may use syntax that needs transpiling (e.g. enums).
	}
	return compileWithTransforms(context, text, [
		...styleResults,
		...transformScripts(context, text)
	]);
}

/** Compile the given text after applying the given transform results. */
function compileWithTransforms(
	context: RuleContext,
	text: string,
	transformResults: TransformResult[]
): SvelteCompileWarnings {
	const sourceCode = context.sourceCode;
	if (!transformResults.length) {
		return getWarningsFromCode(text, context);
	}

	class RemapContext {
		private originalStart = 0;

		private code = '';

		private locs: LinesAndColumns | null = null;

		private readonly mapIndexes: {
			range: [number, number];
			remap: (index: number) => number;
		}[] = [];

		public appendOriginal(endIndex: number) {
			const codeStart = this.code.length;
			const start = this.originalStart;
			this.code += text.slice(start, endIndex);
			this.originalStart = endIndex;
			const offset = start - codeStart;
			this.mapIndexes.push({
				range: [codeStart, this.code.length],
				remap(index) {
					return index + offset;
				}
			});
		}

		public postprocess(): string {
			this.appendOriginal(text.length);
			return this.code;
		}

		public appendTranspile(output: TransformResult) {
			const endIndex: number = output.inputRange[1];
			const codeStart = this.code.length;
			const start = this.originalStart;
			const inputText = text.slice(start, endIndex);

			const outputText = `${output.output}\n`;

			this.code += outputText;
			this.originalStart = endIndex;

			let outputLocs: LinesAndColumns | null = null;
			let inputLocs: LinesAndColumns | null = null;
			let decoded: SourceMapMappings | null = null;
			this.mapIndexes.push({
				range: [codeStart, this.code.length],
				remap: (index) => {
					outputLocs = outputLocs ?? new LinesAndColumns(outputText);
					inputLocs = inputLocs ?? new LinesAndColumns(inputText);
					const outputCodePos = outputLocs.getLocFromIndex(index - codeStart);
					const inputCodePos = remapPosition(outputCodePos);
					return inputLocs.getIndexFromLoc(inputCodePos) + start;
				}
			});

			/** Remapping source position */
			function remapPosition(pos: { line: number; column: number }): {
				line: number;
				column: number;
			} {
				decoded = decoded ?? decode(output.mappings);

				const lineMaps = decoded[pos.line - 1];

				if (!lineMaps?.length) {
					for (let line = pos.line - 1; line >= 0; line--) {
						const prevLineMaps = decoded[line];
						if (prevLineMaps?.length) {
							const [, , sourceCodeLine, sourceCodeColumn] = prevLineMaps[prevLineMaps.length - 1];
							return {
								line: sourceCodeLine! + 1,
								column: sourceCodeColumn!
							};
						}
					}
					return { line: -1, column: -1 };
				}

				for (let index = 0; index < lineMaps.length - 1; index++) {
					const [generateCodeColumn, , sourceCodeLine, sourceCodeColumn] = lineMaps[index];
					if (generateCodeColumn <= pos.column && pos.column < lineMaps[index + 1][0]) {
						return {
							line: sourceCodeLine! + 1,
							column: sourceCodeColumn! + (pos.column - generateCodeColumn)
						};
					}
				}
				const [generateCodeColumn, , sourceCodeLine, sourceCodeColumn] =
					lineMaps[lineMaps.length - 1];
				return {
					line: sourceCodeLine! + 1,
					column: sourceCodeColumn! + (pos.column - generateCodeColumn)
				};
			}
		}

		public remapLocs(points: Loc): Loc {
			const mapIndexes = this.mapIndexes;
			const locs = (this.locs = this.locs ?? new LinesAndColumns(this.code));
			let start: Loc['start'] | undefined = undefined;
			let end: Loc['end'] | undefined = undefined;
			if (points.start) {
				const index = locs.getIndexFromLoc(points.start);
				const remapped = remapIndex(index);
				if (remapped) {
					start = { ...sourceCode.getLocFromIndex(remapped), character: remapped };
				}
			}
			if (points.end) {
				const index = locs.getIndexFromLoc(points.end);
				const remapped = remapIndex(index - 1 /* include index */);
				if (remapped) {
					const character = remapped + 1; /* restore */
					end = { ...sourceCode.getLocFromIndex(character), character };
				}
			}

			return { start, end };

			/** remap index */
			function remapIndex(index: number) {
				for (const mapIndex of mapIndexes) {
					if (mapIndex.range[0] <= index && index < mapIndex.range[1]) {
						return mapIndex.remap(index);
					}
				}
				return null;
			}
		}
	}

	const remapContext = new RemapContext();

	for (const result of transformResults.sort((a, b) => a.inputRange[0] - b.inputRange[0])) {
		remapContext.appendOriginal(result.inputRange[0]);
		remapContext.appendTranspile(result);
	}

	const code = remapContext.postprocess();
	const baseWarnings = getWarningsFromCode(code, context);

	const warnings: Warning[] = [];
	for (const warn of baseWarnings.warnings) {
		let loc: Loc | null = null;

		/** Get re-mapped location */
		// eslint-disable-next-line func-style -- ignore
		const getLoc = function getLoc() {
			if (loc) {
				return loc;
			}
			return (loc = remapContext.remapLocs(warn));
		};

		warnings.push({
			code: warn.code,
			message: warn.message,
			get start() {
				return getLoc().start;
			},
			get end() {
				return getLoc().end;
			}
		});
	}

	return { ...baseWarnings, warnings };
}

/**
 * Extracts the style with the lang attribute other than CSS.
 */
function* extractStyleElementsWithLangOtherThanCSS(context: RuleContext): Iterable<{
	node: AST.SvelteStyleElement;
	readonly lang: string;
}> {
	const sourceCode = context.sourceCode;
	const root = sourceCode.ast;
	for (const node of root.body) {
		if (node.type === 'SvelteStyleElement') {
			const lang = getLangValue(node);
			if (lang != null && lang.toLowerCase() !== 'css') {
				yield { node, lang: lang.toLowerCase() };
			}
		}
	}
}

/**
 * Build the text stripped of tokens that are not needed for compilation.
 */
function buildStrippedText(
	context: RuleContext,
	ignoreComments: IgnoreItem[],
	stripStyleElements: AST.SvelteStyleElement[]
) {
	const sourceCode = context.sourceCode;
	const baseText = sourceCode.text;

	const stripTokens = new Set([
		...ignoreComments.map((item) => item.token),
		...stripStyleElements.flatMap((e) => e.children)
	]);
	if (!stripTokens.size) {
		return baseText;
	}

	let code = '';
	let start = 0;
	for (const token of [...stripTokens].sort((a, b) => a.range[0] - b.range[0])) {
		const tokenText = baseText.slice(...token.range);
		code +=
			baseText.slice(start, token.range[0]) +
			(token.type === 'HTMLComment'
				? // Keep an empty HTML comment, so the compiler still sees a node there
					// (e.g. a block that holds only a `svelte-ignore` comment is not empty).
					`<!--${tokenText.slice(4, -3).replace(/[^\t\n\r ]/g, ' ')}-->`
				: tokenText.replace(/[^\t\n\r ]/g, ' '));
		start = token.range[1];
	}
	code += baseText.slice(start);
	return code;
}

/** Returns the result of transforming the required script for the transform. */
function* transformScripts(context: RuleContext, text: string) {
	const transform = isUseTypeScript(context)
		? hasTypeScript(context)
			? transformWithTypescript
			: transformWithBabel
		: isUseBabel(context)
			? transformWithBabel
			: null;

	const sourceCode = context.sourceCode;
	if (transform) {
		const root = sourceCode.ast;
		for (const node of root.body) {
			if (node.type === 'SvelteScriptElement') {
				const result = transform(node, text, context);
				if (result) {
					yield result;
				}
			}
		}
	}
}

/** Checks whether the component has `<svelte:options runes>` */
function hasSvelteOptionsRunes(program: AST.SvelteProgram) {
	return program.body.some(
		(body) =>
			body.type === 'SvelteElement' &&
			body.kind === 'special' &&
			body.name.name === 'svelte:options' &&
			Boolean(findAttribute(body, 'runes'))
	);
}

function isCustomElement(program: AST.SvelteProgram) {
	return program.body.some((body) => {
		if (body.type !== 'SvelteElement' || body.kind !== 'special') {
			return false;
		}
		if (body.name.name !== 'svelte:options') {
			return false;
		}

		return Boolean(findAttribute(body, 'tag')) || Boolean(findAttribute(body, 'customElement'));
	});
}

/**
 * Resolve `compilerOptions.runes`.
 * Call the function form here with the real filename,
 * because `compile()` gets no filename and Svelte < 5.54 accepts only a boolean.
 */
function resolveRunes(runes: unknown, filename: string): boolean | undefined {
	const value =
		typeof runes === 'function'
			? (runes as (options: { filename: string }) => unknown)({ filename })
			: runes;
	return value == null ? undefined : Boolean(value);
}

/**
 * Get compile warnings
 */
function getWarningsFromCode(code: string, context: RuleContext): SvelteCompileWarnings {
	try {
		const svelteConfig = context.sourceCode.parserServices.svelteParseContext?.svelteConfig;
		const compilerOptions = svelteConfig?.compilerOptions ?? {};
		// `tag` exists only in Svelte v3 and v4.
		const { tag } = compilerOptions as { tag?: string | null };
		const result = compiler.compile(code, {
			...(svelteVersion === '5'
				? {
						runes: resolveRunes(compilerOptions.runes, context.filename),
						// Svelte < 5.36 throws on the unknown `experimental` option, so pass it only when set.
						...(compilerOptions.experimental?.async != null
							? { experimental: { async: compilerOptions.experimental.async } }
							: {})
					}
				: {}),
			// Svelte 3 warns about a custom element when `tag` is undefined, but not when it is null. Svelte 5 throws on the `tag` option.
			...(svelteVersion === '3/4' && tag !== undefined ? { tag } : {}),
			generate: false,
			...(isCustomElementByConfig(context) || isCustomElement(context.sourceCode.ast)
				? { customElement: true }
				: {})
		});

		// `metadata.runes` exists only in Svelte v5.
		const detectedRunes = (result as { metadata?: { runes?: boolean } }).metadata?.runes;
		const configRunes =
			typeof compilerOptions.runes === 'function'
				? compilerOptions.runes({ filename: context.filename })
				: compilerOptions.runes;
		return {
			warnings: result.warnings as Warning[],
			kind: 'warn',
			// We don't pass `compilerOptions.runes` to the compiler,
			// so apply it here. `<svelte:options runes>` wins over it, as in Svelte.
			runes: hasSvelteOptionsRunes(context.sourceCode.ast)
				? detectedRunes
				: (configRunes ?? detectedRunes)
		};
		// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ignore
	} catch (e: any) {
		return {
			warnings: [
				{
					code: e.code,
					message: e.message,
					start: e.start,
					end: e.end
				}
			],
			kind: 'error'
		};
	}
}

/** Find the ignore comment items that do not ignore any of the given warnings. */
function findUnusedIgnores(
	warnings: Warning[],
	stripStyleElements: AST.SvelteStyleElement[],
	ignoreComments: IgnoreItem[],
	context: RuleContext,
	runes: boolean | undefined
): IgnoreItem[] {
	const sourceCode = context.sourceCode;
	const unusedIgnores = new Set(ignoreComments);
	// In runes mode, Svelte reads the codes after the first one without a comma as prose.
	const readIgnores = runes
		? ignoreComments.filter((item) => item.readInRunesMode)
		: ignoreComments;

	for (const warning of warnings) {
		if (!warning.code) {
			continue;
		}
		for (const node of iterateNestedScriptNodes(warning)) {
			checkComments(warning, node);
		}
		let node: IgnoreTargetNode | null = getWarningNode(warning);
		while (node) {
			checkComments(warning, node);
			node = getIgnoreParent(node);
		}
	}

	// Stripped styles are ignored from compilation and cannot determine css errors.
	for (const node of stripStyleElements) {
		for (const comment of extractLeadingComments(context, node).reverse()) {
			const ignoreItem = readIgnores.find(
				(item) =>
					item.token === comment &&
					(CSS_WARN_CODES.has(item.code) || CSS_WARN_CODES.has(item.codeForV5))
			);
			if (ignoreItem) {
				unusedIgnores.delete(ignoreItem);
				break;
			}
		}
	}
	return [...unusedIgnores];

	/** Mark a leading comment of the node as used if it ignores the warning */
	function checkComments(warning: Warning, node: ASTNodeWithParent) {
		for (const comment of extractLeadingComments(context, node).reverse()) {
			if (isTrailingComment(comment)) {
				continue;
			}
			const ignoreItem = readIgnores.find(
				(item) =>
					item.token === comment && (item.code === warning.code || item.codeForV5 === warning.code)
			);
			if (ignoreItem) {
				unusedIgnores.delete(ignoreItem);
				break;
			}
		}
	}

	/**
	 * Iterate over the JS nodes that contain the warning position, from the innermost node
	 * up to (but not including) the top-level statement or the template node.
	 * Svelte 5 honors a svelte-ignore comment on any of these nodes.
	 * Svelte 3/4 only checks the comments of top-level statements.
	 */
	function* iterateNestedScriptNodes(warning: Warning): Iterable<ASTNodeWithParent> {
		if (svelteVersion !== '5') {
			return;
		}
		const { start } = getWarningIndexes(warning);
		if (start == null) {
			return;
		}
		let node = sourceCode.getNodeByRangeIndex(start);
		while (node && isJSNode(node) && node.parent && node.parent.type !== 'Program') {
			yield node;
			node = node.parent;
		}
	}

	/**
	 * Checks whether the compiler attaches the given comment as a trailing comment of the
	 * previous node (e.g. `a, // comment`). Such a comment does not apply to the next node.
	 * This follows the comment handling of the compiler:
	 * https://github.com/sveltejs/svelte/blob/db5a999b7114cc92c8923fac0a6a733e934cc264/packages/svelte/src/compiler/phases/1-parse/acorn.js#L230-L274
	 */
	function isTrailingComment(comment: AST.Token | AST.Comment): boolean {
		if (comment.type !== 'Line' && comment.type !== 'Block') {
			return false;
		}
		const text = sourceCode.text;
		const commentStart = comment.range[0];
		let index = commentStart;
		while (index > 0 && /[\t ),]/u.test(text[index - 1])) {
			index--;
		}
		for (; index > 0 && index <= commentStart; index++) {
			let node = sourceCode.getNodeByRangeIndex(index - 1);
			while (node && isJSNode(node)) {
				if (node.range[1] === index) {
					return true;
				}
				node = node.parent;
			}
		}
		return false;
	}

	/** Checks whether the given node is a JS node */
	function isJSNode(node: ASTNodeWithParent | AST.SvelteProgram): node is ASTNodeWithParent {
		return node.type !== 'Program' && !node.type.startsWith('Svelte');
	}

	/** Get ignore target parent node */
	function getIgnoreParent(node: IgnoreTargetNode): IgnoreTargetNode | null {
		if (
			node.type !== 'SvelteElement' &&
			node.type !== 'SvelteIfBlock' &&
			node.type !== 'SvelteKeyBlock' &&
			node.type !== 'SvelteEachBlock' &&
			node.type !== 'SvelteAwaitBlock'
		) {
			return null;
		}
		const parent = node.parent;
		if (parent.type === 'SvelteElseBlock') {
			return parent.parent; // SvelteIfBlock or SvelteEachBlock
		}
		if (
			parent.type === 'SvelteAwaitPendingBlock' ||
			parent.type === 'SvelteAwaitThenBlock' ||
			parent.type === 'SvelteAwaitCatchBlock'
		) {
			return parent.parent; // SvelteAwaitBlock
		}
		if (
			parent.type !== 'SvelteElement' &&
			parent.type !== 'SvelteIfBlock' &&
			parent.type !== 'SvelteKeyBlock' &&
			parent.type !== 'SvelteEachBlock'
			// && parent.type !== "SvelteAwaitBlock"
		) {
			return null;
		}
		return parent;
	}

	/** Get warning node */
	function getWarningNode(warning: Warning): WarningTargetNode | null {
		const indexes = getWarningIndexes(warning);
		if (indexes.start != null) {
			const node = getWarningTargetNodeFromIndex(indexes.start);
			if (node) {
				return node;
			}
			if (indexes.end != null) {
				const center = Math.floor(indexes.start + (indexes.end - indexes.start) / 2);
				return getWarningTargetNodeFromIndex(center);
			}
		}
		if (indexes.end != null) {
			return getWarningTargetNodeFromIndex(indexes.end);
		}

		return null;
	}

	/**
	 * Get warning target node from the given index
	 */
	function getWarningTargetNodeFromIndex(index: number): WarningTargetNode | null {
		let targetNode = sourceCode.getNodeByRangeIndex(index);
		while (targetNode) {
			if (targetNode.type === 'SvelteElement' || targetNode.type === 'SvelteStyleElement') {
				return targetNode;
			}
			if (targetNode.parent) {
				if (
					targetNode.parent.type === 'Program' ||
					targetNode.parent.type === 'SvelteScriptElement'
				) {
					return targetNode as WarningTargetNode;
				}
			} else {
				return null;
			}
			targetNode = targetNode.parent || null;
		}
		return null;
	}

	/** Get warning index */
	function getWarningIndexes(warning: Warning) {
		const start = warning.start && sourceCode.getIndexFromLoc(warning.start);
		const end = warning.end && sourceCode.getIndexFromLoc(warning.end);
		return { start, end };
	}
}

/**
 * Check if using TypeScript.
 */
function isUseTypeScript(context: RuleContext) {
	const sourceCode = context.sourceCode;
	if (sourceCode.parserServices.esTreeNodeToTSNodeMap) return true;
	const root = sourceCode.ast;

	for (const node of root.body) {
		if (node.type === 'SvelteScriptElement') {
			const lang = getLangValue(node)?.toLowerCase();
			if (lang === 'ts' || lang === 'typescript') {
				return true;
			}
		}
	}
	return false;
}

/**
 * Check if using Babel.
 */
function isUseBabel(context: RuleContext) {
	// `context.parserOptions` was removed in ESLint v10.
	const parser = context.languageOptions?.parserOptions?.parser ?? context.parserOptions?.parser;
	if (!parser) {
		return false;
	}
	const sourceCode = context.sourceCode;
	const root = sourceCode.ast;

	let scriptLang = 'js';

	for (const node of root.body) {
		if (node.type === 'SvelteScriptElement') {
			const lang = getLangValue(node)?.toLowerCase();
			if (lang === 'ts' || lang === 'typescript') {
				scriptLang = lang;
				break;
			}
		}
	}

	const parserName = getParserName(scriptLang, parser);
	if (!parserName) {
		return false;
	}
	if (parserName === '@babel/eslint-parser') {
		return true;
	}
	if (parserName.includes('@babel/eslint-parser')) {
		let targetPath = parserName;
		while (targetPath) {
			const pkgPath = path.join(targetPath, 'package.json');
			if (fs.existsSync(pkgPath)) {
				try {
					return JSON.parse(fs.readFileSync(pkgPath, 'utf-8'))?.name === '@babel/eslint-parser';
				} catch {
					return false;
				}
			}
			const parent = path.dirname(targetPath);
			if (targetPath === parent) {
				break;
			}
			targetPath = parent;
		}
	}
	return false;

	/** Get script parser name */
	function getParserName(lang: string, parser: string | Record<string, string>): string | null {
		if (typeof parser === 'string') {
			return parser;
		} else if (typeof parser === 'object') {
			const name = parser[lang];
			if (typeof name === 'string') {
				return name;
			}
		}
		return null;
	}
}
