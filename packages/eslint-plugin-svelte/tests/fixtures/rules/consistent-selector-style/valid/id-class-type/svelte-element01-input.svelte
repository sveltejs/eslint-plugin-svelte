<script>
  export let tag = "h2";
</script>

<svelte:element this={tag} class="empty" id="message">Heading</svelte:element>

<p class="empty">No results</p>

<style>
  .empty {
    color: red;
  }

  #message {
    color: red;
  }
</style>
