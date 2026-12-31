<script>
  export let empty = true;
</script>

<!-- The unknown part can add the class -->
<p class={`summary${empty ? " empty" : ""}`}>Results</p>

<b class="empty">No results</b>

<style>
  .empty {
    color: red;
  }
</style>
