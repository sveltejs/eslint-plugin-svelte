<script>
  export let items = [];
</script>

<!-- The class and the ID after the spread always win -->
{#each items as item}
  <p {...item} class="item" id="unused">Item</p>
{/each}
<b {...$$restProps} id="message" class="unused">Message</b>

<style>
  .item {
    color: red;
  }

  #message {
    color: red;
  }
</style>
