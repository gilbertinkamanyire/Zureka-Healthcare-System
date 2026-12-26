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

	function ensureFloatingAskAI() {
		if (!frappe.session || frappe.session.user === "Guest") return;

		const roles = frappe.user_roles || [];
		const isAdmin = frappe.session.user === "Administrator" || roles.includes("System Manager");
		const isClinician = roles.some((r) =>
			["Physician", "Healthcare Administrator", "Nursing User"].includes(r)
		);

		if (!isAdmin && !isClinician) return;

		const route = frappe.get_route ? frappe.get_route() : [];
		const onAnalystPage = route[0] === "zureka-ai-analyst";
		const onEncounterForm = route[0] === "Form" && route[1] === "Patient Encounter";

		let $btn = $("#zureka-floating-ask-ai");
		if (onAnalystPage) {
			$btn.hide();
			return;
		}
		if (!isAdmin && !onEncounterForm) {
			$btn.hide();
			return;
		}

		if (!$btn.length) {
			if (!document.getElementById("zureka-floating-ai-style")) {
				$("head").append(`
					<style id="zureka-floating-ai-style">
						#zureka-floating-ask-ai {
							position: fixed;
							right: 22px;
							bottom: 22px;
							z-index: 1040;
							display: inline-flex;
							align-items: center;
							gap: 8px;
							padding: 10px 16px;
							border-radius: 999px;
							background: #111c30;
							color: #ffffff !important;
							border: 1.5px solid #c9a23f;
							box-shadow: 0 8px 22px rgba(11, 19, 34, 0.28);
							font-size: 13px;
							font-weight: 600;
							cursor: pointer;
							transition: transform 0.15s ease, box-shadow 0.15s ease;
						}
						#zureka-floating-ask-ai:hover {
							transform: translateY(-2px);
							box-shadow: 0 10px 26px rgba(11, 19, 34, 0.36);
							background: #1e2f4f;
						}
					</style>
				`);
			}
			$btn = $(`
				<button type="button" id="zureka-floating-ask-ai" title="Open Zureka AI">
					<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
						<path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="#c9a23f"/>
					</svg>
					<span id="zureka-floating-ask-ai-label">Ask AI</span>
				</button>
			`).appendTo("body");

			$btn.on("click", function () {
				const r = frappe.get_route ? frappe.get_route() : [];
				if (r[0] === "Form" && r[1] === "Patient Encounter" && typeof open_cds_scribe_dialog === "function" && window.cur_frm?.doc?.patient) {
					open_cds_scribe_dialog(window.cur_frm);
				} else if (frappe.session.user === "Administrator" || (frappe.user_roles || []).includes("System Manager")) {
					frappe.set_route("zureka-ai-analyst");
				}
			});
		}

		$btn.find("#zureka-floating-ask-ai-label").text(onEncounterForm ? __("Ask AI Scribe") : __("Ask AI"));
		$btn.show();
	}

	$(document).on("desktop_screen", customizeDesktop);
	$(document).on("app_ready", () => {
		setTimeout(customizeDesktop, 200);
		setTimeout(ensureFloatingAskAI, 300);
	});
	$(document).on("page-change", () => {
		setTimeout(customizeDesktop, 150);
		setTimeout(ensureFloatingAskAI, 150);
	});
})();
