<script module lang="ts">
	import * as paths from '$app/paths';

	const { asset } = paths;
	const guide = asset('/guide.pdf');
</script>

<script lang="ts">
	let { asset }: { asset: string } = $props();
</script>

<a href={guide}>{asset}</a>
