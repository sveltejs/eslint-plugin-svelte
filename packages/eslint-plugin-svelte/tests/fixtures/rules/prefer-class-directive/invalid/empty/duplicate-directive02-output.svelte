<script>
	export let a;
	export let b;
	export let n;
	export let foo;
	export let props;
</script>

<!-- Another part of the attribute can give the same class: no fix -->
<div class="x {a ? 'x' : ''}">1</div>
<div class="{a ? 'x' : ''} y {b ? 'z x' : ''}">2</div>
<div class="{a ? 'x' : ''} {b && 'x'}">3</div>
<div class="{a ? 'x' : ''} {`y ${b ? 'x' : ''}`}">4</div>
<div class="{a ? 'x-y' : ''} x{b ? '-y' : '-z'}">5</div>
<div class="{a ? 'x' : ''} {'y ' + (b ? 'x' : 'z')}">6</div>
<div class="{a ? 'x-6' : ''} x-{b ? 6 : 12}">7</div>
<div class="{a ? 'x-0' : ''} x-{n && 6}">8</div>
<!-- Another part of the attribute is unknown: no fix -->
<div class="{a ? 'x' : ''} {foo}">9</div>
<div class="{a ? 'x' : ''} {b ? 'y' : foo}">10</div>
<div class="{a ? 'x' : ''} y-{foo}">11</div>
<div class="{a ? 'x' : ''} {`y ${foo}`}">12</div>
<!-- The spread can have another class: no fix -->
<div class={a ? 'x' : ''} {...props}>13</div>
<div {...props} class="y {a ? 'x' : ''}">14</div>
<!-- Not the same class: fix -->
<div class="x" class:x-y={a}>15</div>
<div class="x{b ? '-y' : '-z'}" class:y={a}>16</div>
<div class="x-{b ? 6 : 12} {b && 'z'}" class:y={a}>17</div>
