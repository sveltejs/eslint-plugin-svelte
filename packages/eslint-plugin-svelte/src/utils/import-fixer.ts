import type { AST } from 'svelte-eslint-parser';
import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';
import type { RuleContext } from '../types.js';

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
 * Returns null if the import cannot be added because the local name is already in use.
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
	for (const node of sameSourceImports) {
		for (const specifier of node.specifiers) {
			if (getImportedName(specifier) === request.imported) {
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
		if (request.imported !== 'default') {
			for (const node of sameSourceImports) {
				const last = node.specifiers.at(-1);
				if (last?.type === 'ImportSpecifier') {
					yield fixer.insertTextAfterRange(last.range, `, ${request.local}`);
					return;
				}
			}
		}

		const specifier = request.imported === 'default' ? request.local : `{ ${request.local} }`;
		const text = `import ${specifier} from '${request.source}';`;

		const lastImport = imports.at(-1);
		if (lastImport) {
			yield fixer.insertTextAfterRange(
				lastImport.range,
				`\n${getIndent(context, lastImport)}${text}`
			);
			return;
		}
		if (statements.length) {
			const first = statements[0];
			yield fixer.insertTextBeforeRange(first.range, `${text}\n${getIndent(context, first)}`);
			return;
		}
		if (scripts.length) {
			yield fixer.insertTextAfterRange(scripts[0].startTag.range, `\n\t${text}\n`);
			return;
		}
		yield fixer.insertTextBeforeRange(
			[0, 0],
			isSvelte ? `<script>\n\t${text}\n</script>\n\n` : `${text}\n`
		);
	}
}

function getImportedName(specifier: TSESTree.ImportClause): string | null {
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
	return context.sourceCode.scopeManager.scopes.some(
		(scope) =>
			scope.set.has(name) ||
			scope.references.some((reference) => reference.identifier.name === name)
	);
}

function getIndent(context: RuleContext, node: TSESTree.Node): string {
	return /^\s*/u.exec(context.sourceCode.lines[node.loc.start.line - 1])![0];
}
