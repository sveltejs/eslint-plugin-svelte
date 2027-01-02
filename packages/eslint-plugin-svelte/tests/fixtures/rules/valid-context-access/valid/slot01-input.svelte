<script>
	import { getContext } from 'svelte';

	const onRead = () => getContext('a');
</script>

<slot {onRead} onOpen={() => getContext('b')} />
<template><slot name="c" {onRead} /></template>
