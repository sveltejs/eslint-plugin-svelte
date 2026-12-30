<script>
	import Card from './Card.svelte';
</script>

<Card>
	<svelte:fragment slot="nested"><div><p>Text</div></svelte:fragment>
	<svelte:fragment slot="list"><li>a<li>b</li></svelte:fragment>
	<svelte:fragment slot="void"><p>a</p><br></svelte:fragment>
	<svelte:fragment slot="block">{#if true}<div><p>a</div>{/if}</svelte:fragment>
	<div slot="element"><p>Text</div>
</Card>
