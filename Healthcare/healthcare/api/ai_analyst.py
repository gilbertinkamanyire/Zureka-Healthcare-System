import json
import os

import frappe
import requests
from frappe import _


DEFAULT_MODEL = "gemma-4-26b-a4b-it"
FALLBACK_MODELS = ["gemma-4-26b-a4b-it", "gemma-4-31b-it", "gemini-3.5-flash-lite", "gemini-flash-latest"]


def _require_admin():
	"""Restrict all AI endpoints strictly to Administrator / System Manager."""
	user = frappe.session.user
	if user == "Guest" or (user != "Administrator" and "System Manager" not in frappe.get_roles(user)):
		frappe.throw(_("Only Administrators can access Zureka AI Analyst."), frappe.PermissionError)


def _get_api_key():
	return (
		frappe.conf.get("gemini_api_key")
		or os.environ.get("GEMINI_API_KEY")
		or ""
	).strip()


def _safe_count(doctype, filters=None):
	if not frappe.db.exists("DocType", doctype):
		return None
	try:
		return frappe.db.count(doctype, filters=filters or {})
	except Exception:
		return None


def _safe_group_count(doctype, group_field, filters=None, limit=25):
	if not frappe.db.exists("DocType", doctype):
		return []
	try:
		meta = frappe.get_meta(doctype)
		if group_field not in ("status", "docstatus") and not meta.has_field(group_field):
			return []
		return frappe.get_all(
			doctype,
			filters=filters or {},
			fields=[group_field, {"COUNT": "*", "as": "total"}],
			group_by=group_field,
			order_by="total desc",
			limit_page_length=limit,
			ignore_permissions=True,
		)
	except Exception:
		return []


def _collect_system_snapshot(department=None):
	"""Gather a live cross-departmental summary across Healthcare, Finance, Stock, and HR."""
	dept_filter = {"department": department} if department else {}
	med_dept_filter = {"medical_department": department} if department else {}

	snapshot = {
		"selected_department": department or "All Departments",
		"medical_departments": frappe.get_all(
			"Medical Department",
			fields=["name", "department"],
			order_by="name asc",
			limit_page_length=50,
			ignore_permissions=True,
		)
		if frappe.db.exists("DocType", "Medical Department")
		else [],
		"clinical": {
			"patients_total": _safe_count("Patient"),
			"practitioners_total": _safe_count("Healthcare Practitioner", dept_filter if department else None),
			"practitioners_by_department": _safe_group_count("Healthcare Practitioner", "department"),
			"appointments_total": _safe_count("Patient Appointment", dept_filter if department else None),
			"appointments_by_status": _safe_group_count(
				"Patient Appointment", "status", dept_filter if department else None
			),
			"appointments_by_department": _safe_group_count("Patient Appointment", "department"),
			"encounters_total": _safe_count("Patient Encounter", med_dept_filter if department else None),
			"encounters_by_department": _safe_group_count("Patient Encounter", "medical_department"),
			"vital_signs_total": _safe_count("Vital Signs"),
			"inpatient_records_by_status": _safe_group_count("Inpatient Record", "status"),
			"lab_tests_by_status": _safe_group_count("Lab Test", "status"),
			"clinical_procedures_total": _safe_count("Clinical Procedure"),
		},
		"finance_and_billing": {
			"sales_invoices_by_status": _safe_group_count("Sales Invoice", "status"),
			"purchase_invoices_by_status": _safe_group_count("Purchase Invoice", "status"),
			"payment_entries_total": _safe_count("Payment Entry", {"docstatus": 1}),
		},
		"pharmacy_and_stock": {
			"items_total": _safe_count("Item", {"disabled": 0}),
			"medications_total": _safe_count("Medication"),
			"stock_entries_total": _safe_count("Stock Entry", {"docstatus": 1}),
		},
		"hr_and_staff": {
			"employees_total": _safe_count("Employee", {"status": "Active"}),
			"employees_by_department": _safe_group_count("Employee", "department", {"status": "Active"}),
		},
	}

	if frappe.db.exists("DocType", "Sales Invoice"):
		try:
			totals = frappe.db.sql(
				"""
				SELECT
					COUNT(name) AS count,
					COALESCE(SUM(grand_total), 0) AS total_billed,
					COALESCE(SUM(outstanding_amount), 0) AS total_outstanding
				FROM `tabSales Invoice`
				WHERE docstatus = 1
				""",
				as_dict=True,
			)
			if totals:
				snapshot["finance_and_billing"]["sales_summary"] = totals[0]
		except Exception:
			pass

	return snapshot


def _tool_declarations():
	return [
		{
			"functionDeclarations": [
				{
					"name": "list_doctypes",
					"description": "Search available DocTypes in the ERPNext and Healthcare system by module or keyword.",
					"parameters": {
						"type": "OBJECT",
						"properties": {
							"keyword": {"type": "STRING", "description": "Optional search keyword for DocType name or module."}
						},
					},
				},
				{
					"name": "get_doctype_schema",
					"description": "Get the field names, types, and labels of a specific DocType.",
					"parameters": {
						"type": "OBJECT",
						"properties": {
							"doctype": {"type": "STRING", "description": "Exact DocType name, e.g. Patient, Sales Invoice, Employee."}
						},
						"required": ["doctype"],
					},
				},
				{
					"name": "query_records",
					"description": "Fetch read-only records from any DocType in the system.",
					"parameters": {
						"type": "OBJECT",
						"properties": {
							"doctype": {"type": "STRING", "description": "Exact DocType name."},
							"filters": {"type": "STRING", "description": "Optional JSON object of Frappe filters, e.g. '{\"status\":\"Open\"}'."},
							"fields": {"type": "STRING", "description": "Optional JSON array of field names."},
							"order_by": {"type": "STRING", "description": "Optional SQL order_by, e.g. 'modified desc'."},
							"limit": {"type": "INTEGER", "description": "Max rows to return (1-50)."},
						},
						"required": ["doctype"],
					},
				},
				{
					"name": "aggregate_doctype",
					"description": "Count records in a DocType grouped by a field such as department, status, or company.",
					"parameters": {
						"type": "OBJECT",
						"properties": {
							"doctype": {"type": "STRING", "description": "Exact DocType name."},
							"group_by": {"type": "STRING", "description": "Field name to group by."},
							"filters": {"type": "STRING", "description": "Optional JSON object of filters."},
						},
						"required": ["doctype", "group_by"],
					},
				},
			]
		}
	]


def _execute_tool(name, args):
	if name == "list_doctypes":
		kw = (args.get("keyword") or "").strip()
		filters = {"istable": 0}
		if kw:
			filters["name"] = ["like", f"%{kw}%"]
		return frappe.get_all(
			"DocType",
			filters=filters,
			fields=["name", "module"],
			order_by="module asc, name asc",
			limit_page_length=80,
			ignore_permissions=True,
		)

	if name == "get_doctype_schema":
		dt = args.get("doctype")
		if not frappe.db.exists("DocType", dt):
			return {"error": f"DocType '{dt}' does not exist."}
		meta = frappe.get_meta(dt)
		return {
			"doctype": dt,
			"module": meta.module,
			"fields": [
				{"fieldname": df.fieldname, "fieldtype": df.fieldtype, "label": df.label, "options": df.options}
				for df in meta.fields[:80]
				if df.fieldtype not in ("Section Break", "Column Break", "Tab Break", "HTML")
			],
		}

	if name == "query_records":
		dt = args.get("doctype")
		if not frappe.db.exists("DocType", dt):
			return {"error": f"DocType '{dt}' does not exist."}
		filters = json.loads(args["filters"]) if args.get("filters") else {}
		fields = json.loads(args["fields"]) if args.get("fields") else ["*"]
		limit = min(max(int(args.get("limit") or 20), 1), 50)
		order_by = args.get("order_by") or "modified desc"
		return frappe.get_all(
			dt,
			filters=filters,
			fields=fields,
			order_by=order_by,
			limit_page_length=limit,
			ignore_permissions=True,
		)

	if name == "aggregate_doctype":
		dt = args.get("doctype")
		group_by = args.get("group_by")
		if not frappe.db.exists("DocType", dt):
			return {"error": f"DocType '{dt}' does not exist."}
		filters = json.loads(args["filters"]) if args.get("filters") else {}
		return _safe_group_count(dt, group_by, filters=filters, limit=30)

	return {"error": f"Unknown tool: {name}"}


def _call_gemini(api_key, payload, model=DEFAULT_MODEL):
	models_to_try = [model] + [m for m in FALLBACK_MODELS if m != model]
	last_error = None
	for candidate_model in models_to_try:
		url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate_model}:generateContent"
		resp = requests.post(
			url,
			params={"key": api_key},
			json=payload,
			timeout=45,
		)
		if resp.status_code < 400:
			return resp.json()
		try:
			err = resp.json().get("error", {})
			msg = err.get("message") or resp.text
		except Exception:
			msg = resp.text
		last_error = f"({resp.status_code}) {msg}"
		if resp.status_code in (404, 429, 503):
			continue
		break
	frappe.throw(_("AI API error: {0}").format(last_error or "Unknown error"))


@frappe.whitelist()
def get_status():
	"""Return AI configuration status, departments, and live system summary for Admin."""
	_require_admin()
	key = _get_api_key()
	masked = f"{key[:6]}...{key[-4:]}" if len(key) > 12 else ("Configured" if key else "")
	snapshot = _collect_system_snapshot()
	return {
		"configured": bool(key),
		"masked_key": masked,
		"model": DEFAULT_MODEL,
		"departments": [d["name"] for d in snapshot.get("medical_departments", [])],
		"snapshot": snapshot,
	}


@frappe.whitelist()
def save_api_key(api_key):
	"""Save Gemini API key into site_config.json (Admin only)."""
	_require_admin()
	key = (api_key or "").strip()
	if not key:
		frappe.throw(_("API key cannot be empty."))
	from frappe.installer import update_site_config

	update_site_config("gemini_api_key", key)
	frappe.clear_cache()
	return {"ok": True, "masked_key": f"{key[:6]}...{key[-4:]}" if len(key) > 12 else "Configured"}


@frappe.whitelist()
def analyze(prompt, department=None, history=None):
	"""Run Gemini AI analysis with full read-only access across all departments & DocTypes."""
	_require_admin()
	api_key = _get_api_key()
	if not api_key:
		frappe.throw(_("Gemini API key is not configured. Click 'API Key Settings' to add your key."))

	prompt = (prompt or "").strip()
	if not prompt:
		frappe.throw(_("Please enter a prompt to analyze."))

	snapshot = _collect_system_snapshot(department=department or None)
	system_instruction = (
		"You are Zureka AI Analyst, the executive AI assistant for Zureka HealthCare (ERPNext + Healthcare). "
		"Only the System Administrator has access to you. You have full read-only visibility across all departments, "
		"clinical operations, pharmacy/inventory, finance/billing, and HR. "
		"Use the provided live system snapshot and call the available tools (list_doctypes, get_doctype_schema, "
		"query_records, aggregate_doctype) whenever you need deeper details about any department, patient, invoice, "
		"stock item, employee, or DocType. Be accurate, cite exact numbers from the database, and structure your "
		"analysis clearly in Markdown with actionable insights."
	)

	contents = []
	if history:
		if isinstance(history, str):
			history = json.loads(history)
		for item in history[-6:]:
			role = "model" if item.get("role") == "assistant" else "user"
			contents.append({"role": role, "parts": [{"text": str(item.get("text") or "")}]})

	user_context = (
		f"Selected Department Filter: {department or 'All Departments'}\n"
		f"Live System Snapshot (JSON):\n{json.dumps(snapshot, default=str)}\n\n"
		f"Admin Prompt:\n{prompt}"
	)
	contents.append({"role": "user", "parts": [{"text": user_context}]})

	tools = _tool_declarations()
	tools_used = []

	for _round in range(5):
		payload = {
			"systemInstruction": {"parts": [{"text": system_instruction}]},
			"contents": contents,
			"tools": tools,
		}
		data = _call_gemini(api_key, payload)
		candidate = (data.get("candidates") or [{}])[0]
		content = candidate.get("content") or {}
		parts = content.get("parts") or []
		contents.append({"role": "model", "parts": parts})

		function_calls = [p["functionCall"] for p in parts if "functionCall" in p]
		if not function_calls:
			text_parts = [p.get("text", "") for p in parts if "text" in p and not p.get("thought")]
			return {
				"reply": "\n".join(text_parts).strip() or "No response generated.",
				"tools_used": tools_used,
				"snapshot": snapshot,
			}

		response_parts = []
		for fc in function_calls:
			fn_name = fc.get("name")
			fn_args = fc.get("args") or {}
			tools_used.append({"tool": fn_name, "args": fn_args})
			try:
				result = _execute_tool(fn_name, fn_args)
			except Exception as exc:
				result = {"error": str(exc)}
			response_parts.append(
				{
					"functionResponse": {
						"name": fn_name,
						"response": {"result": json.loads(json.dumps(result, default=str))},
					}
				}
			)
		contents.append({"role": "user", "parts": response_parts})

	return {
		"reply": "Analysis reached the maximum tool-call depth. Please ask a more specific question.",
		"tools_used": tools_used,
		"snapshot": snapshot,
	}
