<script>
  export let items = [];
</script>

<!-- HTML attribute names are not case-sensitive -->
<p CLASS="empty">Heading</p>
{#each items as item}
  <div>{item}</div>
{:else}
  <p class="empty">No results</p>
{/each}
<p>Text</p>

<style>
  .empty {
    color: red;
  }
</style>
