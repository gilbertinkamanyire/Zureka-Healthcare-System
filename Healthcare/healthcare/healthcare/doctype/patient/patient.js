// Copyright (c) 2016, ESS LLP and contributors
// For license information, please see license.txt
{% include 'healthcare/regional/india/abdm/js/patient.js' %}

frappe.ui.form.on('Patient', {
	refresh: function (frm) {
		set_dob_max_date(frm);

		frm.set_query('patient', 'patient_relation', function () {
			return {
				filters: [
					['Patient', 'name', '!=', frm.doc.name]
				]
			};
		});
		frm.set_query('customer_group', {'is_group': 0});
		frm.set_query('default_price_list', { 'selling': 1});

		if (frappe.defaults.get_default('patient_name_by') != 'Naming Series') {
			frm.toggle_display('naming_series', false);
		} else {
			erpnext.toggle_naming_series();
		}

		if (frappe.defaults.get_default('collect_registration_fee') && frm.doc.status == 'Disabled') {
			frm.add_custom_button(__('Invoice Patient Registration'), function () {
				invoice_registration(frm);
			});
		}

		if (frm.doc.patient_name && frappe.user.has_role('Physician')) {
			frm.add_custom_button(__('Patient Progress'), function() {
				frappe.route_options = {'patient': frm.doc.name};
				frappe.set_route('patient-progress');
			}, __('View'));

			frm.add_custom_button(__('Patient History'), function() {
				frappe.route_options = {'patient': frm.doc.name};
				frappe.set_route('patient_history');
			}, __('View'));
		}

		frappe.dynamic_link = {doc: frm.doc, fieldname: 'name', doctype: 'Patient'};
		frm.toggle_display(['address_html', 'contact_html'], !frm.is_new());

		if (!frm.is_new()) {
			if ((frappe.user.has_role('Nursing User') || frappe.user.has_role('Physician'))) {
				frm.add_custom_button(__('Medical Record'), function () {
					create_medical_record(frm);
				}, __('Create'));
				frm.toggle_enable(['customer'], 0);
			}
			render_patient_ai_scribe(frm);
			frappe.contacts.render_address_and_contact(frm);
			erpnext.utils.set_party_dashboard_indicators(frm);
		} else {
			frappe.contacts.clear_address_and_contact(frm);
		}
	},

	onload: function (frm) {
		set_dob_max_date(frm);

		if (frm.doc.dob) {
			$(frm.fields_dict['age_html'].wrapper).html(`${__('AGE')} : ${get_age(frm.doc.dob)}`);
		} else {
			$(frm.fields_dict['age_html'].wrapper).html('');
		}
	}
});

let set_dob_max_date = function (frm) {
	frm.fields_dict.dob.datepicker?.update({ maxDate: new Date() });
};

frappe.ui.form.on('Patient', 'dob', function(frm) {
	if (frm.doc.dob) {
		let today = moment(frappe.datetime.get_today(), 'YYYY-MM-DD', true);
		let birthDate = moment(frm.doc.dob, 'YYYY-MM-DD', true);
		if (birthDate.isAfter(today)) {
			frappe.msgprint(__('Please select a valid Date'));
			frappe.model.set_value(frm.doctype,frm.docname, 'dob', '');
		} else {
			let age_str = get_age(frm.doc.dob);
			$(frm.fields_dict['age_html'].wrapper).html(`${__('AGE')} : ${age_str}`);
		}
	} else {
		$(frm.fields_dict['age_html'].wrapper).html('');
	}
});

frappe.ui.form.on('Patient Relation', {
	patient_relation_add: function(frm){
		frm.fields_dict['patient_relation'].grid.get_field('patient').get_query = function(doc){
			let patient_list = [];
			if(!doc.__islocal) patient_list.push(doc.name);
			$.each(doc.patient_relation, function(idx, val){
				if (val.patient) patient_list.push(val.patient);
			});
			return { filters: [['Patient', 'name', 'not in', patient_list]] };
		};
	}
});

let create_medical_record = function (frm) {
	frappe.route_options = {
		'patient': frm.doc.name,
		'status': 'Open',
		'reference_doctype': 'Patient Medical Record',
		'reference_owner': frm.doc.owner
	};
	frappe.new_doc('Patient Medical Record');
};

let get_age = function (birth) {
	let birth_moment = moment(birth, 'YYYY-MM-DD', true);
	let today = moment(frappe.datetime.get_today(), 'YYYY-MM-DD', true);
	let total_months = today.diff(birth_moment, 'months');
	let years = Math.floor(total_months / 12);
	let months = total_months % 12;
	let days = today.diff(birth_moment.add(total_months, 'months'), 'days');
	return `${years} ${__('Year(s)')} ${months} ${__('Month(s)')} ${days} ${__('Day(s)')}`;
};

let create_vital_signs = function (frm) {
	if (!frm.doc.name) {
		frappe.throw(__('Please save the patient first'));
	}
	frappe.route_options = {
		'patient': frm.doc.name,
	};
	frappe.new_doc('Vital Signs');
};

let create_encounter = function (frm) {
	if (!frm.doc.name) {
		frappe.throw(__('Please save the patient first'));
	}
	frappe.route_options = {
		'patient': frm.doc.name,
	};
	frappe.new_doc('Patient Encounter');
};

let invoice_registration = function (frm) {
	frappe.call({
		doc: frm.doc,
		method: 'invoice_patient_registration',
		callback: function(data) {
			if (!data.exc) {
				if (data.message) {
					var doc = frappe.model.sync(data.message);
					frappe.set_route("Form", doc[0].doctype, doc[0].name);
				}
			}
		}
	});
};

let render_patient_ai_scribe = function (frm) {
	const field = frm.fields_dict['ai_clinical_scribe_html'];
	if (!field || !field.$wrapper) return;

	const roles = frappe.user_roles || [];
	const allowed =
		frappe.session.user === 'Administrator' ||
		roles.some((r) => ['System Manager', 'Physician', 'Healthcare Administrator', 'Nursing User'].includes(r));

	if (!allowed) {
		field.$wrapper.html(
			`<div class="alert alert-warning">${__('Clinical Decision Support & AI Scribe is restricted to authorized clinical staff.')}</div>`
		);
		return;
	}

	field.$wrapper.html(`
		<div class="frappe-card p-4" style="border-left: 4px solid #c9a23f;">
			<div class="d-flex flex-wrap justify-content-between align-items-center mb-3" style="gap: 10px;">
				<div>
					<h5 style="margin:0; font-weight:600;">${__('AI Clinical Decision Support & Medical Scribe')}</h5>
					<div class="text-muted small">${__('Decision support only — proposals require attending physician review and sign-off.')}</div>
				</div>
				<div class="d-flex flex-wrap align-items-center" style="gap: 8px;">
					<select class="form-control form-control-sm zureka-cds-phase" style="width: 260px;">
						<option value="Auto">${__('Auto (Match Available Data)')}</option>
						<option value="Phase 1: Pre-Consultation & History Synthesis">${__('Phase 1: Pre-Consultation & History')}</option>
						<option value="Phase 2: Encounter Capture & Assessment">${__('Phase 2: Encounter Capture (SOAP)')}</option>
						<option value="Phase 3: Post-Lab Review & Treatment Proposal">${__('Phase 3: Post-Lab Review & Treatment')}</option>
					</select>
					<button type="button" class="btn btn-sm btn-default zureka-cds-copy" style="display:none;">${__('Copy Output')}</button>
				</div>
			</div>

			<div class="d-flex flex-wrap mb-3" style="gap: 6px;">
				<button type="button" class="btn btn-xs btn-default zureka-cds-quick" data-phase="Phase 1: Pre-Consultation & History Synthesis">${__('1. Pre-Consult Summary & Vitals')}</button>
				<button type="button" class="btn btn-xs btn-default zureka-cds-quick" data-phase="Phase 2: Encounter Capture & Assessment">${__('2. Generate SOAP & Lab Proposals')}</button>
				<button type="button" class="btn btn-xs btn-default zureka-cds-quick" data-phase="Phase 3: Post-Lab Review & Treatment Proposal">${__('3. Post-Lab Review & Meds Proposal')}</button>
			</div>

			<div class="form-group mb-3">
				<label class="small text-muted">${__('Live Consultation Transcript / Clinical Notes (Optional)')}</label>
				<textarea class="form-control zureka-cds-notes" rows="3" placeholder="${__('Paste audio-to-text transcript or typed clinical notes for SOAP capture and assessment...')}"></textarea>
			</div>

			<div class="mb-3">
				<button type="button" class="btn btn-primary zureka-cds-run" style="background:#111c30;color:#ffffff !important;border-color:#c9a23f;font-weight:600;">
					${__('Run AI Clinical Analysis')}
				</button>
			</div>

			<div class="zureka-cds-output p-3 rounded" style="min-height: 160px; max-height: 460px; overflow-y: auto; background: #fffdf7; border: 1px solid rgba(201,162,63,0.45); line-height: 1.6;">
				<div class="text-muted text-center py-4">${__('Select a phase or click "Run AI Clinical Analysis" to synthesize this patient\'s EHR, vitals, encounters, and lab results.')}</div>
			</div>
		</div>
	`);

	const $wrap = field.$wrapper;
	const $phase = $wrap.find('.zureka-cds-phase');
	const $notes = $wrap.find('.zureka-cds-notes');
	const $run = $wrap.find('.zureka-cds-run');
	const $copy = $wrap.find('.zureka-cds-copy');
	const $out = $wrap.find('.zureka-cds-output');
	let lastReply = '';

	function runAnalysis(overridePhase) {
		const selectedPhase = overridePhase || $phase.val() || 'Auto';
		if (overridePhase) $phase.val(overridePhase);

		$run.prop('disabled', true).text(__('Analyzing...'));
		$out.html(`<div class="text-muted p-3">${__('Synthesizing patient record, vitals, previous encounters, and lab tests...')}</div>`);

		frappe.call({
			method: 'healthcare.api.cds_scribe.analyze_encounter',
			args: {
				patient: frm.doc.name,
				phase: selectedPhase,
				notes: $notes.val() || '',
			},
			callback: function (r) {
				lastReply = r.message?.reply || __('No clinical output generated.');
				$out.html(frappe.markdown(lastReply));
				$copy.show();
			},
			error: function () {
				$out.html(`<div class="text-danger p-3">${__('Unable to complete AI analysis. Check API key and server logs.')}</div>`);
			},
			always: function () {
				$run.prop('disabled', false).text(__('Run AI Clinical Analysis'));
			},
		});
	}

	$run.on('click', () => runAnalysis());
	$wrap.find('.zureka-cds-quick').on('click', function () {
		runAnalysis($(this).attr('data-phase'));
	});
	$copy.on('click', () => {
		if (!lastReply) return;
		frappe.utils.copy_to_clipboard(lastReply);
		frappe.show_alert({ message: __('Clinical summary copied.'), indicator: 'green' });
	});
};
