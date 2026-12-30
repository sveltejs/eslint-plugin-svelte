<script>
	export let c = true;
</script>

<!-- A later shorthand or longhand stays in the attribute: no fix for the first one -->
<div style="padding: 4px; padding-left: 12px; padding-left: var(--indent, 12px)">1</div>
<div style="padding: 4px; padding-left: 12px; {c ? 'padding-left: 6px' : ''}">2</div>
<div style="margin-top: 1px; margin: 4px; margin: var(--m, 4px)">3</div>
<div style="border-top: 1px solid; border-width: 2px; border-width: var(--b, 2px)">4</div>
<!-- Both can move, one after the other -->
<div style="padding: 4px;" style:padding-left="12px">5</div>
