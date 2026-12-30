<script>
	export let c = true;
</script>

<!-- Svelte 3 and 4 write `null !important` on the server: no fix -->
<div style={c ? 'color: red !important' : ''}>1</div>
<div style="{c ? '--accent: red !important' : ''}; color: var(--accent, blue)">2</div>
<!-- fix -->
<div style:color={c ? 'red' : null}>3</div>
