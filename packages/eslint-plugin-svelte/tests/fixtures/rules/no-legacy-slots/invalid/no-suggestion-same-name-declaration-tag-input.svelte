<script>
	import Card from './Card.svelte';
	import Heading from './Heading.svelte';
	let { book } = $props();
	const title = 'Hello';
</script>

<Card>
	<Heading slot="title" label={title.toUpperCase()}>{const title = book.title}{title}</Heading>
</Card>
