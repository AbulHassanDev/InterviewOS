export type InterviewerPersonaId =
  | 'behavioral_lead'
  | 'systems_architect'
  | 'hiring_manager'
  | 'executive_panelist';

export type AvatarCue = 'idle' | 'listen' | 'think' | 'speak' | 'nod' | 'encourage';

export interface InterviewerPersonaConfig {
  id: InterviewerPersonaId;
  label: string;
  interviewerName: string;
  roleTitle: string;
  subtitle: string;
  defaultInterviewType: 'behavioral' | 'system_design' | 'leadership' | 'mixed';
  voiceName: 'Kore' | 'Charon' | 'Zephyr' | 'Fenrir';
  speechStyle: string;
  portraitUrl: string;
  portraitPosition: string;
  accentHex: string;
  haloRgba: string;
  initials: string;
}

export const INTERVIEWER_PERSONAS: Record<InterviewerPersonaId, InterviewerPersonaConfig> = {
  behavioral_lead: {
    id: 'behavioral_lead',
    label: 'Behavioral Lead',
    interviewerName: 'Elena Brooks',
    roleTitle: 'Senior Talent Lead',
    subtitle: 'STAR/CARL clarity & impact probing',
    defaultInterviewType: 'behavioral',
    voiceName: 'Kore',
    speechStyle: 'Warm, attentive, clear and encouraging',
    portraitUrl: '/src/assets/images/interviewer_behavioral_lead_1798019741728.jpg',
    portraitPosition: '50% 24%',
    accentHex: '#1C453E',
    haloRgba: 'rgba(28, 69, 62, 0.45)',
    initials: 'EB',
  },
  systems_architect: {
    id: 'systems_architect',
    label: 'Systems Architect',
    interviewerName: 'Marcus Chen',
    roleTitle: 'Principal Systems Architect',
    subtitle: 'Trade-offs, scale & failure modes',
    defaultInterviewType: 'system_design',
    voiceName: 'Charon',
    speechStyle: 'Calm, analytical, direct and measured',
    portraitUrl: '/src/assets/images/interviewer_systems_architect_1798019745632.jpg',
    portraitPosition: '50% 22%',
    accentHex: '#8C6B43',
    haloRgba: 'rgba(180, 146, 98, 0.42)',
    initials: 'MC',
  },
  hiring_manager: {
    id: 'hiring_manager',
    label: 'Hiring Manager',
    interviewerName: 'Priya Nair',
    roleTitle: 'Engineering Manager',
    subtitle: 'Ownership, execution & role alignment',
    defaultInterviewType: 'mixed',
    voiceName: 'Zephyr',
    speechStyle: 'Crisp, structured, pragmatic and supportive',
    portraitUrl: '/src/assets/images/interviewer_hiring_manager_1798019744287.jpg',
    portraitPosition: '50% 22%',
    accentHex: '#2C2C2A',
    haloRgba: 'rgba(120, 113, 108, 0.4)',
    initials: 'PN',
  },
  executive_panelist: {
    id: 'executive_panelist',
    label: 'Executive Panelist',
    interviewerName: 'David Mercer',
    roleTitle: 'VP of Product & Strategy',
    subtitle: 'Strategic judgment & business outcomes',
    defaultInterviewType: 'leadership',
    voiceName: 'Fenrir',
    speechStyle: 'Composed, thoughtful, executive and concise',
    portraitUrl: '/src/assets/images/interviewer_executive_panelist_1798019744844.jpg',
    portraitPosition: '50% 20%',
    accentHex: '#141413',
    haloRgba: 'rgba(168, 162, 158, 0.42)',
    initials: 'DM',
  },
};

export const PERSONA_LIST: InterviewerPersonaConfig[] = [
  INTERVIEWER_PERSONAS.behavioral_lead,
  INTERVIEWER_PERSONAS.systems_architect,
  INTERVIEWER_PERSONAS.hiring_manager,
  INTERVIEWER_PERSONAS.executive_panelist,
];

export function resolvePersonaConfig(personaLabelOrId?: string): InterviewerPersonaConfig {
  if (!personaLabelOrId) return INTERVIEWER_PERSONAS.behavioral_lead;
  if (personaLabelOrId in INTERVIEWER_PERSONAS) {
    return INTERVIEWER_PERSONAS[personaLabelOrId as InterviewerPersonaId];
  }
  const lower = personaLabelOrId.toLowerCase();
  if (
    lower.includes('architect') ||
    lower.includes('staff engineer') ||
    lower.includes('system') ||
    lower.includes('marcus')
  ) {
    return INTERVIEWER_PERSONAS.systems_architect;
  }
  if (lower.includes('hiring manager') || lower.includes('priya')) {
    return INTERVIEWER_PERSONAS.hiring_manager;
  }
  if (lower.includes('executive') || lower.includes('panelist') || lower.includes('david')) {
    return INTERVIEWER_PERSONAS.executive_panelist;
  }
  return INTERVIEWER_PERSONAS.behavioral_lead;
}
