<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	const years = [2024, 2025];
	const year = 2025;
	const none = 0;

	goto(resolve('/') + year);
</script>

{#each years as item (item)}
	<a href="{resolve('/')}{item}">{item}</a>
{/each}
<a href={none || resolve('/')}>Zero is falsy</a>
