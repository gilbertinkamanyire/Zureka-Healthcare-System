frappe.pages["zureka-ai-analyst"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Zureka AI Analyst"),
		single_column: true,
	});

	if (
		frappe.session.user !== "Administrator" &&
		!frappe.user_roles.includes("System Manager")
	) {
		$(page.body).html(
			`<div class="alert alert-danger m-4">${__(
				"Access Denied: Only Administrators can access Zureka AI Analyst."
			)}</div>`
		);
		return;
	}

	if (!document.getElementById("zureka-ai-styles")) {
		$("head").append(`
			<style id="zureka-ai-styles">
				.zureka-ai-shell {
					display: flex;
					flex-direction: column;
					gap: 10px;
					max-width: 1180px;
					margin: 0 auto;
					padding: 8px 12px 12px;
					height: calc(100vh - 118px);
					height: calc(100dvh - 118px);
					min-height: 460px;
					box-sizing: border-box;
				}
				.zureka-ai-header {
					flex: 0 0 auto;
					background: #fff;
					border: 1px solid var(--border-color, #e2e8f0);
					border-left: 4px solid var(--zureka-gold, #c9a23f);
					border-radius: 10px;
					padding: 12px 16px;
					box-shadow: 0 1px 3px rgba(17, 28, 48, 0.05);
				}
				.zureka-ai-quick {
					display: flex;
					flex-wrap: nowrap;
					overflow-x: auto;
					gap: 6px;
					margin-top: 10px;
					padding-bottom: 2px;
					scrollbar-width: thin;
				}
				.zureka-ai-quick .btn {
					white-space: nowrap;
					border-radius: 999px;
					padding: 4px 11px;
					font-size: 12px;
					background: #f8f9fb;
					border: 1px solid #e2e8f0;
				}
				.zureka-ai-quick .btn:hover {
					background: #faf6ea;
					border-color: var(--zureka-gold, #c9a23f);
				}
				.zureka-ai-chat {
					flex: 1 1 auto;
					min-height: 0;
					overflow-y: auto;
					scroll-behavior: smooth;
					background: #ffffff;
					border: 1px solid var(--border-color, #e2e8f0);
					border-radius: 10px;
					padding: 16px;
					box-shadow: 0 1px 3px rgba(17, 28, 48, 0.04);
				}
				.zureka-ai-msg {
					border-radius: 10px;
					padding: 14px 16px;
					margin-bottom: 14px;
					border: 1px solid #e2e8f0;
					max-width: 100%;
				}
				.zureka-ai-msg.is-user {
					background: #f8f9fb;
					border-color: #dbe3ee;
					margin-left: auto;
					max-width: 86%;
				}
				.zureka-ai-msg.is-assistant {
					background: #fffdf7;
					border-color: rgba(201, 162, 63, 0.45);
				}
				.zureka-ai-msg-head {
					display: flex;
					align-items: center;
					justify-content: space-between;
					gap: 8px;
					margin-bottom: 8px;
					font-size: 12px;
				}
				.zureka-ai-badge {
					display: inline-flex;
					align-items: center;
					gap: 6px;
					font-weight: 600;
					color: #111c30;
				}
				.zureka-ai-dot {
					width: 8px;
					height: 8px;
					border-radius: 50%;
					background: #c9a23f;
					display: inline-block;
				}
				.zureka-ai-msg.is-user .zureka-ai-dot {
					background: #1e2f4f;
				}
				.zureka-ai-body {
					font-size: 14px;
					line-height: 1.65;
					color: #111c30;
					word-break: break-word;
				}
				.zureka-ai-body h1,
				.zureka-ai-body h2,
				.zureka-ai-body h3,
				.zureka-ai-body h4 {
					margin-top: 14px;
					margin-bottom: 8px;
					font-weight: 600;
					color: #111c30;
				}
				.zureka-ai-body h1 { font-size: 18px; }
				.zureka-ai-body h2 { font-size: 16px; border-bottom: 1px solid #eceff4; padding-bottom: 4px; }
				.zureka-ai-body h3 { font-size: 15px; }
				.zureka-ai-body p:last-child,
				.zureka-ai-body ul:last-child,
				.zureka-ai-body ol:last-child {
					margin-bottom: 0;
				}
				.zureka-ai-body ul,
				.zureka-ai-body ol {
					padding-left: 20px;
					margin-bottom: 10px;
				}
				.zureka-ai-body li {
					margin-bottom: 4px;
				}
				.zureka-ai-table-wrap {
					width: 100%;
					overflow-x: auto;
					margin: 10px 0;
					border: 1px solid #e2e8f0;
					border-radius: 8px;
				}
				.zureka-ai-body table {
					width: 100%;
					border-collapse: collapse;
					font-size: 13px;
					background: #fff;
				}
				.zureka-ai-body th,
				.zureka-ai-body td {
					padding: 8px 10px;
					border-bottom: 1px solid #edf2f7;
					text-align: left;
					vertical-align: top;
				}
				.zureka-ai-body th {
					background: #f8f9fb;
					font-weight: 600;
					color: #111c30;
				}
				.zureka-ai-body tr:nth-child(even) td {
					background: #fcfcfd;
				}
				.zureka-ai-body pre {
					background: #111c30;
					color: #f8fafc;
					padding: 10px 12px;
					border-radius: 8px;
					overflow-x: auto;
					font-size: 12.5px;
				}
				.zureka-ai-body blockquote {
					border-left: 3px solid #c9a23f;
					padding: 4px 12px;
					margin: 8px 0;
					color: #4a5a75;
					background: #faf6ea;
					border-radius: 0 6px 6px 0;
				}
				.zureka-ai-tools {
					margin-top: 10px;
					padding-top: 8px;
					border-top: 1px dashed #e2e8f0;
					font-size: 11.5px;
					color: #64748b;
				}
				.zureka-ai-composer {
					flex: 0 0 auto;
					background: #fff;
					border: 1px solid var(--border-color, #e2e8f0);
					border-radius: 10px;
					padding: 10px 12px;
					box-shadow: 0 1px 3px rgba(17, 28, 48, 0.05);
				}
				.zureka-ai-composer-row {
					display: flex;
					align-items: flex-end;
					gap: 10px;
				}
				#zureka-ai-input {
					resize: none;
					min-height: 44px;
					max-height: 120px;
					overflow-y: auto;
					line-height: 1.45;
				}
				.zureka-ai-empty {
					display: grid;
					grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
					gap: 10px;
					padding: 12px 0;
				}
				.zureka-ai-starter {
					text-align: left;
					padding: 12px 14px;
					border: 1px solid #e2e8f0;
					border-radius: 8px;
					background: #f8f9fb;
					cursor: pointer;
					transition: border-color 0.15s, background 0.15s;
				}
				.zureka-ai-starter:hover {
					border-color: #c9a23f;
					background: #faf6ea;
				}
				@media (max-width: 768px) {
					.zureka-ai-shell {
						height: calc(100dvh - 102px);
						padding: 6px 8px 10px;
					}
					.zureka-ai-msg.is-user {
						max-width: 96%;
					}
					.zureka-ai-composer-row {
						flex-direction: column;
						align-items: stretch;
					}
					#zureka-ai-send {
						width: 100%;
					}
				}
			</style>
		`);
	}

	const state = {
		history: [],
		departments: [],
		configured: false,
		maskedKey: "",
		loading: false,
	};

	const quickPrompts = [
		{
			label: __("Full Departmental Briefing"),
			desc: __("Executive summary across Clinical, Billing, Pharmacy & HR"),
			prompt:
				"Give me an executive analysis across all departments (Clinical, Appointments, Encounters, Pharmacy/Stock, Finance, and HR) with key metrics, bottlenecks, and recommendations.",
		},
		{
			label: __("Department Workload"),
			desc: __("Busiest & under-utilized Medical Departments"),
			prompt:
				"Analyze patient appointments, practitioners, and encounters by Medical Department. Which departments are busiest or under-utilized?",
		},
		{
			label: __("Finance & Billing"),
			desc: __("Invoices, payments, and outstanding receivables"),
			prompt:
				"Analyze Sales Invoices, Purchase Invoices, Payment Entries, and outstanding receivables across the system.",
		},
		{
			label: __("Pharmacy & Inventory"),
			desc: __("Items, medications, and stock levels"),
			prompt:
				"Inspect Items, Medications, and Stock levels/entries. Highlight any low-stock or missing inventory setup.",
		},
		{
			label: __("Staff & HR Overview"),
			desc: __("Employees, practitioners, and staffing balance"),
			prompt:
				"Analyze Employees, Healthcare Practitioners, Attendance, and Leave Applications across departments.",
		},
	];

	$(page.body).html(`
		<div class="zureka-ai-shell">
			<div class="zureka-ai-header">
				<div class="d-flex flex-wrap justify-content-between align-items-center" style="gap: 10px;">
					<div>
						<h4 style="margin:0; font-size: 16px; font-weight: 600;">${__("Zureka Gemma AI — Departmental & System Analyst")}</h4>
						<div class="text-muted small" id="zureka-ai-status">${__("Loading status...")}</div>
					</div>
					<div class="d-flex flex-wrap align-items-center" style="gap: 6px;">
						<select id="zureka-ai-dept" class="form-control form-control-sm" style="width: 190px;">
							<option value="">${__("All Departments")}</option>
						</select>
						<button class="btn btn-default btn-sm" id="zureka-ai-seed">${__("Seed Demo Data")}</button>
						<button class="btn btn-default btn-sm" id="zureka-ai-key">${__("API Key")}</button>
						<button class="btn btn-default btn-sm" id="zureka-ai-clear">${__("Clear")}</button>
					</div>
				</div>
				<div id="zureka-ai-quick" class="zureka-ai-quick"></div>
			</div>

			<div id="zureka-ai-chat" class="zureka-ai-chat"></div>

			<div class="zureka-ai-composer">
				<div class="zureka-ai-composer-row">
					<textarea id="zureka-ai-input" class="form-control" rows="1" placeholder="${__(
						"Ask Gemma AI about any department, patient, revenue, stock, employee, or DocType... (Enter to send, Shift+Enter for new line)"
					)}"></textarea>
					<button class="btn btn-primary" id="zureka-ai-send" style="min-width: 110px; height: 44px;">${__("Analyze")}</button>
				</div>
			</div>
		</div>
	`);

	const $status = $(page.body).find("#zureka-ai-status");
	const $dept = $(page.body).find("#zureka-ai-dept");
	const $quick = $(page.body).find("#zureka-ai-quick");
	const $chat = $(page.body).find("#zureka-ai-chat");
	const $input = $(page.body).find("#zureka-ai-input");
	const $send = $(page.body).find("#zureka-ai-send");

	quickPrompts.forEach((qp) => {
		const $btn = $(`<button class="btn btn-xs btn-default">${frappe.utils.escape_html(qp.label)}</button>`);
		$btn.on("click", () => runPrompt(qp.prompt));
		$quick.append($btn);
	});

	function formatTime(ts) {
		try {
			return frappe.datetime.str_to_user(ts) || ts;
		} catch (e) {
			return ts || "";
		}
	}

	function renderChat(scrollToLatest) {
		if (!state.history.length && !state.loading) {
			const cards = quickPrompts
				.map(
					(qp, idx) => `
					<button type="button" class="zureka-ai-starter" data-starter-idx="${idx}">
						<div style="font-weight: 600; font-size: 13.5px; color: #111c30; margin-bottom: 4px;">${frappe.utils.escape_html(
							qp.label
						)}</div>
						<div class="text-muted small">${frappe.utils.escape_html(qp.desc)}</div>
					</button>`
				)
				.join("");
			$chat.html(`
				<div class="text-center mb-3 mt-2">
					<h5 style="margin-bottom: 4px; font-weight: 600;">${__("Ready to analyze ZurekaCare")}</h5>
					<div class="text-muted small">${__(
						"Select a department above or ask any question across Clinical, Pharmacy, Finance, and HR."
					)}</div>
				</div>
				<div class="zureka-ai-empty">${cards}</div>
			`);
			$chat.find("[data-starter-idx]").on("click", function () {
				const idx = Number($(this).attr("data-starter-idx"));
				if (quickPrompts[idx]) runPrompt(quickPrompts[idx].prompt);
			});
			return;
		}

		$chat.empty();
		state.history.forEach((msg, idx) => {
			const isUser = msg.role === "user";
			const label = isUser ? __("Admin") : __("Gemma AI");
			const bodyHtml = isUser
				? `<div style="white-space: pre-wrap;">${frappe.utils.escape_html(msg.text)}</div>`
				: frappe.markdown(msg.text || "");
			const toolsHtml =
				!isUser && msg.tools && msg.tools.length
					? `<div class="zureka-ai-tools">${__("System tools queried")}: ${msg.tools
							.map((t) => `<code>${frappe.utils.escape_html(t.tool)}</code>`)
							.join(", ")}</div>`
					: "";
			const copyBtn = !isUser
				? `<button type="button" class="btn btn-xs btn-default zureka-ai-copy" data-msg-idx="${idx}">${__(
						"Copy"
				  )}</button>`
				: "";

			const $msg = $(`
				<div class="zureka-ai-msg ${isUser ? "is-user" : "is-assistant"}">
					<div class="zureka-ai-msg-head">
						<span class="zureka-ai-badge"><span class="zureka-ai-dot"></span>${label}</span>
						<span class="d-flex align-items-center" style="gap: 8px;">
							<span class="text-muted">${frappe.utils.escape_html(msg.time || "")}</span>
							${copyBtn}
						</span>
					</div>
					<div class="zureka-ai-body">${bodyHtml}</div>
					${toolsHtml}
				</div>
			`);
			$msg.find("table").wrap('<div class="zureka-ai-table-wrap"></div>');
			$chat.append($msg);
		});

		if (state.loading) {
			$chat.append(`
				<div class="zureka-ai-msg is-assistant" id="zureka-ai-thinking">
					<div class="zureka-ai-msg-head">
						<span class="zureka-ai-badge"><span class="zureka-ai-dot"></span>${__("Gemma AI")}</span>
					</div>
					<div class="zureka-ai-body text-muted">${__("Analyzing system records and departmental data...")}</div>
				</div>
			`);
		}

		$chat.find(".zureka-ai-copy").on("click", function () {
			const idx = Number($(this).attr("data-msg-idx"));
			const text = state.history[idx]?.text || "";
			if (!text) return;
			frappe.utils.copy_to_clipboard(text);
			frappe.show_alert({ message: __("Answer copied to clipboard."), indicator: "green" });
		});

		if (scrollToLatest !== false) {
			const chatEl = $chat[0];
			if (chatEl) {
				chatEl.scrollTop = chatEl.scrollHeight;
			}
		}
	}

	function loadStatus() {
		frappe.call({
			method: "healthcare.api.ai_analyst.get_status",
			callback(r) {
				if (!r.message) return;
				const m = r.message;
				state.configured = m.configured;
				state.maskedKey = m.masked_key || "";
				state.departments = m.departments || [];
				const snap = m.snapshot || {};
				const clin = snap.clinical || {};
				$status.html(
					`${
						m.configured
							? `<span class="text-success">${__("Gemma Connected")} (${frappe.utils.escape_html(m.masked_key)})</span>`
							: `<span class="text-danger">${__("API Key Not Set")}</span>`
					} &middot; ${__("Patients")}: <b>${clin.patients_total ?? 0}</b> &middot; ${__("Appointments")}: <b>${
						clin.appointments_total ?? 0
					}</b> &middot; ${__("Departments")}: <b>${state.departments.length}</b>`
				);
				const currentVal = $dept.val();
				$dept.html(`<option value="">${__("All Departments")}</option>`);
				state.departments.forEach((d) => {
					$dept.append(`<option value="${frappe.utils.escape_html(d)}">${frappe.utils.escape_html(d)}</option>`);
				});
				if (currentVal) $dept.val(currentVal);
			},
		});
	}

	function autoResizeInput() {
		const el = $input[0];
		if (!el) return;
		el.style.height = "auto";
		el.style.height = Math.min(el.scrollHeight, 120) + "px";
	}

	function runPrompt(promptText) {
		if (state.loading) return;
		const text = (promptText !== undefined ? promptText : $input.val()).trim();
		if (!text) return;
		if (promptText === undefined) {
			$input.val("");
			autoResizeInput();
		}

		const nowLabel = formatTime(frappe.datetime.now_time().slice(0, 5));
		state.history.push({ role: "user", text, time: nowLabel });
		state.loading = true;
		renderChat(true);
		$send.prop("disabled", true).text(__("Analyzing..."));

		frappe.call({
			method: "healthcare.api.ai_analyst.analyze",
			args: {
				prompt: text,
				department: $dept.val() || "",
				history: JSON.stringify(state.history.slice(0, -1)),
			},
			callback(r) {
				state.loading = false;
				if (r.message) {
					state.history.push({
						role: "assistant",
						text: r.message.reply,
						tools: r.message.tools_used || [],
						time: formatTime(frappe.datetime.now_time().slice(0, 5)),
					});
				}
				renderChat(true);
			},
			error() {
				state.loading = false;
				renderChat(true);
			},
			always() {
				$send.prop("disabled", false).text(__("Analyze"));
			},
		});
	}

	$input.on("input", autoResizeInput);
	$send.on("click", () => runPrompt());
	$input.on("keydown", (e) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			runPrompt();
		}
	});

	$(page.body).find("#zureka-ai-clear").on("click", () => {
		state.history = [];
		state.loading = false;
		renderChat();
	});

	$(page.body).find("#zureka-ai-key").on("click", () => {
		const d = new frappe.ui.Dialog({
			title: __("Gemma / Gemini API Key Settings (Admin Only)"),
			fields: [
				{
					label: __("API Key"),
					fieldname: "api_key",
					fieldtype: "Password",
					reqd: 1,
					description: __("Supports Google AI Studio (AIza...) and Google Cloud/Gemma (AQ....) keys."),
				},
			],
			primary_action_label: __("Save Key"),
			primary_action(values) {
				frappe.call({
					method: "healthcare.api.ai_analyst.save_api_key",
					args: { api_key: values.api_key },
					callback() {
						d.hide();
						frappe.show_alert({ message: __("API key saved."), indicator: "green" });
						loadStatus();
					},
				});
			},
		});
		d.show();
	});

	$(page.body).find("#zureka-ai-seed").on("click", () => {
		frappe.call({
			method: "healthcare.api.demo_data.seed_demo_data",
			freeze: true,
			freeze_message: __("Seeding ZurekaCare demo data..."),
			callback(r) {
				if (r.message && r.message.created) {
					const c = r.message.created;
					frappe.msgprint(
						__("Demo data ready: {0} departments, {1} practitioners, {2} patients, {3} appointments, {4} vitals, {5} encounters, {6} items.", [
							c.departments,
							c.practitioners,
							c.patients,
							c.appointments,
							c.vitals,
							c.encounters,
							c.items,
						])
					);
					loadStatus();
				}
			},
		});
	});

	renderChat();
	loadStatus();
};
