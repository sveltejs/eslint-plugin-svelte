<script>
	import HomeIcon from './HomeIcon.svelte';

	const links = [{ href: '/home', icon: HomeIcon }];
	$inspect(links);
	console.log(links);
	const text = JSON.stringify(links);
	const copy = $state.snapshot(links);
	copy[0].href = text;
</script>

{#each links as link (link.href)}
	<a href={link.href}><link.icon /></a>
{/each}
