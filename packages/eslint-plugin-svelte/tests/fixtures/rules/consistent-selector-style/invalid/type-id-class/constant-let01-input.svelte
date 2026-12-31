<script>
  let plain = "plain";
</script>

<!-- The variable never changes -->
{#each [1, 2] as item}
  <b class="{plain} {plain}--{plain}">{item}</b>
{/each}

<style>
  .plain {
    color: red;
  }

  .plain--plain {
    color: red;
  }
</style>
