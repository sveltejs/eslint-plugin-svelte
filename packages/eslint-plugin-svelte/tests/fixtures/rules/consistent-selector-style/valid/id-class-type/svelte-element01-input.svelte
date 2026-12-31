<script>
  export let items = [];
  export let tag = "h2";
</script>

<!-- It also has the class, and it can be a `b` -->
<svelte:element this={tag} class="empty">Heading</svelte:element>
{#each items as item}
  <div>{item}</div>
{:else}
  <p class="empty">No results</p>
{/each}
{#each items as item}
  <b class="item">{item}</b>
{/each}

<style>
  .empty {
    color: red;
  }

  .item {
    color: red;
  }
</style>
