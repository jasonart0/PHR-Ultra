type ParameterValue = string | number | boolean;

export interface AppointmentContext { patientId: string; practiceId: string; userName?: string; email?: string; }
export interface AppointmentSaveDetails {
  locationId: string | number; providerId: string | number; preferredDate: string; preferredTime: string;
  visitType: 'In-person' | 'Televisit'; reason: string; requestType?: 'new' | 'reschedule';
}
export interface ExistingAppointment {
  id: string | number; duration?: string | number; dateCreated?: string; createdUser?: string; clientDateCreated?: string;
}

export function createParamRequest(params: Record<string, ParameterValue>, criteria: string, option: string) {
  return {
    param_list: Object.entries(params).map(([name, value]) => ({ name, value: String(value), option: '' })),
    criteria,
    option,
  };
}

export function createAppointmentsPaginationRequest(patientId: string | number, pageIndex = 1, pageSize = 20) {
  return {
    param_list: [
      { name: 'patient_id', value: numericId(patientId), option: '' },
      { name: 'pageIndex', value: pageIndex, option: '' },
      { name: 'pageSize', value: pageSize, option: '' },
    ],
    pageIndex,
    pageSize,
  };
}

export function createAppointmentSaveRequest(context: AppointmentContext, appointment: ExistingAppointment | undefined, details: AppointmentSaveDetails, now = new Date()) {
  const clientDate = formatApiDateTime(now);
  const userName = context.userName || context.email || 'MaxCare user';
  const reschedule = details.requestType === 'reschedule';
  return { ormSave: {
    ...(appointment ? { appointment_id: numericId(appointment.id) } : {}),
    practice_id: numericId(context.practiceId), appointment_date: details.preferredDate,
    provider_id: numericId(details.providerId), location_id: numericId(details.locationId),
    appointment_comments: `${reschedule ? 'Reschedule' : 'New appointment'} request: ${details.reason.trim()}`,
    modified_user: userName, client_date_modified: clientDate, appsource: 1,
    is_televisit: details.visitType === 'Televisit', system_ip: '0:0:0:0:0:0:0:1',
    ...(appointment ? {
      date_created: appointment.dateCreated, created_user: appointment.createdUser || userName,
      client_date_created: appointment.clientDateCreated || clientDate,
    } : { created_user: userName, client_date_created: clientDate }),
    patient_id: numericId(context.patientId), appointment_duration: Number(appointment?.duration) || 30,
    status_id: null, apptype: null, appreason: null, appointment_time: details.preferredTime,
  } };
}

export function createMessageData(patientId: string | number, senderId: string | number, providerId: string | number, practiceId: string | number, subject: string, body: string, createdUser: string, now = new Date(), threadId: string | number = 0) {
  const date = formatApiDateTime(now);
  return { patient_message: {
    is_draft: false, is_amendments: false, is_read: false, is_sender_archived: false,
    is_receiver_archived: false, is_ehr_deleted: false, is_phr_deleted: false,
    message_subject: subject, message_body_html: `<p>${escapeHtml(body).replace(/\r?\n/g, '<br>')}</p>`,
    message_body_text: body, sender_id: numericId(senderId), sender_source: 'EHR', message_date: date,
    patient_id: String(patientId), provider_id: numericId(providerId), client_date_created: date,
    client_date_modified: date, created_user: createdUser, modified_user: createdUser,
    system_ip: '0:0:0:0:0:0:0:1', practice_id: numericId(practiceId), message_thread_id: numericId(threadId),
  } };
}

function numericId(value: string | number) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(number) ? number : value;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatApiDateTime(value: Date) {
  const pad = (part: number, length = 2) => String(part).padStart(length, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}.${pad(value.getMilliseconds(), 3)}`;
}
