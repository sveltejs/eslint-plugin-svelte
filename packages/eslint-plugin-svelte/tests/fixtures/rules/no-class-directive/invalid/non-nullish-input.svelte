<script lang="ts">
	let { active, size, name }: { active: boolean; size: number; name?: string } = $props();
</script>

<div class="size-{size ? 1 : 2}" class:active></div>
<div class="size-{size + 1}" class:active></div>
<div class="size-{size ? name : 2}" class:active></div>
<div class="size-{name || 'a'}" class:active></div>
<div class="size-{active && name}" class:active></div>
<div class="size-{name!}" class:active></div>
