<script>
  export let items = [];
  const attrs = { class: "empty" };
</script>

<p {...attrs}>Summary</p>

{#each items as item}
  <div>{item}</div>
{:else}
  <p class="empty">Nothing</p>
{/each}

<style>
  .empty {
    color: gray;
  }
</style>
