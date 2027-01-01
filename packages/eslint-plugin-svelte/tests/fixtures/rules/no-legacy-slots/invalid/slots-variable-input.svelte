<script lang="ts">
	const hasHeader: boolean = $$slots.header;
	const copy = { $$slots };
</script>

{#if $$slots.footer}{hasHeader}{copy}{/if}
