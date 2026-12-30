<script>
	export let active;
	export let other;
</script>

<div style="color: red; {`width: 1px; ${active ? 'color: blue' : ''}`}">1</div>
<div style="color: red; {active ? `width: 1px; ${other && 'color: blue'}` : ''}">2</div>
<div style="{active ? 'color: red' : ''}; {`width: 1px; ${other ? 'color: blue' : ''}`}">3</div>
<div style="color: red; {`width: 1px; ${`height: 1px; ${active ? 'COLOR: blue' : ''}`}`}">4</div>
<div style:color="red" style="{`width: 1px; ${active ? 'height: 1px' : ''}`}">5</div>
