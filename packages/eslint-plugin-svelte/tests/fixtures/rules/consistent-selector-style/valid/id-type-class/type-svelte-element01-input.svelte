<script>
  export let tag = "p";
</script>

<!-- It can also be a `p` -->
<svelte:element this={tag}>Heading</svelte:element>

<p>Text</p>

<style>
  p {
    color: red;
  }
</style>
