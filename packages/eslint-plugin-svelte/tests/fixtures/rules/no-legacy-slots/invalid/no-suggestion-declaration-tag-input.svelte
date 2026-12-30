<script>
	import Card from './Card.svelte';
	let { outer } = $props();
</script>

<Card>
	{const title = 'Hello'}
	<p>{title}</p>
	<h2 slot="title">Heading</h2>
</Card>
<Card>
	{let outer = 'Hello'}
	<p>{outer}</p>
	<h2 slot="header">{outer}</h2>
</Card>
