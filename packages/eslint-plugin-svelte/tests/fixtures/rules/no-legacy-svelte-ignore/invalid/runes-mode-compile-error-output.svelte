<script>
	let { src } = $props();
	export let unused;
</script>

<!-- svelte-ignore a11y_autofocus a11y-missing-attribute -->
<img {src} autofocus />
