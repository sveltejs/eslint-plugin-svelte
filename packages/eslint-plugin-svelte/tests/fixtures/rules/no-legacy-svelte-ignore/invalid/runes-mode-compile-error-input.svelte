<script>
	let { src } = $props();
	export let unused;
</script>

<!-- svelte-ignore a11y-autofocus a11y-missing-attribute -->
<img {src} autofocus />
