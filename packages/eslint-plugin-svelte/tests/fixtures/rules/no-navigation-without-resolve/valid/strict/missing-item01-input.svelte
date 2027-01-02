<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	export let show: boolean;

	const links = show ? [{ href: '#intro' }] : [];
	const texts = show ? ['?page=2'] : [];
	const first = links[0];
	const query = texts[0];

	async function visit() {
		if (first) await goto(first.href);
		if (links[0]?.href) await goto(links[0]?.href);
		if (query) await goto(query);
		if (query) await goto(resolve('/test') + query);
	}
</script>

<button on:click={visit}>Visit</button>
