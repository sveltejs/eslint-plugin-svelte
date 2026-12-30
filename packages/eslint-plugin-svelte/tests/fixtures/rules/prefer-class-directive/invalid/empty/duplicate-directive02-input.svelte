<script>
	export let a;
	export let b;
	export let foo;
</script>

<!-- Another part of the attribute can give the same class: no fix -->
<div class="x {a ? 'x' : ''}">1</div>
<div class="{a ? 'x' : ''} y {b ? 'z x' : foo}">2</div>
<div class="{a ? 'x' : ''} {b && 'x'}">3</div>
<div class="{a ? 'x' : ''} {`y ${b ? 'x' : ''}`}">4</div>
<div class="{a ? 'x-y' : ''} x{b ? '-y' : '-z'}">5</div>
<div class="{a ? 'x' : ''} {'y ' + (b ? 'x' : 'z')}">6</div>
<!-- Not the same class: fix -->
<div class="x {a ? 'x-y' : ''}">7</div>
<div class="{a ? 'y' : ''} x{b ? '-y' : '-z'}">8</div>
<div class="{a ? 'x' : ''} {foo}">9</div>
