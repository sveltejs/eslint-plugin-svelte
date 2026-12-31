<script>
	import Card from './Card.svelte';
	export let shadowrootmode = 'open';
</script>

<my-card>
	<template shadowrootmode="open">
		<header><slot name="title"></slot></header>
		{#if true}<slot></slot>{/if}
		<Card><slot name="in-component"></slot></Card>
	</template>
	<h1 slot="title">Hello</h1>
</my-card>
<my-card>
	<template {shadowrootmode}><slot></slot></template>
</my-card>
<my-card>
	<template shadowrootmode={shadowrootmode}><slot></slot></template>
</my-card>
