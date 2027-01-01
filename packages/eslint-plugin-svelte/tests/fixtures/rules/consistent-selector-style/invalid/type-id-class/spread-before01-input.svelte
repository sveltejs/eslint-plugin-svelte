<script>
  export let props;
</script>

<!-- The attributes replace the values of the spread -->
<p {...props} class="text" id="message">Text</p>

<style>
  .text {
    color: red;
  }

  #message {
    color: red;
  }
</style>
