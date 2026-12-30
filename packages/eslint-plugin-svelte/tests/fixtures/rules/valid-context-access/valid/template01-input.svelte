<script>
	import { getContext, hasContext } from 'svelte';

	const get = () => getContext('b');
	const action = () => {
		getContext('c');
	};
</script>

{#if hasContext('a')}
	{@const a = getContext('a')}
	<p use:action title={get()}>{a}</p>
{/if}
<Child format={() => getContext('a')} />
