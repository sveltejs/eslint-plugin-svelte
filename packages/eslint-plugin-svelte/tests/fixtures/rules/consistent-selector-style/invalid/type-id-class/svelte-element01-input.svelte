<script>
  export let items = [];
</script>

<!-- The tag name is known -->
{#each items as item}
  <p class="item">{item}</p>
{/each}
<svelte:element this="p" class="item">Item</svelte:element>
<svelte:element this={"b"} class="bold">Bold</svelte:element>

<style>
  .item {
    color: red;
  }

  .bold {
    color: red;
  }
</style>
