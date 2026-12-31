<script context="module" lang="ts">
	import { goto } from '$app/navigation';
	import { asset as moduleAsset, resolve } from '$app/paths';
	import { local } from './local';

	const asset = moduleAsset;
	const link = resolve;
	const other = local;
	let changed = resolve;
	export function change() {
		changed = local;
		goto(changed('/a'));
		goto(other('/a'));
	}
</script>

<script lang="ts">
	let asset = local;
	export let link = resolve;
	const other = resolve;
	const changed = resolve;
	let state = resolve;
	state = local;
	var twice = resolve;
	var twice = local;
	const open = () => goto(asset('/a'));
</script>

<a href={asset('/a')} on:click={open}>A</a>
<a href={link('/a')}>A</a>
<a href={state('/a')}>A</a>
<a href={twice('/a')}>A</a>
<a href={other('/a')}>A</a>
<a href={changed('/a')}>A</a>
