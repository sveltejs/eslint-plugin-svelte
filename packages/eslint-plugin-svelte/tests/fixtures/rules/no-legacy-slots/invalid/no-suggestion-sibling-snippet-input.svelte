<script>
	import Card from './Card.svelte';
	const title = 'Outer';
</script>

<Card>
	{#snippet title()}Inner{/snippet}
	<p slot="header">{title}</p>
	<svelte:fragment slot="footer">{title}</svelte:fragment>
</Card>
