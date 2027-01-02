<script lang="ts">
	import { resolve } from '$app/paths';

	export let show: boolean;
	export let count: bigint;

	const paths: string[] = show ? [resolve('/more')] : [];
	const path = paths[0];
</script>

<a href={resolve('/test') + path}>Path of a variable with an item</a>
<a href={(count && '#list') || '/test'}>A bigint can be falsy</a>
