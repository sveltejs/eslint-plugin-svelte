<script>
  export let status;
  let last = "a";
  last = status;
</script>

<p class={"state-" + status}>{status}</p>

<b id={last}>{status}</b>

<style>
  .state-loading {
    color: gray;
  }

  .state-error {
    color: red;
  }

  #a {
    color: red;
  }
</style>
