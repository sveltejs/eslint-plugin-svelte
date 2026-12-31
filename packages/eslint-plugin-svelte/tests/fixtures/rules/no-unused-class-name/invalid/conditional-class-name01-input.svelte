<script>
	let { active } = $props();
</script>

<button class="btn{active ? ' active' : null}">1</button>
<button class="btn{active ? ' active' : undefined}">2</button>
<button class="btn{active ? '-active btn' : ''}">3</button>
<button class="btn{!active ? '' : '-active btn'}">4</button>
<button class="btn{(active && ' active') || ''}">5</button>
<button class="btn{(active ? ' active' : null) ?? ' inactive'}">6</button>
<!-- "btn" may be "btnfalse" or "btnnull". -->
<button class="btn{active && ' active'}">7</button>
<button class="{`btn${active ? ' active' : null}`} x">8</button>
