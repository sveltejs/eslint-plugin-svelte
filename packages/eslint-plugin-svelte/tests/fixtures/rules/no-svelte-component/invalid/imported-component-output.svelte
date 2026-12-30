<script>
	import A from './A.svelte';
	let { count } = $props();
</script>

<A {count} />
