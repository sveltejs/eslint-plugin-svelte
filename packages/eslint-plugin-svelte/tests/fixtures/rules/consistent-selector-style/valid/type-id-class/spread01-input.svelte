<script>
  const attrs = { class: "empty", id: "message" };
</script>

<!-- The spread can set the class and the ID -->
<p {...attrs}>Heading</p>

<b class="empty">No results</b>

<i id="message">Message</i>

<style>
  .empty {
    color: red;
  }

  #message {
    color: red;
  }
</style>
