<script>
	import Card from './Card.svelte';
</script>

<Card>
	{#snippet title()}Inner{/snippet}
	<p slot="header" let:title>{title}</p>
</Card>
