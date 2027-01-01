<script>
  export let Wrapper;
  export let items = [];
</script>

<svelte:component this={Wrapper}>
  {#each items as item}
    <div>{item}</div>
  {:else}
    <p class="empty">Empty</p>
  {/each}
</svelte:component>

{#if items.length > 1}
  <svelte:self>
    <b class="nested">Nested</b>
  </svelte:self>
{/if}

<style>
  .empty {
    color: gray;
  }

  .nested {
    color: red;
  }
</style>
