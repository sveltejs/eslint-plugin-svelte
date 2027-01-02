<script lang="ts">
	let { show }: { show: boolean } = $props();
	const links: string[] = $derived(show ? ['#top'] : []);
</script>

<a href={links[0] ?? '/home'}>The item can be missing</a>
