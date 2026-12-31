<script>
  export let items = [];
  const base = "row";
</script>

{#each items as item}
  {@const cls = `${base} ${base}-${item}`}
  <p class={cls}>{item}</p>
{/each}

<style>
  .row {
    color: red;
  }

  .row-one {
    color: red;
  }
</style>
