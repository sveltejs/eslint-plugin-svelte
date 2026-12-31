<script lang="ts">
	type filters = Record<string, string>;
	interface items {
		length: number;
	}
	import type { imported } from './types';
	class both {}
	$: filters = {};
	$: items = [];
	$: imported = 1;
	$: both = 1;
	export function apply(next: filters) {
		filters = next;
	}
</script>

{JSON.stringify(filters)}
