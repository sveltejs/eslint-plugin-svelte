<script>
  export let status = "loading";
</script>

<p class={"state-" + status}>{status}</p>

<style>
  .state-loading {
    color: gray;
  }

  .state-error {
    color: red;
  }
</style>
