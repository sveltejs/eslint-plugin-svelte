<script lang="ts">
	let { ready }: { ready: boolean } = $props();
</script>

<a href={(ready && '#intro') ?? '/home'}>False is not nullish</a>
