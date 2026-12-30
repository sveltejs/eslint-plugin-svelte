<script>
	let c = true;
	let w = '1px';
	let font = 'Arial';
</script>

<!-- comments: no fix, because Svelte 5 also changes the value when it removes them -->
<div style="color: a /* c */ b; width: 1px">1</div>
<div style="width: 1px; color: /* x */ red">2</div>
<div style="color: /* x */ {c ? 'red' : 'blue'} /* y */">3</div>
<div style="color: a /* c */ {w}">4</div>

<!-- quotes: no fix if there are double quotes in the text -->
<div style:font-family="'Arial'">5</div>
<div style='font-family: "Arial", sans-serif; width: 1px'>6</div>
<div style:color="{c ? "red" : "blue"}">7</div>
<div style='font-family: {font} "x"'>8</div>

<!-- duplicated properties: no fix for the whole element -->
<div style="COLOR: red; color: blue">14</div>
<div style:--x="red" style="--X: blue">15</div>
<div style="color: red; width: 1px; color: blue">16</div>
<div style="color: blue; {c ? 'color: red' : ''}">17</div>
<div style="{c ? 'color: red' : ''}; color: blue">18</div>
<div style="{c ? 'color: red' : ''}; {c ? '' : 'color: blue'}">19</div>
<div style="color: red; {c ? 'width: 1px' : 'color: blue'}">20</div>
