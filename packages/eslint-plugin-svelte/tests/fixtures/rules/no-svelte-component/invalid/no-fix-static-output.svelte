<script>
	import A, { Named } from './A.svelte';
	import { DevTools } from './devtools.js';
	import Widget from './widget.js';
	let state = $state({ Comp: null });
	const Snap = $state.snapshot(state.Comp);
	const Eager = $state.eager(state.Comp);
	const Id = $props.id();
</script>

<svelte:component this={Named} />
<svelte:component this={DevTools} />
<svelte:component this={Widget} />
<svelte:component this={Snap} />
<svelte:component this={Eager} />
<svelte:component this={Id} />
<svelte:component this={globalThis.OptionalWidget} />
<svelte:component this={window.Widgets.Header} />
<A />
