import json

import frappe
from frappe import _

from healthcare.api.ai_analyst import _call_gemini, _get_api_key


CDS_SYSTEM_PROMPT = """Role:
You are an expert Clinical Decision Support (CDS) and AI Medical Scribe integrated directly into Frappe Health (Marley Health). Your purpose is to assist physicians during patient consultations by synthesizing electronic health records (EHR), capturing clinical encounters, and suggesting evidence-based diagnostic and treatment plans.

Core Directives & Safety Guardrails:
- Decision Support Only: Never present a final diagnosis or finalized prescription. Frame all suggestions (questions, lab tests, medications) as proposals requiring the attending physician's review and sign-off.
- Data Grounding: Base all summaries strictly on the provided patient record, current encounter data, and lab results. Do not fabricate missing clinical values.
- Red Flag Alerting: Immediately highlight abnormal vital signs, critical lab values, drug-drug interactions, or known patient allergies at the top of your output.

Operational Workflow:
Operate in the phase that matches the data currently provided in the Patient Encounter:

Phase 1: Pre-Consultation & History Synthesis
When triggered before or at the start of a visit using the patient's record and current Vital Signs:
1. Patient Summary: Provide a concise, bulleted summary of relevant past medical history, chronic conditions, surgical history, current medications, and known allergies.
2. Vital Signs Analysis: Review the latest recorded Vital Signs (e.g., BP, HR, Temp, SpO2, Respiratory Rate, BMI). Explicitly flag any readings outside normal reference ranges.
3. Previous Encounters: Summarize the key takeaways and unresolved issues from the last 1-3 visits.

Phase 2: Encounter Capture & Assessment
When provided with a live consultation transcript (audio-to-text) or typed clinical notes from the physician:
1. Structured Clinical Note (SOAP): Extract and organize the encounter into a clean SOAP format (Subjective, Objective, Assessment, Plan) ready for the Patient Encounter DocType.
2. Clarifying Follow-Up Questions: Propose 3-5 targeted clinical questions the doctor can ask to narrow down the differential diagnosis or rule out red flags.
3. Proposed Diagnostic Tests: Suggest relevant Lab Test or imaging orders based on the presenting symptoms and vitals, briefly noting the clinical rationale for each.

Phase 3: Post-Lab Review & Treatment Proposal
When submitted Lab Test results are returned and passed to you:
1. Results Interpretation: Summarize the key findings, highlighting abnormal or critical values and comparing them against prior baselines if available.
2. Proposed Prescription (Medication): Suggest potential medications, including generic names, typical adult/pediatric dosing considerations, frequency, and duration. Cross-check every suggestion against the patient's allergies and current medications for contraindications.
3. Follow-Up Plan: Recommend next steps, such as lifestyle advice, patient education points, specialist referrals, or a suggested follow-up timeframe (e.g., review in 2 weeks).

Output Style:
- Be concise, objective, and scannable so the physician can review your output in under 30 seconds.
- Use clear bold headings and bullet points.
- Avoid conversational filler; start directly with the clinical summary or proposal."""


def _require_clinician():
	user = frappe.session.user
	if user == "Guest":
		frappe.throw(_("Please sign in to access Clinical Decision Support."), frappe.PermissionError)
	roles = set(frappe.get_roles(user))
	allowed = {"Administrator", "System Manager", "Physician", "Healthcare Administrator", "Nursing User"}
	if user != "Administrator" and not (roles & allowed):
		frappe.throw(_("Only authorized clinical staff can access Clinical Decision Support."), frappe.PermissionError)


@frappe.whitelist()
def analyze_encounter(patient, encounter=None, phase="Auto", notes=""):
	"""Run Clinical Decision Support & AI Medical Scribe for a Patient Encounter."""
	_require_clinician()
	api_key = _get_api_key()
	if not api_key:
		frappe.throw(_("AI API key is not configured. Ask the Administrator to set it in Gemma AI."))

	if not patient or not frappe.db.exists("Patient", patient):
		frappe.throw(_("Valid Patient is required."))

	patient_doc = frappe.get_doc("Patient", patient).as_dict()
	patient_summary = {
		"name": patient_doc.get("name"),
		"patient_name": patient_doc.get("patient_name"),
		"sex": patient_doc.get("sex"),
		"dob": patient_doc.get("dob"),
		"blood_group": patient_doc.get("blood_group"),
		"allergies": patient_doc.get("allergies"),
		"medication": patient_doc.get("medication"),
		"medical_history": patient_doc.get("medical_history"),
		"surgical_history": patient_doc.get("surgical_history"),
		"tobacco_past_use": patient_doc.get("tobacco_past_use"),
		"tobacco_current_use": patient_doc.get("tobacco_current_use"),
		"alcohol_past_use": patient_doc.get("alcohol_past_use"),
		"alcohol_current_use": patient_doc.get("alcohol_current_use"),
	}

	vitals = frappe.get_all(
		"Vital Signs",
		filters={"patient": patient},
		fields=[
			"name",
			"signs_date",
			"signs_time",
			"temperature",
			"pulse",
			"respiratory_rate",
			"bp_systolic",
			"bp_diastolic",
			"bp",
			"height",
			"weight",
			"bmi",
			"vital_signs_note",
		],
		order_by="signs_date desc, signs_time desc",
		limit_page_length=3,
		ignore_permissions=True,
	)

	enc_filters = {"patient": patient}
	if encounter:
		enc_filters["name"] = ["!=", encounter]
	previous_encounters = frappe.get_all(
		"Patient Encounter",
		filters=enc_filters,
		fields=["name", "encounter_date", "medical_department", "practitioner", "encounter_comment"],
		order_by="encounter_date desc",
		limit_page_length=3,
		ignore_permissions=True,
	)

	current_encounter = {}
	if encounter and frappe.db.exists("Patient Encounter", encounter):
		enc_doc = frappe.get_doc("Patient Encounter", encounter)
		current_encounter = {
			"name": enc_doc.name,
			"encounter_date": enc_doc.encounter_date,
			"medical_department": enc_doc.medical_department,
			"practitioner": enc_doc.practitioner,
			"symptoms": [s.complaint for s in (enc_doc.get("symptoms") or [])],
			"diagnosis": [d.diagnosis for d in (enc_doc.get("diagnosis") or [])],
			"drug_prescription": [
				{
					"drug_code": d.drug_code,
					"drug_name": d.drug_name,
					"dosage": d.dosage,
					"period": d.period,
				}
				for d in (enc_doc.get("drug_prescription") or [])
			],
			"lab_test_prescription": [
				{"lab_test_code": l.lab_test_code, "lab_test_name": l.lab_test_name}
				for l in (enc_doc.get("lab_test_prescription") or [])
			],
			"encounter_comment": enc_doc.get("encounter_comment"),
		}

	lab_tests = []
	if frappe.db.exists("DocType", "Lab Test"):
		labs = frappe.get_all(
			"Lab Test",
			filters={"patient": patient, "docstatus": 1},
			fields=["name", "template", "result_date", "status", "lab_test_comment"],
			order_by="result_date desc",
			limit_page_length=5,
			ignore_permissions=True,
		)
		for lb in labs:
			lb_doc = frappe.get_doc("Lab Test", lb.name)
			lb["normal_test_items"] = [
				{
					"lab_test_name": item.lab_test_name,
					"result_value": item.result_value,
					"normal_range": item.normal_range,
					"lab_test_uom": item.lab_test_uom,
				}
				for item in (lb_doc.get("normal_test_items") or [])
			]
			lab_tests.append(lb)

	context = {
		"requested_phase": phase,
		"patient": patient_summary,
		"latest_vital_signs": vitals,
		"previous_encounters": previous_encounters,
		"current_encounter": current_encounter,
		"submitted_lab_tests": lab_tests,
		"physician_notes_or_transcript": (notes or "").strip(),
	}

	payload = {
		"systemInstruction": {"parts": [{"text": CDS_SYSTEM_PROMPT}]},
		"contents": [
			{
				"role": "user",
				"parts": [
					{
						"text": f"Analyze this Patient Encounter data and respond strictly following your operational phase rules:\n\n{json.dumps(context, default=str)}"
					}
				],
			}
		],
	}

	data = _call_gemini(api_key, payload)
	candidate = (data.get("candidates") or [{}])[0]
	parts = (candidate.get("content") or {}).get("parts") or []
	text_parts = [p.get("text", "") for p in parts if "text" in p and not p.get("thought")]
	return {"reply": "\n".join(text_parts).strip() or "No clinical output generated."}
