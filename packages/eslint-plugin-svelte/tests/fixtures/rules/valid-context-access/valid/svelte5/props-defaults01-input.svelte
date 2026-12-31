<script>
	import { getContext, setContext } from 'svelte';

	let { theme = getContext('theme'), mode = $bindable(getContext('mode')) } = $props();
	const { a = getContext('a') } = $derived.by(() => ({}));
	const { b = setContext('b', 1) } = $state({});
</script>

{theme}
{mode}
{a}
{b}
