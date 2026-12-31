<script>
  export let name;
</script>

<!-- An ID does not have several names, so the unknown part can't add one -->
<i id={`summary-${name}`}>Results</i>
<p id="empty">No results</p>

<style>
  #empty {
    color: red;
  }
</style>
