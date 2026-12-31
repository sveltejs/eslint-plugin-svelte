<script>
  export let items = [];
  let changed = "changed";
  let bound = "bound";
  let exported = "exported";
  export { exported };
  const { name } = { name: "name" };
</script>

<!-- These values can change, or they are not known -->
<button on:click={() => (changed = "")}>Change</button>
<input bind:value={bound} />
{#each items as item}
  {@const { cls } = { cls: item }}
  <p class={changed}>{item}</p>
  <b class={bound}>{item}</b>
  <i class={exported}>{item}</i>
  <u class={name}>{item}</u>
  <s class={cls}>{item}</s>
{/each}

<style>
  .changed {
    color: red;
  }

  .bound {
    color: red;
  }

  .exported {
    color: red;
  }

  .name {
    color: red;
  }

  .cls {
    color: red;
  }
</style>
