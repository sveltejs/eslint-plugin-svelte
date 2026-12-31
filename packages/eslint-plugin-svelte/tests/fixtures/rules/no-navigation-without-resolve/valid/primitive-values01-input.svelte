<script>
	export let page;
	const ids = ['0', '1'];
</script>

<a href={page || '#top' || '/home'}>Always truthy</a>
<a href={page ?? '#top' ?? '/home'}>Never nullish</a>
{#each ids as id (id)}
	<a href={(id && '#item-' + id) || '/home'}>{id}</a>
{/each}
