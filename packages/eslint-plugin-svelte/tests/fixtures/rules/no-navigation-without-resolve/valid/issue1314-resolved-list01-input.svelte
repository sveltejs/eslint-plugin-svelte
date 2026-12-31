<script>
	import { resolve } from '$app/paths';

	const resolved = [
		{ title: 'Home', url: resolve('/') },
		{ title: 'Clients', url: resolve('/clients') }
	];
	const plain = [
		{ title: 'Home', url: '/' },
		{ title: 'Clients', url: '/clients' }
	];
</script>

{#each resolved as item (item.title)}
	<a href={item.url}>{item.title}</a>
{/each}
{#each plain as item (item.title)}
	<a href={resolve(item.url)}>{item.title}</a>
{/each}
