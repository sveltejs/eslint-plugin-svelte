<script lang="ts">
	import { resolve } from '$app/paths';

	const other = <T extends string>(path: T) => path;
	const specialized = other<'/a'>;
	let reassigned = resolve<'/a'>;
	reassigned = (path) => path;
</script>

<a href={reassigned('/a')}>A</a>
