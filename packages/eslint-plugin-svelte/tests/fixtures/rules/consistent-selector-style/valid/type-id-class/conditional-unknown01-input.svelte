<script>
	let { enabled, active } = $props();
	function modifiers() {
		return active ? ' active' : '';
	}
</script>

<!-- The first two buttons may have the class "active" too. -->
<button class={enabled ? `btn${modifiers()}` : 'disabled'}>1</button>
<button class={enabled && `btn${modifiers()}`}>2</button>
<span class="active">Active</span>

<style>
	.active {
		color: red;
	}
</style>
