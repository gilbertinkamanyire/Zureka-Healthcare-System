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

	const state = {
		history: [],
		departments: [],
		configured: false,
		maskedKey: "",
	};

	const quickPrompts = [
		{
			label: __("Full Departmental Briefing"),
			prompt:
				"Give me an executive analysis across all departments (Clinical, Appointments, Encounters, Pharmacy/Stock, Finance, and HR) with key metrics, bottlenecks, and recommendations.",
		},
		{
			label: __("Department Workload"),
			prompt:
				"Analyze patient appointments, practitioners, and encounters by Medical Department. Which departments are busiest or under-utilized?",
		},
		{
			label: __("Finance & Billing"),
			prompt:
				"Analyze Sales Invoices, Purchase Invoices, Payment Entries, and outstanding receivables across the system.",
		},
		{
			label: __("Pharmacy & Inventory"),
			prompt:
				"Inspect Items, Medications, and Stock levels/entries. Highlight any low-stock or missing inventory setup.",
		},
		{
			label: __("Staff & HR Overview"),
			prompt:
				"Analyze Employees, Healthcare Practitioners, Attendance, and Leave Applications across departments.",
		},
	];

	$(page.body).html(`
		<div class="zureka-ai-wrap" style="max-width: 1100px; margin: 16px auto; padding: 0 12px;">
			<div class="frappe-card p-4 mb-3" style="border-left: 4px solid var(--zureka-gold, #c9a23f);">
				<div class="d-flex flex-wrap justify-content-between align-items-center" style="gap: 12px;">
					<div>
						<h4 class="mb-1" style="margin:0;">${__("Zureka Gemini AI — Departmental & System Analyst")}</h4>
						<div class="text-muted small" id="zureka-ai-status">${__("Loading status...")}</div>
					</div>
					<div class="d-flex flex-wrap align-items-center" style="gap: 8px;">
						<select id="zureka-ai-dept" class="form-control form-control-sm" style="width: 210px;">
							<option value="">${__("All Departments")}</option>
						</select>
						<button class="btn btn-default btn-sm" id="zureka-ai-seed">${__("Seed Demo Data")}</button>
						<button class="btn btn-default btn-sm" id="zureka-ai-key">${__("API Key Settings")}</button>
						<button class="btn btn-default btn-sm" id="zureka-ai-clear">${__("Clear Chat")}</button>
					</div>
				</div>
				<div id="zureka-ai-quick" class="d-flex flex-wrap mt-3" style="gap: 8px;"></div>
			</div>

			<div id="zureka-ai-chat" class="frappe-card p-4 mb-3" style="min-height: 360px; max-height: 560px; overflow-y: auto; background: #fff;">
				<div class="text-muted text-center py-5">
					${__("Ask any question or click a quick analysis button above to analyze all departments and system data.")}
				</div>
			</div>

			<div class="frappe-card p-3">
				<div class="d-flex" style="gap: 10px;">
					<textarea id="zureka-ai-input" class="form-control" rows="2" placeholder="${__(
						"Ask Gemini AI about any department, patient, revenue, stock, employee, or DocType..."
					)}"></textarea>
					<button class="btn btn-primary" id="zureka-ai-send" style="min-width: 110px;">${__("Analyze")}</button>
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

	function renderChat() {
		if (!state.history.length) {
			$chat.html(
				`<div class="text-muted text-center py-5">${__(
					"Ask any question or click a quick analysis button above to analyze all departments and system data."
				)}</div>`
			);
			return;
		}
		$chat.empty();
		state.history.forEach((msg) => {
			const isUser = msg.role === "user";
			const bg = isUser ? "#f8f9fb" : "#faf6ea";
			const border = isUser ? "#e2e8f0" : "rgba(201, 162, 63, 0.45)";
			const label = isUser ? __("Admin") : __("Gemini AI");
			const bodyHtml = isUser
				? `<div style="white-space: pre-wrap;">${frappe.utils.escape_html(msg.text)}</div>`
				: frappe.markdown(msg.text || "");
			const toolsHtml =
				!isUser && msg.tools && msg.tools.length
					? `<div class="text-muted small mt-2">${__("System tools queried")}: ${msg.tools
							.map((t) => `<code>${frappe.utils.escape_html(t.tool)}</code>`)
							.join(", ")}</div>`
					: "";
			$chat.append(`
				<div class="p-3 mb-3 rounded" style="background: ${bg}; border: 1px solid ${border};">
					<div class="small font-weight-bold mb-1">${label}</div>
					<div>${bodyHtml}</div>
					${toolsHtml}
				</div>
			`);
		});
		$chat.scrollTop($chat[0].scrollHeight);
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
							? `<span class="text-success">${__("Gemini Connected")} (${frappe.utils.escape_html(m.masked_key)})</span>`
							: `<span class="text-danger">${__("Gemini API Key Not Set")}</span>`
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

	function runPrompt(promptText) {
		const text = (promptText !== undefined ? promptText : $input.val()).trim();
		if (!text) return;
		if (promptText === undefined) $input.val("");

		state.history.push({ role: "user", text });
		renderChat();
		$send.prop("disabled", true).text(__("Analyzing..."));

		frappe.call({
			method: "healthcare.api.ai_analyst.analyze",
			args: {
				prompt: text,
				department: $dept.val() || "",
				history: JSON.stringify(state.history.slice(0, -1)),
			},
			callback(r) {
				if (r.message) {
					state.history.push({
						role: "assistant",
						text: r.message.reply,
						tools: r.message.tools_used || [],
					});
					renderChat();
				}
			},
			always() {
				$send.prop("disabled", false).text(__("Analyze"));
			},
		});
	}

	$send.on("click", () => runPrompt());
	$input.on("keydown", (e) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			runPrompt();
		}
	});

	$(page.body).find("#zureka-ai-clear").on("click", () => {
		state.history = [];
		renderChat();
	});

	$(page.body).find("#zureka-ai-key").on("click", () => {
		const d = new frappe.ui.Dialog({
			title: __("Gemini API Key Settings (Admin Only)"),
			fields: [
				{
					label: __("Gemini API Key"),
					fieldname: "api_key",
					fieldtype: "Password",
					reqd: 1,
					description: __("Supports Google AI Studio (AIza...) and Vertex AI Express (AQ....) keys."),
				},
			],
			primary_action_label: __("Save Key"),
			primary_action(values) {
				frappe.call({
					method: "healthcare.api.ai_analyst.save_api_key",
					args: { api_key: values.api_key },
					callback() {
						d.hide();
						frappe.show_alert({ message: __("Gemini API key saved."), indicator: "green" });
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

	loadStatus();
};
