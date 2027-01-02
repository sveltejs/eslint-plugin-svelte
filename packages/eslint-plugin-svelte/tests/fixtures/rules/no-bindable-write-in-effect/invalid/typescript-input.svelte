<script lang="ts">
	let { value = $bindable<number>() as number }: { value?: number } = $props();

	$effect(() => {
		value = 1;
	});
</script>

{value}
