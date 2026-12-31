<script context="module" lang="ts">
	import { local } from './local';

	const asset = local;
	export const name = asset('/a');
</script>

<!-- Svelte 5 does not compile this. -->
<script lang="ts">
	import { asset } from '$app/paths';
</script>

<a href={asset('/guide.pdf')}>{name}</a>
