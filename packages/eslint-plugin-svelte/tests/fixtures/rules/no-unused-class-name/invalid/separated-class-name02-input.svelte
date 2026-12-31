<script lang="ts">
	let { selected } = $props();
	const derivedClass = $derived(` state-${selected}`);
	let stateClass = $state(' on');
	const constClass = ' on' as const;
	const unknownStart = $derived(`${selected}-state`);
</script>

<button class="btn{derivedClass}">1</button>
<button class="btn{stateClass}">2</button>
<button class="btn{constClass}">3</button>
<button class="btn{unknownStart}">4</button>
