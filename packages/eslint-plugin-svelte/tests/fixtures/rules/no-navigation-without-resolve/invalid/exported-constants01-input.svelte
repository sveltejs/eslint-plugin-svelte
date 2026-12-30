<script context="module">
	import { goto } from '$app/navigation';
	import { resolve, asset } from '$app/paths';
	export { resolve };

	export const home = '/home';
	export const links = { home: '/home' };
	const menu = [{ href: '/home' }];
	export { menu };
</script>

<script>
	export const about = '/home';

	goto(about);
</script>

<a href={home}>Home</a>
<a href={links.home}>Home</a>
{#each menu as item}
	<a href={item.href}>Home</a>
{/each}
<a href={resolve('/')}>Home</a>
<a href={asset('/guide.pdf')}>Guide</a>
