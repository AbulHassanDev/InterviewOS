import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, safeId } from './firebase';
import { SEED_QUESTIONS } from './constants';
import {
  POLICY_VERSION,
  type AnswerCard,
  type AuditEvent,
  type ConsentRecord,
  type CuratedQuestion,
  type CustomQuestion,
  type DeletionRequest,
  type FeatureFlags,
  type FeedbackReport,
  type JobDescriptionVersion,
  type JobTarget,
  type PracticeSession,
  type PrepPlanItem,
  type ResumeRecord,
  type SavedQuestion,
  type SessionTurn,
  type SupportTicket,
  type UsageEvent,
  type UserProfile,
} from '../types/interviewos';

const clampStr = (val: string | undefined, max: number) => (val ?? '').slice(0, max);

// User Profile
export async function getOrCreateUserProfile(
  uid: string,
  email: string,
  displayName: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const newProfile = {
      uid,
      email: clampStr(email, 320),
      displayName: clampStr(displayName || 'Candidate', 120),
      role: 'candidate' as const,
      plan: 'free' as const,
      experienceLevel: 'mid' as const,
      location: '',
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      preferredLanguage: 'English',
      targetRoles: [],
      skills: [],
      summary: '',
      onboardingCompleted: false,
      transcriptRetentionDays: 90,
      audioRetentionOptIn: false,
      modelTrainingOptIn: false,
      highContrast: false,
      largeText: false,
      reducedMotion: false,
      captionsEnabled: true,
      aiCallsUsed: 0,
      mockSessionsUsed: 0,
      speechMinutesUsed: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    // Log initial policy notice record
    await recordConsent(uid, 'terms_policy', 'granted', 'Web onboarding');
    const createdSnap = await getDoc(ref);
    return createdSnap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'experienceLevel'
      | 'location'
      | 'timeZone'
      | 'preferredLanguage'
      | 'targetRoles'
      | 'skills'
      | 'summary'
      | 'onboardingCompleted'
      | 'transcriptRetentionDays'
      | 'audioRetentionOptIn'
      | 'modelTrainingOptIn'
      | 'highContrast'
      | 'largeText'
      | 'reducedMotion'
      | 'captionsEnabled'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = clampStr(updates.displayName || 'Candidate', 120);
    if (updates.experienceLevel !== undefined) clean.experienceLevel = updates.experienceLevel;
    if (updates.location !== undefined) clean.location = clampStr(updates.location, 120);
    if (updates.timeZone !== undefined) clean.timeZone = clampStr(updates.timeZone, 64);
    if (updates.preferredLanguage !== undefined) clean.preferredLanguage = clampStr(updates.preferredLanguage, 32);
    if (updates.targetRoles !== undefined) clean.targetRoles = updates.targetRoles.slice(0, 10).map((s) => clampStr(s, 80));
    if (updates.skills !== undefined) clean.skills = updates.skills.slice(0, 40).map((s) => clampStr(s, 60));
    if (updates.summary !== undefined) clean.summary = clampStr(updates.summary, 2000);
    if (updates.onboardingCompleted !== undefined) clean.onboardingCompleted = updates.onboardingCompleted;
    if (updates.transcriptRetentionDays !== undefined) clean.transcriptRetentionDays = Math.min(365, Math.max(7, Math.round(updates.transcriptRetentionDays)));
    if (updates.audioRetentionOptIn !== undefined) clean.audioRetentionOptIn = updates.audioRetentionOptIn;
    if (updates.modelTrainingOptIn !== undefined) clean.modelTrainingOptIn = updates.modelTrainingOptIn;
    if (updates.highContrast !== undefined) clean.highContrast = updates.highContrast;
    if (updates.largeText !== undefined) clean.largeText = updates.largeText;
    if (updates.reducedMotion !== undefined) clean.reducedMotion = updates.reducedMotion;
    if (updates.captionsEnabled !== undefined) clean.captionsEnabled = updates.captionsEnabled;
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function incrementUsage(
  uid: string,
  metric: UsageEvent['metric'],
  quantity = 1,
  detail = ''
): Promise<void> {
  const path = `users/${uid}/usageEvents`;
  try {
    const eventId = safeId('use');
    await setDoc(doc(db, path, eventId), {
      userId: uid,
      metric,
      quantity: Math.min(1000, Math.max(0, quantity)),
      detail: clampStr(detail, 200),
      createdAt: serverTimestamp(),
    });
    const counterUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (metric === 'ai_generation' || metric === 'tech_review' || metric === 'live_coach_prompt') {
      counterUpdates.aiCallsUsed = increment(quantity);
    } else if (metric === 'mock_session') {
      counterUpdates.mockSessionsUsed = increment(quantity);
    } else if (metric === 'speech_minute') {
      counterUpdates.speechMinutesUsed = increment(quantity);
    }
    await updateDoc(doc(db, 'users', uid), counterUpdates);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listUsageEvents(uid: string): Promise<UsageEvent[]> {
  const path = `users/${uid}/usageEvents`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UsageEvent, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// Consent & Audit
export async function recordConsent(
  uid: string,
  purpose: ConsentRecord['purpose'],
  action: ConsentRecord['action'],
  clientContext = 'Web App'
): Promise<void> {
  const path = `users/${uid}/consentRecords`;
  try {
    await setDoc(doc(db, path, safeId('cns')), {
      userId: uid,
      purpose,
      policyVersion: POLICY_VERSION,
      action,
      clientContext: clampStr(clientContext, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listConsentRecords(uid: string): Promise<ConsentRecord[]> {
  const path = `users/${uid}/consentRecords`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConsentRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordAuditEvent(
  actorId: string,
  action: string,
  resourceType: string,
  resourceId = '',
  reason = ''
): Promise<void> {
  const path = 'auditEvents';
  try {
    await setDoc(doc(db, path, safeId('aud')), {
      actorId,
      action: clampStr(action, 80),
      resourceType: clampStr(resourceType, 60),
      resourceId: clampStr(resourceId, 128),
      reason: clampStr(reason, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// Resumes
export async function listResumes(uid: string): Promise<ResumeRecord[]> {
  const path = `users/${uid}/resumes`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResumeRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveResume(
  uid: string,
  data: Omit<ResumeRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/resumes`;
  const id = safeId('res');
  try {
    await setDoc(doc(db, path, id), {
      userId: uid,
      fileName: clampStr(data.fileName, 200),
      mimeType: data.mimeType,
      sizeBytes: Math.min(10485760, Math.max(0, data.sizeBytes)),
      fileHash: clampStr(data.fileHash, 128),
      scanStatus: data.scanStatus,
      version: data.version,
      isActive: data.isActive,
      confirmedByUser: data.confirmedByUser,
      rawText: clampStr(data.rawText, 25000),
      extractedSummary: clampStr(data.extractedSummary, 2000),
      extractedSkills: (data.extractedSkills || []).slice(0, 40).map((s) => clampStr(s, 60)),
      extractedHighlights: (data.extractedHighlights || []).slice(0, 20).map((s) => clampStr(s, 500)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateResumeConfirmation(
  uid: string,
  resumeId: string,
  updates: Partial<Pick<ResumeRecord, 'confirmedByUser' | 'isActive' | 'extractedSummary' | 'extractedSkills' | 'rawText'>>
): Promise<void> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.confirmedByUser !== undefined) clean.confirmedByUser = updates.confirmedByUser;
    if (updates.isActive !== undefined) clean.isActive = updates.isActive;
    if (updates.extractedSummary !== undefined) clean.extractedSummary = clampStr(updates.extractedSummary, 2000);
    if (updates.extractedSkills !== undefined) clean.extractedSkills = updates.extractedSkills.slice(0, 40).map((s) => clampStr(s, 60));
    if (updates.rawText !== undefined) clean.rawText = clampStr(updates.rawText, 25000);
    await updateDoc(doc(db, path), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteResume(uid: string, resumeId: string): Promise<void> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Job Targets & Immutable JD Versions
export async function listJobTargets(uid: string): Promise<JobTarget[]> {
  const path = `users/${uid}/jobTargets`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobTarget, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createJobTarget(
  uid: string,
  data: {
    company: string;
    role: string;
    seniority: JobTarget['seniority'];
    interviewDate?: string;
    jdText: string;
    sourceUrl?: string;
    linkedResumeId?: string;
  }
): Promise<string> {
  const id = safeId('tgt');
  const path = `users/${uid}/jobTargets/${id}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      company: clampStr(data.company, 120),
      role: clampStr(data.role, 120),
      seniority: data.seniority,
      status: 'active',
      interviewDate: clampStr(data.interviewDate, 32),
      activeJdVersion: 1,
      jdText: clampStr(data.jdText, 25000),
      linkedResumeId: clampStr(data.linkedResumeId, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, `${path}/jdVersions`, safeId('jdv')), {
      userId: uid,
      targetId: id,
      version: 1,
      sourceText: clampStr(data.jdText, 25000),
      sourceUrl: clampStr(data.sourceUrl, 500),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateJobTarget(
  uid: string,
  targetId: string,
  updates: Partial<Pick<JobTarget, 'company' | 'role' | 'seniority' | 'status' | 'interviewDate' | 'linkedResumeId'>>,
  newJdText?: string,
  currentVersion?: number
): Promise<void> {
  const path = `users/${uid}/jobTargets/${targetId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.company !== undefined) clean.company = clampStr(updates.company, 120);
    if (updates.role !== undefined) clean.role = clampStr(updates.role, 120);
    if (updates.seniority !== undefined) clean.seniority = updates.seniority;
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.interviewDate !== undefined) clean.interviewDate = clampStr(updates.interviewDate, 32);
    if (updates.linkedResumeId !== undefined) clean.linkedResumeId = clampStr(updates.linkedResumeId, 128);
    if (newJdText !== undefined && currentVersion !== undefined) {
      const nextVer = currentVersion + 1;
      clean.jdText = clampStr(newJdText, 25000);
      clean.activeJdVersion = nextVer;
      await setDoc(doc(db, `${path}/jdVersions`, safeId('jdv')), {
        userId: uid,
        targetId,
        version: nextVer,
        sourceText: clampStr(newJdText, 25000),
        sourceUrl: '',
        createdAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, path), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listJdVersions(uid: string, targetId: string): Promise<JobDescriptionVersion[]> {
  const path = `users/${uid}/jobTargets/${targetId}/jdVersions`;
  try {
    const q = query(collection(db, path), orderBy('version', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobDescriptionVersion, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteJobTarget(uid: string, targetId: string): Promise<void> {
  const path = `users/${uid}/jobTargets/${targetId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Prep Plans
export async function listPrepPlan(uid: string, targetId: string): Promise<PrepPlanItem[]> {
  const path = `users/${uid}/jobTargets/${targetId}/prepPlans`;
  try {
    const q = query(collection(db, path), orderBy('orderIndex', 'asc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PrepPlanItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function savePrepPlanItems(
  uid: string,
  targetId: string,
  items: Array<Omit<PrepPlanItem, 'id' | 'userId' | 'targetId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `users/${uid}/jobTargets/${targetId}/prepPlans`;
  try {
    const batch = writeBatch(db);
    items.slice(0, 20).forEach((item, idx) => {
      const ref = doc(db, path, safeId('pl'));
      batch.set(ref, {
        userId: uid,
        targetId,
        title: clampStr(item.title, 200),
        topicCluster: clampStr(item.topicCluster, 80),
        activityType: item.activityType,
        estimatedMinutes: Math.min(600, Math.max(1, Math.round(item.estimatedMinutes))),
        orderIndex: idx,
        rationale: clampStr(item.rationale, 1000),
        evidenceSource: item.evidenceSource,
        status: item.status || 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updatePrepPlanItem(
  uid: string,
  targetId: string,
  planId: string,
  updates: Partial<Pick<PrepPlanItem, 'title' | 'status' | 'orderIndex' | 'estimatedMinutes' | 'rationale'>>
): Promise<void> {
  const path = `users/${uid}/jobTargets/${targetId}/prepPlans/${planId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) clean.title = clampStr(updates.title, 200);
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.orderIndex !== undefined) clean.orderIndex = updates.orderIndex;
    if (updates.estimatedMinutes !== undefined) clean.estimatedMinutes = Math.min(600, Math.max(1, Math.round(updates.estimatedMinutes)));
    if (updates.rationale !== undefined) clean.rationale = clampStr(updates.rationale, 1000);
    await updateDoc(doc(db, path), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePrepPlanItem(uid: string, targetId: string, planId: string): Promise<void> {
  const path = `users/${uid}/jobTargets/${targetId}/prepPlans/${planId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Curated Question Bank (falls back to editorial seed in memory if DB empty and user is not admin)
export async function listPublishedQuestions(isAdmin = false): Promise<CuratedQuestion[]> {
  const path = 'questions';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) {
      return SEED_QUESTIONS.map((item) => ({ ...item }));
    }
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CuratedQuestion, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function seedCuratedQuestions(actorId: string): Promise<number> {
  const path = 'questions';
  try {
    const batch = writeBatch(db);
    SEED_QUESTIONS.forEach((item) => {
      batch.set(doc(db, path, item.id), {
        statement: clampStr(item.statement, 1200),
        category: item.category,
        role: clampStr(item.role, 80),
        company: clampStr(item.company, 80),
        seniority: item.seniority,
        competency: clampStr(item.competency, 80),
        difficulty: item.difficulty,
        provenance: item.provenance,
        status: item.status,
        version: item.version,
        exampleGuidance: clampStr(item.exampleGuidance, 2000),
        tags: (item.tags || []).slice(0, 8),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    await recordAuditEvent(actorId, 'seed_questions', 'questions', 'batch', `Seeded ${SEED_QUESTIONS.length} curated questions.`);
    return SEED_QUESTIONS.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCuratedQuestion(
  actorId: string,
  question: Omit<CuratedQuestion, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || safeId('q');
  const path = `questions/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, path), {
        statement: clampStr(question.statement, 1200),
        category: question.category,
        role: clampStr(question.role, 80),
        company: clampStr(question.company, 80),
        seniority: question.seniority,
        competency: clampStr(question.competency, 80),
        difficulty: question.difficulty,
        provenance: question.provenance,
        status: question.status,
        version: question.version,
        exampleGuidance: clampStr(question.exampleGuidance, 2000),
        tags: (question.tags || []).slice(0, 8),
        updatedAt: serverTimestamp(),
      });
      await recordAuditEvent(actorId, 'update_question', 'questions', id, `Updated status=${question.status} v${question.version}`);
    } else {
      await setDoc(doc(db, path), {
        statement: clampStr(question.statement, 1200),
        category: question.category,
        role: clampStr(question.role, 80),
        company: clampStr(question.company, 80),
        seniority: question.seniority,
        competency: clampStr(question.competency, 80),
        difficulty: question.difficulty,
        provenance: question.provenance,
        status: question.status,
        version: question.version,
        exampleGuidance: clampStr(question.exampleGuidance, 2000),
        tags: (question.tags || []).slice(0, 8),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditEvent(actorId, 'create_question', 'questions', id, `Created question (${question.provenance})`);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Saved & Custom Questions
export async function listSavedQuestions(uid: string): Promise<SavedQuestion[]> {
  const path = `users/${uid}/savedQuestions`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedQuestion, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveOrUpdateQuestionNote(
  uid: string,
  questionId: string,
  confidence: number,
  notes: string,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/savedQuestions/${questionId}`;
  try {
    if (existsAlready) {
      await updateDoc(doc(db, path), {
        confidence: Math.min(5, Math.max(1, Math.round(confidence))),
        notes: clampStr(notes, 2000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, path), {
        userId: uid,
        questionId,
        confidence: Math.min(5, Math.max(1, Math.round(confidence))),
        notes: clampStr(notes, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeSavedQuestion(uid: string, questionId: string): Promise<void> {
  const path = `users/${uid}/savedQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listCustomQuestions(uid: string): Promise<CustomQuestion[]> {
  const path = `users/${uid}/customQuestions`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomQuestion, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCustomQuestion(
  uid: string,
  data: Omit<CustomQuestion, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = safeId('cq');
  const path = `users/${uid}/customQuestions/${id}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      targetId: clampStr(data.targetId, 128),
      statement: clampStr(data.statement, 1200),
      category: data.category,
      difficulty: data.difficulty,
      notes: clampStr(data.notes, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCustomQuestion(uid: string, questionId: string): Promise<void> {
  const path = `users/${uid}/customQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Answer Cards
export async function listAnswerCards(uid: string): Promise<AnswerCard[]> {
  const path = `users/${uid}/answerCards`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnswerCard, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAnswerCard(
  uid: string,
  data: Omit<AnswerCard, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || safeId('ans');
  const path = `users/${uid}/answerCards/${id}`;
  try {
    const payload = {
      targetId: clampStr(data.targetId, 128),
      questionText: clampStr(data.questionText, 1200),
      framework: data.framework,
      section1: clampStr(data.section1, 2500),
      section2: clampStr(data.section2, 2500),
      section3: clampStr(data.section3, 2500),
      section4: clampStr(data.section4, 2500),
      sourceType: data.sourceType,
      confirmedTruthful: data.confirmedTruthful,
      confidence: data.confidence || 'medium',
      missingInformation: (data.missingInformation || []).slice(0, 10).map((s) => clampStr(s, 300)),
      unsupportedClaims: (data.unsupportedClaims || []).slice(0, 10).map((s) => clampStr(s, 300)),
      deliveryTips: (data.deliveryTips || []).slice(0, 10).map((s) => clampStr(s, 300)),
      updatedAt: serverTimestamp(),
    };
    if (existingId) {
      await updateDoc(doc(db, path), payload);
    } else {
      await setDoc(doc(db, path), { userId: uid, ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAnswerCard(uid: string, cardId: string): Promise<void> {
  const path = `users/${uid}/answerCards/${cardId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Sessions, Turns & Feedback
export async function listSessions(uid: string): Promise<PracticeSession[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PracticeSession, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSession(
  uid: string,
  data: Omit<PracticeSession, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = safeId('ses');
  const path = `users/${uid}/sessions/${id}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      targetId: clampStr(data.targetId, 128),
      title: clampStr(data.title, 160),
      mode: data.mode,
      interviewType: data.interviewType,
      difficulty: data.difficulty,
      persona: clampStr(data.persona, 80),
      language: clampStr(data.language || 'English', 32),
      status: data.status,
      targetQuestions: Math.min(20, Math.max(1, data.targetQuestions)),
      turnCount: 0,
      durationSeconds: 0,
      feedbackStatus: 'none',
      consentConfirmed: data.consentConfirmed,
      audioStorageEnabled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSession(
  uid: string,
  sessionId: string,
  updates: Partial<
    Pick<
      PracticeSession,
      'status' | 'turnCount' | 'durationSeconds' | 'feedbackStatus' | 'selfAssessmentNote' | 'selfAssessmentScore' | 'overallScore'
    >
  >
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.turnCount !== undefined) clean.turnCount = updates.turnCount;
    if (updates.durationSeconds !== undefined) clean.durationSeconds = Math.min(14400, Math.max(0, Math.round(updates.durationSeconds)));
    if (updates.feedbackStatus !== undefined) clean.feedbackStatus = updates.feedbackStatus;
    if (updates.selfAssessmentNote !== undefined) clean.selfAssessmentNote = clampStr(updates.selfAssessmentNote, 1500);
    if (updates.selfAssessmentScore !== undefined) clean.selfAssessmentScore = Math.min(5, Math.max(1, Math.round(updates.selfAssessmentScore)));
    if (updates.overallScore !== undefined) clean.overallScore = Math.min(100, Math.max(0, Math.round(updates.overallScore)));
    await updateDoc(doc(db, path), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    const turnsSnap = await getDocs(query(collection(db, `${path}/turns`), limit(100)));
    const fbSnap = await getDocs(query(collection(db, `${path}/feedback`), limit(10)));
    const batch = writeBatch(db);
    turnsSnap.docs.forEach((d) => batch.delete(d.ref));
    fbSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, path));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listSessionTurns(uid: string, sessionId: string): Promise<SessionTurn[]> {
  const path = `users/${uid}/sessions/${sessionId}/turns`;
  try {
    const q = query(collection(db, path), orderBy('sequence', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SessionTurn, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addSessionTurn(
  uid: string,
  sessionId: string,
  data: Omit<SessionTurn, 'id' | 'userId' | 'sessionId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = safeId('trn');
  const path = `users/${uid}/sessions/${sessionId}/turns/${id}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      sessionId,
      sequence: data.sequence,
      speaker: data.speaker,
      source: data.source,
      originalText: clampStr(data.originalText, 8000),
      isFollowUp: Boolean(data.isFollowUp),
      timestampMs: data.timestampMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function correctTurnTranscript(
  uid: string,
  sessionId: string,
  turnId: string,
  correctedText: string
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}/turns/${turnId}`;
  try {
    await updateDoc(doc(db, path), {
      correctedText: clampStr(correctedText, 8000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getSessionFeedback(uid: string, sessionId: string): Promise<FeedbackReport | null> {
  const path = `users/${uid}/sessions/${sessionId}/feedback`;
  try {
    const q = query(collection(db, path), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<FeedbackReport, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveFeedbackReport(
  uid: string,
  sessionId: string,
  report: Omit<FeedbackReport, 'id' | 'userId' | 'sessionId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = 'latest';
  const path = `users/${uid}/sessions/${sessionId}/feedback/${id}`;
  try {
    await setDoc(doc(db, path), {
      userId: uid,
      sessionId,
      overallScore: report.overallScore,
      rubricScores: report.rubricScores.slice(0, 10),
      strengths: report.strengths.slice(0, 8),
      gaps: report.gaps.slice(0, 8),
      deterministicChecks: (report.deterministicChecks || []).slice(0, 8),
      suggestedRewrite: clampStr(report.suggestedRewrite, 3000),
      nextExercise: clampStr(report.nextExercise, 1000),
      userSelfReflection: clampStr(report.userSelfReflection, 1500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateFeedbackReflection(
  uid: string,
  sessionId: string,
  reportId: string,
  reflection: string
): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}/feedback/${reportId}`;
  try {
    await updateDoc(doc(db, path), {
      userSelfReflection: clampStr(reflection, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Privacy Deletion & Support Tickets
export async function listDeletionRequests(uid: string): Promise<DeletionRequest[]> {
  const path = `users/${uid}/deletionRequests`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeletionRequest, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createDeletionRequest(
  uid: string,
  scope: DeletionRequest['scope'],
  reason: string
): Promise<void> {
  const path = `users/${uid}/deletionRequests`;
  const id = safeId('del');
  try {
    await setDoc(doc(db, path, id), {
      userId: uid,
      scope,
      status: 'requested',
      reason: clampStr(reason, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordAuditEvent(uid, 'privacy_deletion_requested', 'users', uid, scope);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteAllUserTranscripts(uid: string): Promise<number> {
  const sessions = await listSessions(uid);
  for (const s of sessions) {
    await deleteSession(uid, s.id);
  }
  await recordAuditEvent(uid, 'transcripts_deleted', 'sessions', uid, `Deleted ${sessions.length} session(s).`);
  return sessions.length;
}

export async function listSupportTickets(uid: string): Promise<SupportTicket[]> {
  const path = `users/${uid}/supportTickets`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSupportTicket(
  uid: string,
  data: Pick<SupportTicket, 'category' | 'subject' | 'message'>
): Promise<void> {
  const path = `users/${uid}/supportTickets`;
  const id = safeId('sup');
  try {
    await setDoc(doc(db, path, id), {
      userId: uid,
      category: data.category,
      subject: clampStr(data.subject, 140),
      message: clampStr(data.message, 2000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// Feature Flags & Admin queries
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  liveCoachingEnabled: true,
  audioCaptureEnabled: true,
  aiGenerationEnabled: true,
  codingSandboxEnabled: true,
};

export async function getFeatureFlags(): Promise<FeatureFlags> {
  const path = 'config/featureFlags';
  try {
    const snap = await getDoc(doc(db, 'config', 'featureFlags'));
    if (!snap.exists()) return DEFAULT_FEATURE_FLAGS;
    return snap.data() as FeatureFlags;
  } catch {
    return DEFAULT_FEATURE_FLAGS;
  }
}

export async function saveFeatureFlags(adminUid: string, flags: FeatureFlags): Promise<void> {
  const path = 'config/featureFlags';
  try {
    const ref = doc(db, 'config', 'featureFlags');
    const snap = await getDoc(ref);
    const payload = {
      liveCoachingEnabled: flags.liveCoachingEnabled,
      audioCaptureEnabled: flags.audioCaptureEnabled,
      aiGenerationEnabled: flags.aiGenerationEnabled,
      codingSandboxEnabled: flags.codingSandboxEnabled,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
    await recordAuditEvent(adminUid, 'update_feature_flags', 'config', 'featureFlags', JSON.stringify({
      liveCoachingEnabled: flags.liveCoachingEnabled,
      audioCaptureEnabled: flags.audioCaptureEnabled,
      aiGenerationEnabled: flags.aiGenerationEnabled,
      codingSandboxEnabled: flags.codingSandboxEnabled,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listAuditEventsAdmin(): Promise<AuditEvent[]> {
  const path = 'auditEvents';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEvent, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
