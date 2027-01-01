<script lang="ts">
	interface Props {
		$$slots?: Record<string, boolean>;
	}

	const meta = { $$slots: true };
	const { $$slots: slots } = meta;

	function inspect($$slots: Props['$$slots']) {
		return $$slots ?? slots ?? meta.$$slots;
	}
</script>

{inspect({})}
