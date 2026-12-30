<script lang="ts">
	declare const widgets: any;
	let { count } = $props();
</script>

<svelte:component this={widgets.Header} {count} />
