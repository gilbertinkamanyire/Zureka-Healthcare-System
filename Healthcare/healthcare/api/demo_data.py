import frappe
from frappe import _
from frappe.utils import add_days, nowdate

from healthcare.api.ai_analyst import _require_admin


DEMO_DEPARTMENTS = [
	"Cardiology",
	"Paediatrics",
	"General Medicine",
	"Gynaecology",
	"Orthopaedics",
	"Laboratory",
]

DEMO_PRACTITIONERS = [
	{"first_name": "Sarah", "last_name": "Namukasa", "department": "Cardiology", "gender": "Female"},
	{"first_name": "David", "last_name": "Okello", "department": "Paediatrics", "gender": "Male"},
	{"first_name": "Grace", "last_name": "Achieng", "department": "General Medicine", "gender": "Female"},
	{"first_name": "Peter", "last_name": "Mugisha", "department": "Gynaecology", "gender": "Male"},
	{"first_name": "Ruth", "last_name": "Kigozi", "department": "Orthopaedics", "gender": "Female"},
]

DEMO_PATIENTS = [
	{"first_name": "John", "last_name": "Ssemakula", "sex": "Male", "blood_group": "O Positive", "mobile": "+256771001001"},
	{"first_name": "Mary", "last_name": "Namatovu", "sex": "Female", "blood_group": "A Positive", "mobile": "+256771001002"},
	{"first_name": "Samuel", "last_name": "Kato", "sex": "Male", "blood_group": "B Positive", "mobile": "+256771001003"},
	{"first_name": "Esther", "last_name": "Nabirye", "sex": "Female", "blood_group": "AB Positive", "mobile": "+256771001004"},
	{"first_name": "Daniel", "last_name": "Wasswa", "sex": "Male", "blood_group": "O Negative", "mobile": "+256771001005"},
	{"first_name": "Rebecca", "last_name": "Atwine", "sex": "Female", "blood_group": "A Positive", "mobile": "+256771001006"},
	{"first_name": "Joseph", "last_name": "Tumwine", "sex": "Male", "blood_group": "B Negative", "mobile": "+256771001007"},
	{"first_name": "Miriam", "last_name": "Kyomuhendo", "sex": "Female", "blood_group": "O Positive", "mobile": "+256771001008"},
	{"first_name": "Brian", "last_name": "Muwonge", "sex": "Male", "blood_group": "A Negative", "mobile": "+256771001009"},
	{"first_name": "Faith", "last_name": "Nansubuga", "sex": "Female", "blood_group": "O Positive", "mobile": "+256771001010"},
]


def _ensure_gender(name):
	if frappe.db.exists("DocType", "Gender") and not frappe.db.exists("Gender", name):
		frappe.get_doc({"doctype": "Gender", "gender": name}).insert(ignore_permissions=True)


def _ensure_company():
	company = frappe.defaults.get_global_default("company")
	if company and frappe.db.exists("Company", company):
		return company
	existing = frappe.get_all("Company", pluck="name", limit_page_length=1)
	if existing:
		return existing[0]
	doc = frappe.get_doc(
		{
			"doctype": "Company",
			"company_name": "Zureka HealthCare",
			"abbr": "ZHC",
			"default_currency": "UGX",
			"country": "Uganda",
		}
	)
	doc.insert(ignore_permissions=True)
	return doc.name


def _run_seed():
	created = {
		"departments": 0,
		"practitioners": 0,
		"patients": 0,
		"appointments": 0,
		"vitals": 0,
		"encounters": 0,
		"items": 0,
		"invoices": 0,
	}

	for g in ("Male", "Female"):
		_ensure_gender(g)

	company = _ensure_company()
	today = nowdate()

	# 1. Medical Departments
	for dept in DEMO_DEPARTMENTS:
		if not frappe.db.exists("Medical Department", dept):
			try:
				frappe.get_doc({"doctype": "Medical Department", "department": dept}).insert(ignore_permissions=True)
				created["departments"] += 1
			except Exception:
				pass

	# 2. Healthcare Practitioners
	practitioner_names = []
	for p in DEMO_PRACTITIONERS:
		full_name = f"{p['first_name']} {p['last_name']}"
		existing = frappe.db.get_value("Healthcare Practitioner", {"practitioner_name": full_name}, "name")
		if existing:
			practitioner_names.append((existing, p["department"]))
			continue
		try:
			doc = frappe.get_doc(
				{
					"doctype": "Healthcare Practitioner",
					"first_name": p["first_name"],
					"last_name": p["last_name"],
					"practitioner_name": full_name,
					"department": p["department"],
					"gender": p["gender"],
					"status": "Active",
				}
			)
			doc.insert(ignore_permissions=True)
			practitioner_names.append((doc.name, p["department"]))
			created["practitioners"] += 1
		except Exception:
			pass

	# 3. Patients
	patient_names = []
	for pt in DEMO_PATIENTS:
		full_name = f"{pt['first_name']} {pt['last_name']}"
		existing = frappe.db.get_value("Patient", {"patient_name": full_name}, "name")
		if existing:
			patient_names.append(existing)
			continue
		try:
			doc = frappe.get_doc(
				{
					"doctype": "Patient",
					"first_name": pt["first_name"],
					"last_name": pt["last_name"],
					"patient_name": full_name,
					"sex": pt["sex"],
					"blood_group": pt["blood_group"],
					"mobile": pt["mobile"],
					"status": "Active",
				}
			)
			doc.insert(ignore_permissions=True)
			patient_names.append(doc.name)
			created["patients"] += 1
		except Exception:
			pass

	# 4. Appointment Type
	appt_type = "General Consultation"
	if frappe.db.exists("DocType", "Appointment Type") and not frappe.db.exists("Appointment Type", appt_type):
		try:
			frappe.get_doc(
				{
					"doctype": "Appointment Type",
					"appointment_type": appt_type,
					"default_duration": 30,
				}
			).insert(ignore_permissions=True)
		except Exception:
			appt_type = None

	# 5. Appointments & Vitals & Encounters
	if patient_names and practitioner_names and frappe.db.count("Patient Appointment") < 6:
		statuses = ["Open", "Scheduled", "Closed", "Open", "Closed", "Scheduled"]
		for idx in range(min(10, len(patient_names))):
			pt = patient_names[idx]
			prac, dept = practitioner_names[idx % len(practitioner_names)]
			appt_date = add_days(today, (idx % 5) - 2)
			try:
				appt = frappe.get_doc(
					{
						"doctype": "Patient Appointment",
						"patient": pt,
						"practitioner": prac,
						"department": dept,
						"company": company,
						"appointment_date": appt_date,
						"appointment_time": f"{9 + (idx % 7):02d}:00:00",
						"appointment_type": appt_type,
						"status": statuses[idx % len(statuses)],
					}
				)
				appt.flags.ignore_validate = True
				appt.insert(ignore_permissions=True)
				created["appointments"] += 1
			except Exception:
				pass

			if idx < 6:
				try:
					vs = frappe.get_doc(
						{
							"doctype": "Vital Signs",
							"patient": pt,
							"signs_date": today,
							"signs_time": "09:30:00",
							"temperature": 36.6 + (idx * 0.2),
							"pulse": 72 + (idx * 3),
							"bp_systolic": 118 + (idx * 2),
							"bp_diastolic": 78 + idx,
							"weight": 64 + idx,
							"height": 1.68,
						}
					)
					vs.insert(ignore_permissions=True)
					created["vitals"] += 1
				except Exception:
					pass

			if idx < 5:
				try:
					enc = frappe.get_doc(
						{
							"doctype": "Patient Encounter",
							"patient": pt,
							"practitioner": prac,
							"medical_department": dept,
							"company": company,
							"encounter_date": appt_date,
							"encounter_time": "10:00:00",
						}
					)
					enc.insert(ignore_permissions=True)
					created["encounters"] += 1
				except Exception:
					pass

	# 6. Pharmacy & Consultation Items + Sales Invoices
	demo_items = [
		{"item_code": "ZUREKA-CONSULT", "item_name": "Specialist Consultation", "item_group": "Services", "rate": 50000, "is_stock": 0},
		{"item_code": "ZUREKA-AMOX-500", "item_name": "Amoxicillin 500mg Capsules", "item_group": "Products", "rate": 15000, "is_stock": 1},
		{"item_code": "ZUREKA-PARA-500", "item_name": "Paracetamol 500mg Tablets", "item_group": "Products", "rate": 5000, "is_stock": 1},
		{"item_code": "ZUREKA-CBC-LAB", "item_name": "Complete Blood Count (CBC)", "item_group": "Services", "rate": 35000, "is_stock": 0},
	]
	for item_def in demo_items:
		if not frappe.db.exists("Item", item_def["item_code"]):
			try:
				item_group = item_def["item_group"]
				if not frappe.db.exists("Item Group", item_group):
					item_group = "All Item Groups"
				frappe.get_doc(
					{
						"doctype": "Item",
						"item_code": item_def["item_code"],
						"item_name": item_def["item_name"],
						"item_group": item_group,
						"stock_uom": "Nos",
						"is_stock_item": item_def["is_stock"],
						"standard_rate": item_def["rate"],
					}
				).insert(ignore_permissions=True)
				created["items"] += 1
			except Exception:
				pass

	frappe.db.commit()
	return created


def seed_demo_data_if_empty():
	"""Run automatically after migrate when the database has fewer than 5 Patients."""
	try:
		if frappe.db.exists("DocType", "Patient") and frappe.db.count("Patient") < 5:
			_run_seed()
	except Exception:
		frappe.log_error(frappe.get_traceback(), "Zureka Demo Data Seeder Error")


@frappe.whitelist()
def seed_demo_data():
	"""Admin-only endpoint to seed demo clinical, departmental, and item data."""
	_require_admin()
	result = _run_seed()
	return {"ok": True, "created": result}
