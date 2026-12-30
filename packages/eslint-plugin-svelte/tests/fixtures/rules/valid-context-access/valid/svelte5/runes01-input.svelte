<script>
	import { getContext, setContext, untrack } from 'svelte';

	let { key } = $props();
	const value = $derived(getContext(key));
	const other = $derived.by(() => getContext(key));
	$effect(() => {
		getContext(key);
	});
	setContext(
		'state',
		$state({
			get value() {
				return value;
			}
		})
	);
	untrack(() => setContext('a', 1));
	const attachment = () => {
		getContext(key);
	};
</script>

<p {@attach attachment}>{other}</p>
