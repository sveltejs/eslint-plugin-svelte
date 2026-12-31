<script>
	import { getContext } from 'svelte';

	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';

	let items = $state([1, 2]);
	const options = getContext('options');
	const enter = () => ({ duration: getContext('duration') });
</script>

{#each items as item (item)}
	<p animate:flip={options}>{item}</p>
{/each}
<p in:fade={getContext('options')} out:fade={options}>Text</p>
<p in:enter use:fade={getContext('options')}>Text</p>
