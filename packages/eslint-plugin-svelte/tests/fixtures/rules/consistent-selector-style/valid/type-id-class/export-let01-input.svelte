<script>
  export let status = "loading";
</script>

<p class={"state-" + status}>{status}</p>

<style>
  .state-loading {
    color: red;
  }

  .state-error {
    color: red;
  }
</style>
