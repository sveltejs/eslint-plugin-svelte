import type { AST } from 'svelte-eslint-parser';

export enum ElementOccurenceCount {
	ZeroOrOne,
	One,
	ZeroToInf
}

function multiplyCounts(
	left: ElementOccurenceCount,
	right: ElementOccurenceCount
): ElementOccurenceCount {
	if (left === ElementOccurenceCount.One) {
		return right;
	}
	if (right === ElementOccurenceCount.One) {
		return left;
	}
	if (left === right) {
		return left;
	}
	return ElementOccurenceCount.ZeroToInf;
}

function childElementOccurenceCount(
	parent: AST.SvelteHTMLNode | null,
	child: AST.SvelteHTMLNode
): ElementOccurenceCount {
	if (parent === null) {
		return ElementOccurenceCount.One;
	}
	if (parent.type === 'SvelteEachBlock' && child.type === 'SvelteElseBlock') {
		// The `{:else}` of an `{#each}` block is rendered at most once (when the list is empty), not once per item.
		return ElementOccurenceCount.ZeroOrOne;
	}
	if (
		[
			'SvelteIfBlock',
			'SvelteElseBlock',
			'SvelteAwaitBlock',
			'SvelteAwaitPendingBlock',
			'SvelteAwaitThenBlock',
			'SvelteAwaitCatchBlock'
		].includes(parent.type)
	) {
		return ElementOccurenceCount.ZeroOrOne;
	}
	if (
		['SvelteEachBlock', 'SvelteSnippetBlock'].includes(parent.type) ||
		(parent.type === 'SvelteElement' &&
			(parent.kind === 'component' ||
				// `<svelte:component>` and `<svelte:self>` can render their content many times too.
				(parent.kind === 'special' &&
					['svelte:component', 'svelte:self'].includes(parent.name.name))))
	) {
		return ElementOccurenceCount.ZeroToInf;
	}
	return ElementOccurenceCount.One;
}

export function elementOccurrenceCount(element: AST.SvelteHTMLNode): ElementOccurenceCount {
	const parentCount =
		element.parent !== null ? elementOccurrenceCount(element.parent) : ElementOccurenceCount.One;
	const parentChildCount = childElementOccurenceCount(element.parent, element);
	return multiplyCounts(parentCount, parentChildCount);
}
