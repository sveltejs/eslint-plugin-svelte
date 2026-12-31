<script>
  export let items = [];
  export let empty = true;
</script>

<!-- The unknown part can add the class -->
<p class={`summary${empty ? " empty" : ""}`}>Results</p>
{#each items as item}
  <div>{item}</div>
{:else}
  <p class="empty">No results</p>
{/each}

<style>
  .empty {
    color: red;
  }
</style>
