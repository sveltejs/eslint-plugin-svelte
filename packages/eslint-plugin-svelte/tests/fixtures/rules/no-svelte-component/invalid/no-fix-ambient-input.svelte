<script lang="ts">
	import type Types from './Types.svelte';
	import { type Named } from './types.js';
	declare const widgets: any;
	declare class Widgets {
		static Panel?: import('svelte').Component;
	}
	declare function create(): void;
	namespace Space {
		export type Panel = string;
	}
	let { count } = $props();
</script>

<svelte:component this={widgets.Header} {count} />
<svelte:component this={Widgets.Panel} {count} />
<svelte:component this={create.Panel} {count} />
<svelte:component this={Space.Panel} {count} />
<svelte:component this={Types} {count} />
<svelte:component this={Named.Panel} {count} />
