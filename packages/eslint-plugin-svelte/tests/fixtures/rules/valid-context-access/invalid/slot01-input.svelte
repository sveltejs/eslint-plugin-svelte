<script>
	import { getContext } from 'svelte';

	const onslotchange = () => getContext('a'); // error
</script>

<div>
	<template shadowrootmode="open">
		<p><slot {onslotchange} /></p>
	</template>
</div>
