<dialog>
	<form method="dialog" action="/save">
		<button>Cancel</button>
		<button formmethod="post">Save</button>
		<button formmethod="get">Search</button>
	</form>
	<form method="dialog" action="/other" id="other"></form>
	<input type="submit" form="other" formmethod="POST" />
</dialog>
