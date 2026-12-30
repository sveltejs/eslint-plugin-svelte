<script>
	import { getContext, setContext, untrack } from 'svelte';

	let { title = getContext('title'), format = () => getContext('format') } = $props();
	const init = () => setContext('a', getContext('b'));
	untrack(init);
	const value = untrack(() => getContext('c'));
	const lookup = $derived(() => getContext('d'));
	const store = $state({ get: () => getContext('e'), save: () => {} });
	const user = store.get();
	$effect(() => {
		untrack(() => getContext('f'));
	});
</script>

{#snippet text(get)}
	{get()}
{/snippet}
{@render text(() => getContext('g'))}
<button onclick={store.save}>{title} {format()} {value} {lookup()} {user}</button>
<input type="checkbox" bind:checked={() => getContext('h'), (v) => console.log(v)} />
