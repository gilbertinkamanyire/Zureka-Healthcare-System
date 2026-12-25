(function () {
	function customizeDesktop() {
		const $icons = $(".desktop-container .icons");
		if (!$icons.length) return;

		// Remove the built-in Frappe Framework (Studio · Flow) tile
		$icons.children().each(function () {
			const title = $(this).find(".icon-title").text().trim();
			if (title === "Framework") {
				$(this).remove();
			}
		});

		// Ensure Admin / System Manager has a direct Gemma AI tile on /desk
		const isAdmin =
			frappe.session?.user === "Administrator" ||
			(frappe.user_roles || []).includes("System Manager");
		if (isAdmin && !$icons.find("[data-zureka-ai-tile]").length) {
			const $tile = $(`
				<div class="desktop-icon" data-zureka-ai-tile="1">
					<a class="icon-link" href="/app/zureka-ai-analyst" title="Gemma AI Analyst" style="display:flex;align-items:center;justify-content:center;background:#111c30;border-radius:22%;border:1px solid rgba(201,162,63,0.55);">
						<svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
							<path d="M32 8l5.5 18.5L56 32l-18.5 5.5L32 56l-5.5-18.5L8 32l18.5-5.5z" fill="#c9a23f"/>
						</svg>
					</a>
					<a class="icon-title" href="/app/zureka-ai-analyst">Gemma AI</a>
				</div>
			`);
			$icons.append($tile);
		}
	}

	$(document).on("desktop_screen", customizeDesktop);
	$(document).on("app_ready", () => {
		setTimeout(customizeDesktop, 200);
	});
})();
