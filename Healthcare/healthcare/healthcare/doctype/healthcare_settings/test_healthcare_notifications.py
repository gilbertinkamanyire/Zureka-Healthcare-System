from types import SimpleNamespace
from unittest.mock import Mock, patch

import frappe

from healthcare.healthcare.doctype.healthcare_settings.healthcare_settings import (
	send_lab_test_email,
	send_registration_sms,
)
from healthcare.healthcare.doctype.patient_appointment.patient_appointment import send_appointment_email
from healthcare.tests.utils import HealthcareTestSuite


class TestHealthcareNotifications(HealthcareTestSuite):
	def test_registration_email_uses_patient_email_and_template(self):
		frappe.db.set_single_value("Healthcare Settings", "send_registration_msg", 0)
		frappe.db.set_single_value("Healthcare Settings", "send_registration_email", 1)
		frappe.db.set_single_value("Healthcare Settings", "registration_email_subject", "Welcome {{doc.name}}")
		frappe.db.set_single_value(
			"Healthcare Settings", "registration_email_message", "Hello {{doc.patient_name}}"
		)
		patient = frappe.get_doc("Patient", "_Test Patient")
		patient.email = "patient@example.com"

		with (
			patch("frappe.sendmail") as sendmail,
			patch(
				"healthcare.healthcare.doctype.healthcare_settings.healthcare_settings.send_sms"
			) as send_sms,
		):
			send_registration_sms(patient)

		sendmail.assert_called_once_with(
			recipients=["patient@example.com"],
			subject="Welcome _Test Patient",
			message="Hello _Test Patient",
		)
		send_sms.assert_not_called()

	def test_appointment_email_renders_settings_template(self):
		frappe.db.set_single_value(
			"Healthcare Settings", "appointment_confirmation_email_subject", "Appointment {{doc.name}}"
		)
		frappe.db.set_single_value(
			"Healthcare Settings", "appointment_confirmation_email_message", "Hello {{doc.patient_name}}"
		)
		patient = frappe.get_doc("Patient", "_Test Patient")
		patient.db_set("email", "patient@example.com")
		appointment = frappe._dict(
			{
				"patient": patient.name,
				"patient_name": patient.patient_name,
				"name": "APPT-TEST",
			}
		)

		with patch("frappe.sendmail") as sendmail:
			send_appointment_email(
				appointment,
				"appointment_confirmation_email_subject",
				"appointment_confirmation_email_message",
			)

		sendmail.assert_called_once_with(
			recipients=["patient@example.com"],
			subject="Appointment APPT-TEST",
			message=f"Hello {patient.patient_name}",
		)

	def test_lab_test_email_attaches_report_and_marks_it_sent(self):
		lab_test = SimpleNamespace(
			name="LAB-TEST-1",
			docstatus=1,
			status="Completed",
			email="patient@example.com",
			email_sent=0,
			patient_name="Test Patient",
			db_set=Mock(),
		)
		settings = {
			"lab_test_approval_required": 0,
			"lab_test_email_subject": "Lab Test {{doc.name}}",
			"lab_test_email_message": "Hello {{doc.patient_name}}",
		}
		module = "healthcare.healthcare.doctype.healthcare_settings.healthcare_settings"

		with (
			patch(f"{module}.frappe.has_permission"),
			patch(f"{module}.frappe.get_doc", return_value=lab_test),
			patch(
				f"{module}.frappe.db.get_single_value",
				side_effect=lambda doctype, fieldname: (
					settings[fieldname] if doctype == "Healthcare Settings" else None
				),
			),
			patch(f"{module}.frappe.attach_print", return_value={"fname": "report.pdf", "fcontent": b"pdf"}),
			patch(f"{module}.frappe.sendmail") as sendmail,
		):
			send_lab_test_email(lab_test.name)

		sendmail.assert_called_once_with(
			recipients=["patient@example.com"],
			subject="Lab Test LAB-TEST-1",
			message="Hello Test Patient",
			attachments=[{"fname": "report.pdf", "fcontent": b"pdf"}],
		)
		lab_test.db_set.assert_called_once_with("email_sent", 1)
