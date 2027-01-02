<script lang="ts">
	import Child from './Child.svelte';

	let count = $state(1);
	let called = $derived(() => count);
	let calledAndRendered = $derived(() => count);
	let handler = $derived(() => count);
	let attribute = $derived(() => count);
	let shorthand = $derived(() => count);
	let prop = $derived(() => count);
	let Component = $derived(() => count);
	let action = $derived(() => {});
	let transition = $derived(() => ({}));
	let snippet = $derived(() => count);
	let attachment = $derived(() => {});
	let passed = $derived(() => count);
	let copied = $derived(() => count);
	let compared = $derived(() => count);
	let checked = $derived(() => count);
	let member = $derived(() => count);
	let assertedCall = $derived(() => count);
	let tagged = $derived(() => count);
	let reassigned = $derived(() => count);
	let annotated: () => number = $derived(() => count);
	let typed = $derived(() => count);
	let recursive = $derived(() => `${recursive}`);
	let key = $derived(() => count);
	let unused = $derived(() => count);

	setTimeout(passed);
	const copy = copied;
	const isSame = $derived(compared === copy);
	const type = typeof checked;
	member.call(null);
	(assertedCall as () => number)();
	tagged`text`;
	reassigned = () => 1;
	let other: typeof typed = () => 1;
</script>

{called()}{calledAndRendered}{calledAndRendered()}{isSame}{type}{reassigned}{annotated}{typed}{other()}
{recursive}
<button onclick={handler} title={attribute} {shorthand}>button</button>
<Child value={prop} text="a {prop}" />
<Component />
<div use:action in:transition {@attach attachment}></div>
{@render snippet()}
{#each [1] as item (key)}{item}{/each}
