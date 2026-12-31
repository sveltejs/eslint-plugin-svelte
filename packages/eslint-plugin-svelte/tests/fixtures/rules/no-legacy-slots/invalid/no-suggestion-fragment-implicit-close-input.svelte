<script>
	import Card from './Card.svelte';
</script>

<Card>
	<svelte:fragment slot="header"><h1>Heading</h1><p>Subtitle</svelte:fragment>
	<svelte:fragment slot="nested"><div><p>Text</svelte:fragment>
	<svelte:fragment slot="list"><li>a<li>b</svelte:fragment>
	<svelte:fragment slot="block">{#if true}a{/if}<p>b</svelte:fragment>
</Card>
