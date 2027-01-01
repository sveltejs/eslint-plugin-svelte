<script>
	import Card from './Card.svelte';
	import Heading from './Heading.svelte';
	export let book;
	const title = 'Hello';
</script>

<Card>
	<Heading slot="header" label={title}>{@const text = book.title}{text}</Heading>
	<p slot="item" let:item>{#each item.pages as page}{page}{/each}</p>
</Card>
