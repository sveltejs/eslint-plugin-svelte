<script>
  export let items = [];
</script>

<!-- The spread can replace the class and the ID -->
<p id="message" {...$$restProps}>Message</p>
{#each items as item}
  <b class="item" {...item}>Item</b>
{/each}

<style>
  #message {
    color: red;
  }

  .item {
    color: red;
  }
</style>
