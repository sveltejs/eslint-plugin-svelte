<script>
	import { goto } from '$app/navigation';

	let { id, host } = $props();
	goto(new URL('/blog', 'https://svelte.dev'));
</script>

<a href={new URL('/blog', host)}>One</a>
<a href={new URL('/blog', `https://${host}`)}>Two</a>
<a href={new URL(id, 'https://svelte.dev')}>Three</a>
