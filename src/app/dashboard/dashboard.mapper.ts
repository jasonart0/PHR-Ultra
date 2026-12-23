import { normalizeApiRows, readNumber, readText } from '../core/api/api-normalizer';
import { ApiRecord, DashboardPayload } from '../core/api/api.types';

export interface DashboardViewModel {
  patientName: string;
  patientImage: string;
  patientInitials: string;
  gender: string;
  age: string;
  height: string;
  bloodType: string;
  weight: string;
  sleep: string;
  steps: string;
  burn: string;
  appointments: AppointmentView[];
  glucoseAverage: string;
  heartRateAverage: string;
  oxygenAverage: string;
  glucosePath: string;
  heartRatePath: string;
  oxygenPath: string;
  glucoseAxis: string[];
  heartRateAxis: string[];
  oxygenAxis: string[];
}

export interface AppointmentView {
  specialty: string;
  doctor: string;
  time: string;
  type: 'lungs' | 'dentist' | 'heart';
}

export const emptyDashboardView: DashboardViewModel = {
  patientName: 'Patient',
  patientImage: '',
  patientInitials: 'PT',
  gender: '—',
  age: '—',
  height: '—',
  bloodType: '—',
  weight: '—',
  sleep: '—',
  steps: '—',
  burn: '—',
  appointments: [],
  glucoseAverage: '—',
  heartRateAverage: '—',
  oxygenAverage: '—',
  glucosePath: '',
  heartRatePath: '',
  oxygenPath: '',
  glucoseAxis: ['—', '—', '—'],
  heartRateAxis: ['—', '—', '—'],
  oxygenAxis: ['—', '—', '—'],
};

export function mapDashboard(payload: DashboardPayload): DashboardViewModel {
  const patient = normalizeApiRows(payload.patient.data)[0];
  const vitalRows = normalizeApiRows(payload.vitals.data);
  const graphRows = normalizeApiRows(payload.vitalGraph.data);
  const appointmentRows = normalizeApiRows(payload.appointments.data);

  const firstName = readText(patient, ['firstName', 'FirstName', 'first_name']);
  const lastName = readText(patient, ['lastName', 'LastName', 'last_name']);
  const displayName = readText(patient, ['patientName', 'PatientName', 'fullName', 'FullName'])
    ?? [firstName, lastName].filter(Boolean).join(' ')
    ?? emptyDashboardView.patientName;

  const height = findVital(vitalRows, ['height']);
  const weight = findVital(vitalRows, ['weight']);
  const glucose = graphSeries(graphRows, ['glucose']);
  const heartRate = graphSeries(graphRows, ['heart rate', 'heartrate', 'pulse']);
  const oxygen = graphSeries(graphRows, ['oxygen', 'spo2']);

  return {
    ...emptyDashboardView,
    patientName: displayName || emptyDashboardView.patientName,
    patientInitials: initials(displayName),
    patientImage: readText(patient, ['patientPhoto', 'PatientPhoto', 'photo', 'Photo', 'picture', 'Picture', 'image', 'Image', 'patient_pic', 'pic_path']) ?? emptyDashboardView.patientImage,
    gender: readText(patient, ['gender', 'Gender', 'sex', 'Sex']) ?? '—',
    age: withUnit(readText(patient, ['age', 'Age']), 'y.o.'),
    height: height ?? withUnit(readText(patient, ['height', 'Height']), 'cm'),
    bloodType: readText(patient, ['bloodType', 'BloodType', 'blood_group', 'BloodGroup']) ?? '—',
    weight: weight ?? '—',
    appointments: appointmentRows.map(mapAppointment).filter((item): item is AppointmentView => item !== null),
    glucoseAverage: averageLabel(glucose.values, 'mg/dl'),
    heartRateAverage: averageLabel(heartRate.values, 'bpm'),
    oxygenAverage: averageLabel(oxygen.values, '%'),
    glucosePath: createChartPath(glucose.values),
    heartRatePath: createChartPath(heartRate.values),
    oxygenPath: createChartPath(oxygen.values),
    glucoseAxis: chartAxis(glucose.values),
    heartRateAxis: chartAxis(heartRate.values),
    oxygenAxis: chartAxis(oxygen.values, '%'),
  };
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'PT';
}

function chartAxis(values: number[], unit = ''): string[] {
  if (!values.length) return ['—', '—', '—'];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const middle = (min + max) / 2;
  return [max, middle, min].map((value) => `${Math.round(value * 10) / 10}${unit}`);
}

function findVital(rows: ApiRecord[], labels: string[]): string | undefined {
  const row = rows.find((item) => {
    const name = readText(item, ['name', 'Name', 'vitalName', 'VitalName', 'type', 'Type'])?.toLowerCase();
    return name ? labels.some((label) => name.includes(label)) : false;
  });
  if (!row) return undefined;
  const value = readText(row, ['value', 'Value', 'result', 'Result']);
  const unit = readText(row, ['unit', 'Unit', 'units', 'Units']);
  return value ? `${value}${unit ? ` ${unit}` : ''}` : undefined;
}

function graphSeries(rows: ApiRecord[], labels: string[]): { values: number[] } {
  const values = rows.filter((item) => {
    const name = readText(item, ['name', 'Name', 'vitalName', 'VitalName', 'type', 'Type'])?.toLowerCase();
    return name ? labels.some((label) => name.includes(label)) : false;
  }).map((item) => readNumber(item, ['value', 'Value', 'result', 'Result'])).filter((value): value is number => value !== undefined);
  return { values };
}

function mapAppointment(row: ApiRecord): AppointmentView | null {
  const doctor = readText(row, ['providerName', 'ProviderName', 'doctorName', 'DoctorName']);
  const date = readText(row, ['appointmentDate', 'AppointmentDate', 'date', 'Date']);
  if (!doctor && !date) return null;
  const specialty = readText(row, ['specialty', 'Specialty', 'appointmentType', 'AppointmentType']) ?? 'Appointment';
  const status = readText(row, ['status', 'Status']);
  return {
    specialty,
    doctor: doctor ?? 'Provider not supplied',
    time: [date, status].filter(Boolean).join(' · '),
    type: specialty.toLowerCase().includes('dent') ? 'dentist' : specialty.toLowerCase().includes('card') ? 'heart' : 'lungs',
  };
}

function withUnit(value: string | undefined, unit: string): string {
  return value ? `${value} ${unit}` : '—';
}

function averageLabel(values: number[], unit: string): string {
  if (!values.length) return '—';
  const average = values.reduce((total, value) => total + value, 0) / values.length;
  return `${Math.round(average * 10) / 10} ${unit}`;
}

function createChartPath(values: number[]): string {
  if (values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values.map((value, index) => {
    const x = (index / (values.length - 1)) * 400;
    const y = 126 - ((value - min) / range) * 100;
    return `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
}
