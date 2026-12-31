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
<!-- But the values are -->
<b Class="Bold">Bold</b>
<b Class="Bold">Bold</b>

<style>
  .empty {
    color: red;
  }

  .Bold {
    color: red;
  }
</style>
