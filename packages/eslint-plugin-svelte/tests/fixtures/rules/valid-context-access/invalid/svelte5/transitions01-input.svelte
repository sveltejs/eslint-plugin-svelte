<script>
	import { getContext } from 'svelte';

	import { flip } from 'svelte/animate';
	import { crossfade, fade } from 'svelte/transition';

	let items = $state([1, 2]);
	const getOptions = () => getContext('options'); // error
	const leave = () => ({ duration: getContext('duration') }); // error
	const move = () => ({ duration: getContext('duration') }); // error
	const enter = () => () => ({ duration: getContext('duration') }); // error
	const enterWithTick = () => ({ tick: () => getContext('duration') }); // error
	const [send, receive] = crossfade({
		fallback: () => getContext('fallback') // error
	});
</script>

{#each items as item (item)}
	<p animate:flip={getContext('options')}>{item}</p>
	<p animate:flip={getOptions()} out:leave>{item}</p>
	<p animate:move in:enter>{item}</p>
	<p in:enterWithTick>{item}</p>
	<p in:receive={{ key: item }} out:send={{ key: item }}>{item}</p>
{/each}
<p out:fade={getContext('options')}>Text</p>
<p transition:fade|global={{ duration: getContext('duration') }}>Text</p>
