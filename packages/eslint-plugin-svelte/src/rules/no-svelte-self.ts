import path from 'path';
import type { AST } from 'svelte-eslint-parser';
import { createRule } from '../utils/index.js';
import { getLangValue } from '../utils/ast-utils.js';
import { prepareImport } from '../utils/import-fixer.js';
import type { RuleFixer } from '../types.js';

export default createRule('no-svelte-self', {
	meta: {
		docs: {
			description: 'disallow `<svelte:self>` in favor of importing the component itself',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		hasSuggestions: true,
		schema: [],
		messages: {
			unexpected: '`<svelte:self>` is deprecated. Import the component into itself instead.',
			useImport: 'Import the component. TypeScript then also checks the props of this element.'
		},
		type: 'suggestion',
		conditions: [{ svelteVersions: ['5'] }]
	},
	create(context) {
		// The fix would leave an unused `svelte-ignore` comment.
		const isIgnored = /\bsvelte[-_]self[-_]deprecated\b/u.test(context.sourceCode.text);
		const usesLegacyProps = context.sourceCode.scopeManager.scopes.some((scope) =>
			scope.references.some((reference) =>
				['$$props', '$$restProps'].includes(reference.identifier.name)
			)
		);

		// Svelte does not check the props of `<svelte:self>`, so the fix can cause new type errors.
		const isTypeScript = context.sourceCode.ast.body.some(
			(node) =>
				node.type === 'SvelteScriptElement' &&
				['ts', 'typescript'].includes(getLangValue(node)?.toLowerCase() ?? '')
		);

		/** Replaces the element with the imported component. Yields nothing if this is not safe. */
		function* fix(fixer: RuleFixer, node: AST.SvelteElement) {
			const fileName = path.basename(context.filename);
			const componentName = getComponentName(fileName);
			if (
				!componentName ||
				isIgnored ||
				// The type of the component would depend on itself.
				node.startTag.attributes.some(
					(attribute) =>
						attribute.type === 'SvelteDirective' &&
						attribute.kind === 'EventHandler' &&
						!attribute.expression
				) ||
				(/\slet:/u.test(context.sourceCode.getText(node)) &&
					/<slot[\s/>]/u.test(context.sourceCode.getText(node))) ||
				// The types of `$$props` and `$$restProps` do not have the required props of the component.
				(usesLegacyProps &&
					node.startTag.attributes.some((attribute) => attribute.type === 'SvelteSpreadAttribute'))
			) {
				return;
			}
			const selfImport = prepareImport(context, {
				source: `./${fileName}`,
				imported: 'default',
				local: componentName
			});
			// Svelte reads a tag that does not start with an uppercase letter as an element.
			if (!selfImport || !/^\p{Lu}/u.test(selfImport.local)) {
				return;
			}
			yield* selfImport.fix(fixer);
			yield fixer.replaceText(node.name, selfImport.local);
			if (node.endTag) {
				yield fixer.replaceText(node.endTag, `</${selfImport.local}>`);
			}
		}

		return {
			SvelteElement(node) {
				if (node.kind !== 'special' || node.name.name !== 'svelte:self') {
					return;
				}
				context.report({
					node: node.startTag,
					messageId: 'unexpected',
					fix: isTypeScript ? null : (fixer) => fix(fixer, node),
					suggest: isTypeScript
						? [{ messageId: 'useImport', fix: (fixer) => fix(fixer, node) }]
						: []
				});
			}
		};
	}
});

/** Get the component name from the file name. e.g. `tree-node.svelte` -> `TreeNode` */
function getComponentName(fileName: string): string | null {
	if (!fileName.endsWith('.svelte') || /['\\]/u.test(fileName)) {
		return null;
	}
	const name = fileName
		.slice(0, -'.svelte'.length)
		.split(/[^\w$]+/u)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join('');
	return /^[A-Z]/u.test(name) ? name : null;
}
