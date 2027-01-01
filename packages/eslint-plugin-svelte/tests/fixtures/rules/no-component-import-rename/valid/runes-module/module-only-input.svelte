<script>
	import session from './user-state.svelte';
	import count from './counter.svelte';
</script>

<p>{session.name}: {count.value}</p>
