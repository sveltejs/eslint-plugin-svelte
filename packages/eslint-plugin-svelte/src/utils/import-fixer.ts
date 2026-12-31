import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import type { RuleContext } from '../types.js';
import { findAttribute } from './ast-utils.js';

type ImportRequest = {
	source: string;
	/** The exported name, or `default` for a default import. */
	imported: string;
	/** The local name to use when a new import is added. */
	local: string;
};

type ImportResult = {
	/** The local name that refers to the import. */
	local: string;
	/** Adds the import. Yields nothing if the import already exists. */
	fix: (fixer: Rule.RuleFixer) => Iterable<Rule.Fix>;
};

/**
 * Finds the requested import, or prepares a fix that adds it.
 * Returns null if no import can be used because its local name is already in use or shadowed,
 * or because the file has an external script.
 */
export function prepareImport(context: RuleContext, request: ImportRequest): ImportResult | null {
	const { sourceCode } = context;
	const programBody = sourceCode.ast.body as unknown as (
		| TSESTree.ProgramStatement
		| AST.SvelteScriptElement
		| AST.SvelteElement
	)[];
	const scripts = programBody.filter((node) => node.type === 'SvelteScriptElement');
	const isSvelte = Boolean(sourceCode.parserServices.isSvelte);
	const statements = (
		isSvelte ? scripts.flatMap((script) => script.body) : programBody
	) as TSESTree.ProgramStatement[];
	const imports = statements.filter((node) => node.type === 'ImportDeclaration');

	const sameSourceImports = imports.filter(
		(node) => node.source.value === request.source && node.importKind !== 'type'
	);
	if (
		// The rule can't see what the external script uses, and `svelte-preprocess` ignores `src` if the
		// script has content.
		programBody.some(
			(node) =>
				(node.type === 'SvelteScriptElement' ||
					// The parser reads `<script src="..." />` as an HTML element.
					(node.type === 'SvelteElement' && node.kind === 'html' && node.name.name === 'script')) &&
				findAttribute(node, 'src')
		)
	) {
		return null;
	}

	for (const node of sameSourceImports) {
		for (const specifier of node.specifiers) {
			if (
				getImportedName(specifier) === request.imported &&
				!isShadowed(context, specifier.local.name)
			) {
				return { local: specifier.local.name, fix: () => [] };
			}
		}
	}

	if (isNameUsed(context, request.local)) {
		return null;
	}

	return { local: request.local, fix };

	/** Adds the import */
	function* fix(fixer: Rule.RuleFixer): Iterable<Rule.Fix> {
		const namedSpecifier =
			request.imported === request.local
				? request.local
				: `${request.imported} as ${request.local}`;
		if (request.imported !== 'default') {
			for (const node of sameSourceImports) {
				const last = node.specifiers.at(-1);
				if (last?.type === 'ImportSpecifier') {
					yield fixer.insertTextAfterRange(last.range, `, ${namedSpecifier}`);
					return;
				}
			}
		}

		const specifier = request.imported === 'default' ? request.local : `{ ${namedSpecifier} }`;
		const text = `import ${specifier} from '${request.source}';`;

		const lastImport = imports.at(-1);
		if (lastImport) {
			yield fixer.insertTextAfterRange(
				[lastImport.range[0], getEndWithComments(context, lastImport)],
				`\n${getIndent(context, lastImport)}${text}`
			);
			return;
		}
		if (statements.length) {
			const first = getFirstWithComments(context, statements[0]);
			yield fixer.insertTextBeforeRange(first.range, `${text}\n${getIndent(context, first)}`);
			return;
		}
		if (scripts.length) {
			// Comments such as `@ts-nocheck` must stay at the top.
			const [start, end] = scripts[0].range;
			const lastComment = sourceCode.ast.comments
				.filter((comment) => start <= comment.range[0] && comment.range[1] <= end)
				.at(-1);
			yield lastComment
				? fixer.insertTextAfterRange(lastComment.range, `\n\t${text}`)
				: fixer.insertTextAfterRange(scripts[0].startTag.range, `\n\t${text}\n`);
			return;
		}
		yield fixer.insertTextBeforeRange(
			[0, 0],
			isSvelte ? `<script>\n\t${text}\n</script>\n\n` : `${text}\n`
		);
	}
}

/** Returns the export that the given specifier imports, or `null` for a namespace or a type. */
export function getImportedName(specifier: TSESTree.ImportClause): string | null {
	if (specifier.type === 'ImportDefaultSpecifier') {
		return 'default';
	}
	if (specifier.type === 'ImportNamespaceSpecifier' || specifier.importKind === 'type') {
		return null;
	}
	return specifier.imported.type === 'Identifier'
		? specifier.imported.name
		: specifier.imported.value;
}

function isNameUsed(context: RuleContext, name: string): boolean {
	const { sourceCode } = context;
	return (
		sourceCode.scopeManager.scopes.some(
			(scope) =>
				// The global scope also has the configured globals, such as the ones of browsers.
				(scope.type === 'global'
					? Boolean(scope.set.get(name)?.defs.length)
					: scope.set.has(name)) ||
				scope.references.some((reference) => reference.identifier.name === name)
		) ||
		// JSDoc can also declare types or use global ones, e.g. `@import { name } from './types'` or `@type {name}`.
		sourceCode.ast.comments.some(
			(comment) =>
				isJSDoc(comment) &&
				comment.value.includes('@') &&
				comment.value.split(/[^\w$]+/u).includes(name)
		)
	);
}

/** Checks whether a name of the module is declared again in an inner scope. */
function isShadowed(context: RuleContext, name: string): boolean {
	return context.sourceCode.scopeManager.scopes.some(
		(scope) => scope.type !== 'global' && scope.type !== 'module' && scope.set.has(name)
	);
}

/** Get the end of the statement, including the comments that follow it on the same line. */
function getEndWithComments(context: RuleContext, node: TSESTree.ProgramStatement): number {
	const { sourceCode } = context;
	const { line } = node.loc.end;
	const comments = (sourceCode.getCommentsAfter(node) as TSESTree.Comment[]).filter(
		(comment) => comment.loc.start.line === line
	);
	const last = comments.at(-1);
	if (
		!last ||
		last.loc.end.line !== line ||
		// These comments are for the next statement.
		comments.some(
			(comment) =>
				isTSNextLineDirective(comment) || /^[\s*]*eslint-disable-next-line\b/u.test(comment.value)
		)
	) {
		return node.range[1];
	}
	const rest = sourceCode.lines[line - 1].slice(last.loc.end.column);
	return rest.trim() ? node.range[1] : last.range[1];
}

/** Get the first of the comments attached to the statement (e.g. JSDoc), or the statement itself. */
function getFirstWithComments(
	context: RuleContext,
	node: TSESTree.ProgramStatement
): TSESTree.ProgramStatement | TSESTree.Comment {
	let first: TSESTree.ProgramStatement | TSESTree.Comment = node;
	const comments = context.sourceCode.getCommentsBefore(node) as TSESTree.Comment[];
	let detached = false;
	for (const comment of comments.reverse()) {
		// These must stay at the top of the file.
		if (
			(comment.type as string) === 'Shebang' ||
			/^[\s*/]*@ts-(?:no)?check\b/u.test(comment.value)
		) {
			break;
		}
		detached ||= comment.loc.end.line < first.loc.start.line - 1;
		// These comments also apply to the statement if they are followed by blank lines.
		if (
			!detached ||
			isJSDoc(comment) ||
			isTSNextLineDirective(comment) ||
			/^\s*svelte-ignore\s/u.test(comment.value)
		) {
			first = comment;
			detached = false;
		}
	}
	return first;
}

function isTSNextLineDirective(comment: TSESTree.Comment): boolean {
	return /^[\s*/]*@ts-(?:expect-error|ignore)\b/u.test(comment.value);
}

function isJSDoc(comment: { type: string; value: string }): boolean {
	return comment.type === 'Block' && comment.value.startsWith('*');
}

function getIndent(context: RuleContext, node: TSESTree.Node | TSESTree.Comment): string {
	return /^\s*/u.exec(context.sourceCode.lines[node.loc.start.line - 1])![0];
}
