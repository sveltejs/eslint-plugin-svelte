<script>
	export let gap = 4;
</script>

<!-- Svelte 4 does not know comments, so `;` ends the value -->
<div style="padding: 4px /* old: 8px; */ {gap}px; color: red">1</div>
<div style="padding: /* a; b: c */ {gap}px">2</div>
<div style="padding: {gap}px /* a; */ 4px">3</div>
<div style="padding: 4px /* {gap}; */ 8px">4</div>
<div style="color: red; padding: 4px /* ; */ 8px">5</div>
<div style="padding: 4px !important /* ; */; color: {gap}">6</div>
<!-- A quote, `url(` or `\` continues after the comment -->
<div style="padding: 4px /* don't */ {gap}px; color: red">7</div>
<div style='padding: 4px /* " */ {gap}px; color: red'>8</div>
<div style="padding: 4px /* url( */ {gap}px; color: red">9</div>
<!-- The property name needs a `:` after it -->
<div style="padding /* a */: {gap}px">10</div>
<div style="padding/* a */: {gap}px">11</div>
<!-- Unclosed comment -->
<div style="padding: {gap}px /* a; color: red">12</div>
