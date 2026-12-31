<script>
  export let items = [];
  const attrs = { class: "empty", id: "message" };
</script>

<!-- The spread can set the class and the ID -->
<p {...attrs}>Heading</p>
{#each items as item}
  <div>{item}</div>
{:else}
  <p class="empty">No results</p>
{/each}
<i id="message">Message</i>

<style>
  .empty {
    color: red;
  }

  #message {
    color: red;
  }
</style>
