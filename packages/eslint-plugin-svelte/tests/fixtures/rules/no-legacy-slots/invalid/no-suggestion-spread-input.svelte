<script>
	import Card from './Card.svelte';
	const options = { header: 'Title' };
</script>

<Card {...options}><em slot="header">Hello</em></Card>
