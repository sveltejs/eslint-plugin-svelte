<script>
	import Card from './Card.svelte';
</script>

<my-card>
	<template shadowrootmode="closed">
		{#if $$slots.title}<slot name="title"></slot>{/if}
		<Card><p slot="header">Header</p></Card>
	</template>
	<slot name="outside" />
</my-card>
<template><slot name="template" /></template>
<Card shadowrootmode="open"><slot name="component" /></Card>
<svelte:element this={'template'} shadowrootmode="open"><slot name="dynamic" /></svelte:element>
