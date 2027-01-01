<script>
	const meta = { $$slots: true };
	const { $$slots: slots } = meta;

	function inspect($$slots) {
		return $$slots ?? slots ?? meta.$$slots;
	}
</script>

{inspect({})}
