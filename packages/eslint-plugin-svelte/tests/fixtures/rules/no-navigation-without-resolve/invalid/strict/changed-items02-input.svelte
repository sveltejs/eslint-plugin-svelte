<script>
	import { resolve } from '$app/paths';

	const home = $state({ href: resolve('/home') });
	const option = { value: home };
	let selected = $state();
</script>

<select bind:value={selected}><option {...option}>Home</option></select>
{#if selected}<input bind:value={selected.href} />{/if}
<a href={home.href}>Preview</a>
