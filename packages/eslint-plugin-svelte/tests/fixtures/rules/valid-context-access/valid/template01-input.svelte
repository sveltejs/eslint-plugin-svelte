<script>
	import { getContext, hasContext, setContext } from 'svelte';

	export let key = 'key';
	const get = () => getContext('b');
	const action = () => {
		getContext('c');
	};
	// It also runs during the initialization.
	$: setContext(key, 1);
</script>

{#if hasContext('a')}
	{@const a = getContext('a')}
	<p use:action title={get()}>{a}{setContext('d', 1) && ''}</p>
{/if}
<Child format={() => getContext('a')} />
