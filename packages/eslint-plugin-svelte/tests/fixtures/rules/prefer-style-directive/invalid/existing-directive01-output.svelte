<script>
	export let opacity = 0;
	export let w = '1px';
	export let props = {};
</script>

<!-- An existing directive: no fix, because Svelte handles it in another way without the attribute -->
<div style="display: flex; color: blue" style:opacity>1</div>
<div style:opacity="1" style="color: blue">2</div>
<div style="color: {w}" style:width={w}>3</div>
<div style="padding: 4px" style:padding-left="12px">4</div>
<!-- The spread can have a `style`: no fix -->
<div style="color: red" {...props}>5</div>
<div {...props} style="color: red">6</div>
