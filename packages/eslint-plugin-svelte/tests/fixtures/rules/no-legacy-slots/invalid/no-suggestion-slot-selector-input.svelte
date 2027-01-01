<script>
	import Card from './Card.svelte';
</script>

<Card><h1 slot="header">Hello</h1></Card>

<style>
	[slot='header'] {
		color: red;
	}
</style>
