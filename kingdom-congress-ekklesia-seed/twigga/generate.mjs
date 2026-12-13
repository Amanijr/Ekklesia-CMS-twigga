#!/usr/bin/env node
/**
 * Refine the Kingdom Congress demo seed into Twigga document writes.
 * Hashes the local test PIN. Never writes plaintext PINs into documents.
 */
import { createHash, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scryptAsync = promisify(scrypt);
const here = dirname(fileURLToPath(import.meta.url));
const source = JSON.parse(
  readFileSync(join(here, '..', 'kingdom-congress-seed.json'), 'utf8'),
);

const NOW = '2026-12-10T10:00:00.000Z';
const TEST_PIN = '123456';

function idFor(key) {
  const h = createHash('sha256').update(`kingdom-congress-demo:${key}`).digest('hex');
  const variant = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-7${h.slice(13, 16)}-${variant}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

async function hashPin(pin) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(pin, salt, 32);
  return `twigga-scrypt$${salt}$${derived.toString('hex')}`;
}

const CHURCH_ID = idFor('church');
const churchPath = (collection) => `churches/${CHURCH_ID}/${collection}`;

const audit = (createdBy = null) => ({
  createdAt: NOW,
  updatedAt: NOW,
  createdBy,
  updatedBy: createdBy,
  deletedAt: null,
});

const docs = [];
function put(collectionPath, documentId, fields) {
  docs.push({ collectionPath, documentId, fields });
}

const ROLE_PERMS = {
  church_administrator: [
    'people:read', 'people:create', 'people:update', 'households:read', 'households:write',
    'memberships:read', 'memberships:create', 'memberships:update_status', 'memberships:approve',
    'units:read', 'units:write', 'programmes:write', 'positions:write', 'appointments:write',
    'participations:read', 'participations:request', 'participations:approve',
    'events:read', 'events:write', 'events:register', 'attendance:read', 'attendance:record',
    'attendance:stats_leadership', 'attendance:absence_notice', 'attendance:check_in_self',
    'attendance:correct_request', 'attendance:correct_resolve', 'templates:write',
    'announcements:write', 'announcements:publish', 'pastoral_content:read', 'pastoral_content:write',
    'pastoral_content:upload', 'pastoral_content:publish', 'pastoral_content:approve',
    'pastoral_content:schedule', 'pastoral_media:manage', 'pastoral_content:moderate',
    'pastoral_analytics:read', 'member_posts:moderate', 'preferences:self', 'messages:send',
    'messages:bulk_send', 'projects:read', 'projects:write', 'projects:assign', 'projects:interest',
    'directory:read', 'media:upload', 'audit:read', 'church:read', 'church:update', 'roles:read',
    'roles:assign', 'exports:run', 'imports:run', 'offerings:read', 'offerings:write', 'offerings:verify',
    'funds:read', 'funds:write', 'accounts:read', 'accounts:write', 'periods:write',
    'pledges:read', 'pledges:write', 'pledges:follow_up',
    'journals:read', 'journals:draft', 'journals:post', 'journals:reverse',
    'disbursements:request', 'disbursements:pay', 'disbursements:approve',
    'finance_reports:read', 'budgets:read', 'budgets:write', 'budgets:approve',
    'transfers:write', 'reconciliations:write',
    'partnerships:confidential_read', 'partnerships:write', 'partnerships:approve',
    'partnerships:payment_record', 'partnerships:payment_verify', 'partnerships:aggregate_read',
  ],
  senior_pastor: [
    'church:read', 'church:update', 'people:read', 'people:create', 'people:update',
    'people:read_restricted', 'households:read', 'households:write', 'memberships:read',
    'memberships:create', 'memberships:update_status', 'memberships:approve', 'units:read',
    'units:write', 'appointments:write', 'events:read', 'events:write', 'attendance:read',
    'attendance:record', 'attendance:stats_leadership', 'projects:read', 'projects:write',
    'offerings:read', 'offerings:verify', 'disbursements:approve', 'finance_reports:read',
    'messages:send', 'messages:bulk_send', 'announcements:write', 'announcements:publish',
    'pastoral_content:read', 'pastoral_content:write', 'pastoral_content:upload',
    'pastoral_content:publish', 'pastoral_content:approve', 'pastoral_content:schedule',
    'pastoral_media:manage', 'pastoral_content:moderate', 'pastoral_analytics:read',
    'member_posts:moderate', 'directory:read', 'roles:read', 'roles:assign', 'audit:read',
  ],
  pastoral_leadership: [
    'church:read', 'people:read', 'people:create', 'people:update', 'people:read_restricted',
    'households:read', 'households:write', 'memberships:read', 'memberships:approve', 'units:read',
    'events:read', 'events:write', 'attendance:read', 'attendance:record',
    'attendance:stats_leadership', 'projects:read', 'disbursements:approve', 'finance_reports:read',
    'announcements:write', 'announcements:publish', 'pastoral_content:read', 'pastoral_content:write',
    'pastoral_content:upload', 'pastoral_content:publish', 'pastoral_content:approve',
    'pastoral_content:schedule', 'pastoral_media:manage', 'pastoral_content:moderate',
    'pastoral_analytics:read', 'member_posts:moderate', 'directory:read', 'roles:read',
  ],
  member: [
    'church:read', 'preferences:self', 'directory:read', 'units:read', 'participations:request',
    'events:read', 'events:register', 'attendance:read', 'attendance:check_in_self',
    'attendance:absence_notice', 'attendance:correct_request', 'projects:read', 'projects:interest',
    'pledges:read',
  ],
  finance_officer: [
    'funds:read', 'funds:write', 'accounts:read', 'accounts:write', 'periods:write',
    'offerings:read', 'offerings:write', 'pledges:read', 'pledges:write', 'pledges:follow_up',
    'journals:read', 'journals:draft', 'journals:post', 'disbursements:request', 'disbursements:pay',
    'finance_reports:read', 'budgets:read', 'budgets:write', 'transfers:write',
    'reconciliations:write', 'projects:read', 'projects:write', 'church:read', 'people:read',
    'audit:read',
  ],
  chief_financial_steward: [
    'church:read', 'people:read', 'people:read_restricted', 'funds:read', 'funds:write',
    'accounts:read', 'accounts:write', 'offerings:read', 'offerings:verify', 'journals:read',
    'journals:reverse', 'disbursements:approve', 'finance_reports:read', 'budgets:read',
    'budgets:approve', 'transfers:write', 'reconciliations:write', 'projects:read', 'projects:write',
    'partnerships:confidential_read', 'partnerships:write', 'partnerships:approve',
    'partnerships:payment_record', 'partnerships:payment_verify', 'partnerships:aggregate_read',
    'audit:read',
  ],
  ministry_leader: [
    'church:read', 'people:read', 'people:create', 'people:update', 'units:read',
    'participations:read', 'participations:approve', 'events:read', 'events:write',
    'attendance:read', 'attendance:record', 'attendance:stats_leadership', 'projects:read',
    'projects:write', 'budgets:read', 'partnerships:aggregate_read', 'announcements:write',
    'announcements:publish', 'pastoral_content:read', 'pastoral_content:write',
    'pastoral_content:upload', 'directory:read', 'preferences:self',
  ],
  department_head: [
    'church:read', 'people:read', 'units:read', 'events:read', 'events:write', 'attendance:read',
    'attendance:record', 'projects:read', 'budgets:read', 'directory:read', 'preferences:self',
  ],
  registrar: [
    'church:read', 'people:read', 'people:create', 'people:update', 'households:read',
    'households:write', 'memberships:read', 'memberships:create', 'memberships:approve',
    'memberships:update_status', 'directory:read', 'imports:run', 'preferences:self',
  ],
  event_recorder: [
    'church:read', 'events:read', 'attendance:read', 'attendance:record', 'preferences:self',
  ],
  announcer: [
    'church:read', 'announcements:write', 'announcements:publish', 'pastoral_content:read',
    'pastoral_content:write', 'pastoral_content:upload', 'pastoral_content:publish',
    'pastoral_content:schedule', 'pastoral_media:manage', 'messages:send', 'messages:bulk_send',
    'templates:write', 'preferences:self', 'media:upload',
  ],
  auditor: [
    'church:read', 'people:read', 'people:read_restricted', 'finance_reports:read', 'journals:read',
    'funds:read', 'accounts:read', 'audit:read', 'roles:read', 'preferences:self',
  ],
};

const ROLE_NAMES = {
  church_administrator: 'Church Administrator',
  senior_pastor: 'Senior Pastor',
  pastoral_leadership: 'Pastoral Leadership',
  member: 'Member',
  finance_officer: 'Finance Officer',
  chief_financial_steward: 'Chief Financial Steward',
  ministry_leader: 'Ministry Leader',
  department_head: 'Department Head',
  registrar: 'Membership Officer',
  event_recorder: 'Events Coordinator',
  announcer: 'Communications Officer',
  auditor: 'Auditor / Reviewer',
};

const ROLE_MAP = {
  ORG_OWNER: { role: 'church_administrator', scope: 'church' },
  EXECUTIVE_DIRECTOR: { role: 'senior_pastor', scope: 'church' },
  COUNCIL_MEMBER: { role: 'pastoral_leadership', scope: 'church' },
  DISTRICT_REP: { role: 'department_head', scope: 'organisational_unit' },
  DEPARTMENT_LEAD: { role: 'ministry_leader', scope: 'organisational_unit' },
  CONTENT_EDITOR: { role: 'announcer', scope: 'church' },
  MEMBER: { role: 'member', scope: 'self' },
};

function tzPhone(index) {
  const n = String(index).padStart(3, '0');
  return `+255700010${n}`;
}

const users = source.users.map((user, i) => {
  const seq = String(i + 1).padStart(3, '0');
  return {
    ...user,
    userAccountId: idFor(`account:${user.user_code}`),
    personId: idFor(`person:${user.user_code}`),
    organisationUserId: idFor(`orguser:${user.user_code}`),
    membershipId: idFor(`membership:${user.user_code}`),
    phoneE164: tzPhone(i + 1),
    sourcePhone: user.phone,
    email: user.email,
    seq,
  };
});
const byCode = new Map(users.map((u) => [u.user_code, u]));
const actorId = byCode.get('KC-0001').userAccountId;

const roleIds = {};
for (const code of Object.keys(ROLE_PERMS)) {
  roleIds[code] = idFor(`role:${code}`);
}

const accounts = [];

for (const user of users) {
  const privileged = user.role_codes.some((code) => code !== 'MEMBER' && code !== 'GUEST');
  const passwordHash = await hashPin(TEST_PIN);
  put('identity/user_accounts', user.userAccountId, {
    id: user.userAccountId,
    email: user.email,
    phoneE164: user.phoneE164,
    status: 'active',
    preferredLocale: 'en',
    twoFactorEnabled: privileged,
    ...audit(actorId),
  });
  put('identity/credentials', user.userAccountId, {
    id: user.userAccountId,
    userAccountId: user.userAccountId,
    passwordHash,
    twoFactorEnabled: privileged,
    displayName: user.display_name,
    email: user.email,
    phoneE164: user.phoneE164,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  });
  accounts.push({
    userCode: user.user_code,
    displayName: user.display_name,
    email: user.email,
    phoneE164: user.phoneE164,
    sourcePhone: user.sourcePhone,
    sourceRoles: user.role_codes,
    mappedRole: ROLE_MAP[user.role_codes[0]]?.role ?? 'member',
    twoFactorEnabled: privileged,
    login: privileged ? 'email or phone + PIN, then MFA OTP' : 'email or phone + PIN',
  });
}

put(churchPath('church_profile'), 'self', {
  id: CHURCH_ID,
  churchId: CHURCH_ID,
  name: source.organization.name,
  shortName: 'Kingdom Congress',
  displayName: source.organization.display_name,
  slug: source.organization.slug,
  timezone: 'Africa/Dar_es_Salaam',
  defaultLocale: 'en',
  lifecycleStatus: 'active',
  ...audit(actorId),
});

put(churchPath('church_settings'), 'self', {
  id: CHURCH_ID,
  churchId: CHURCH_ID,
  settings: {
    branding: {
      productName: 'Kingdom Congress',
      primaryColor: source.organization.branding.primary_color,
      secondaryColor: source.organization.branding.secondary_color,
      accentColor: source.organization.branding.accent_color,
      logoMediaId: null,
      coverMediaId: null,
    },
    identity: {
      description: source.organization.description,
      category: 'christian_leadership_network',
      vision: source.organization.vision,
      mission: source.organization.mission,
      motto: source.organization.tagline,
    },
    contact: {
      primaryContactName: 'Daniel Whitaker',
      email: byCode.get('KC-0001').email,
      phone: byCode.get('KC-0001').phoneE164,
    },
    location: {
      country: source.organization.country,
      city: 'Chicago',
      region: 'Illinois',
    },
    presence: {
      website: source.organization.website,
    },
    terminology: {
      organisationalUnitSingular: 'Department',
      organisationalUnitPlural: 'Departments',
      membershipLabel: 'Participant',
    },
    modules: {
      people: true,
      membership: true,
      organisation: true,
      events: true,
      attendance: true,
      finance: false,
      messaging: true,
      governance: true,
      pastoral: true,
    },
    serviceSchedules: [
      {
        id: 'weekly-prayer',
        name: 'Weekly Prayer Gathering',
        dayOfWeek: 'wednesday',
        startTime: '18:30',
        endTime: '20:00',
        location: 'Central Coordination Office',
      },
    ],
  },
  ...audit(actorId),
});

put('church_index', CHURCH_ID, {
  id: CHURCH_ID,
  churchId: CHURCH_ID,
  name: source.organization.name,
  slug: source.organization.slug,
  timezone: 'Africa/Dar_es_Salaam',
  defaultLocale: 'en',
  lifecycleStatus: 'active',
  createdAt: NOW,
  updatedAt: NOW,
  deletedAt: null,
});

put('church_slug_index', source.organization.slug, {
  id: source.organization.slug,
  slug: source.organization.slug,
  churchId: CHURCH_ID,
  deletedAt: null,
  updatedAt: NOW,
});

for (const code of Object.keys(ROLE_PERMS)) {
  const roleId = roleIds[code];
  put(churchPath('roles'), roleId, {
    id: roleId,
    churchId: CHURCH_ID,
    code,
    name: ROLE_NAMES[code],
    permissionCodes: [...ROLE_PERMS[code]].sort(),
    ...audit(actorId),
  });
  put('role_index', roleId, {
    id: roleId,
    churchId: CHURCH_ID,
    deletedAt: null,
    updatedAt: NOW,
  });
}

const unitIds = {};
for (const location of source.locations) {
  unitIds[location.code] = idFor(`unit:${location.code}`);
}
for (const department of source.departments) {
  unitIds[department.code] = idFor(`unit:${department.code}`);
}

for (const location of source.locations) {
  put(churchPath('organisational_units'), unitIds[location.code], {
    id: unitIds[location.code],
    churchId: CHURCH_ID,
    parentId: location.parent_code ? unitIds[location.parent_code] : null,
    code: location.code,
    kind: 'branch',
    name: location.name,
    description: location.description ?? `${location.name} coordination branch`,
    status: 'active',
    metadata: { sourceType: location.type },
    ...audit(actorId),
  });
}

for (const department of source.departments) {
  put(churchPath('organisational_units'), unitIds[department.code], {
    id: unitIds[department.code],
    churchId: CHURCH_ID,
    parentId: unitIds.HQ,
    code: department.code,
    kind: department.code === 'PRAYER' || department.code === 'TEACHING' ? 'ministry' : 'department',
    name: department.name,
    description: department.description,
    status: 'active',
    metadata: { visibility: department.visibility },
    ...audit(actorId),
  });
}

for (const [namespace, nextValue] of [
  ['org', 20],
  ['min', 10],
  ['pos', 10],
  ['member', 20],
]) {
  put(churchPath('code_sequences'), namespace, {
    churchId: CHURCH_ID,
    namespace,
    nextValue,
    updatedAt: NOW,
  });
}

for (const user of users) {
  put(churchPath('people'), user.personId, {
    id: user.personId,
    churchId: CHURCH_ID,
    displayName: user.display_name,
    fullName: `${user.first_name} ${user.last_name}`,
    dateOfBirth: null,
    gender: null,
    preferredLocale: 'en',
    directoryOptIn: true,
    photoMediaId: null,
    contacts: [
      {
        id: idFor(`contact:email:${user.user_code}`),
        channel: 'email',
        value: user.email,
        isPrimary: true,
        ...audit(actorId),
      },
      {
        id: idFor(`contact:phone:${user.user_code}`),
        channel: 'phone',
        value: user.phoneE164,
        isPrimary: true,
        ...audit(actorId),
      },
    ],
    ...audit(actorId),
  });

  put(churchPath('organisation_users'), user.organisationUserId, {
    id: user.organisationUserId,
    churchId: CHURCH_ID,
    userAccountId: user.userAccountId,
    personId: user.personId,
    status: 'active',
    email: user.email,
    phoneE164: user.phoneE164,
    onboardingCompletedAt: NOW,
    ...audit(actorId),
  });

  put(churchPath('memberships'), user.membershipId, {
    id: user.membershipId,
    churchId: CHURCH_ID,
    personId: user.personId,
    householdId: null,
    membershipType: 'individual',
    status: 'active',
    effectiveFrom: '2026-01-15',
    effectiveTo: null,
    memberCode: user.user_code,
    displayName: user.display_name,
    history: [
      {
        id: idFor(`membership-history:${user.user_code}`),
        membershipId: user.membershipId,
        fromStatus: null,
        toStatus: 'active',
        changedByUserId: actorId,
        effectiveAt: '2026-01-15T00:00:00.000Z',
        reason: 'seed',
      },
    ],
    ...audit(actorId),
  });

  put(churchPath('communication_preferences'), user.personId, {
    id: user.personId,
    churchId: CHURCH_ID,
    personId: user.personId,
    smsOptIn: true,
    whatsappOptIn: true,
    emailOptIn: true,
    inAppOptIn: true,
    ...audit(actorId),
  });

  const mapped = ROLE_MAP[user.role_codes[0]];
  const unitForScope =
    mapped.scope === 'organisational_unit'
      ? unitIds[user.department_codes[0] ?? user.location_code]
      : null;
  const assignmentId = idFor(`assignment:${user.user_code}`);
  put(churchPath('role_assignments'), assignmentId, {
    id: assignmentId,
    churchId: CHURCH_ID,
    userAccountId: user.userAccountId,
    roleId: roleIds[mapped.role],
    scopeType: mapped.scope,
    organisationalUnitId: unitForScope,
    sourceAppointmentId: null,
    effectiveFrom: '2026-01-15T00:00:00.000Z',
    effectiveTo: null,
    ...audit(actorId),
  });

  // Every signed-in participant also holds the member portal role.
  if (mapped.role !== 'member') {
    const memberAssignmentId = idFor(`assignment:member:${user.user_code}`);
    put(churchPath('role_assignments'), memberAssignmentId, {
      id: memberAssignmentId,
      churchId: CHURCH_ID,
      userAccountId: user.userAccountId,
      roleId: roleIds.member,
      scopeType: 'self',
      organisationalUnitId: null,
      sourceAppointmentId: null,
      effectiveFrom: '2026-01-15T00:00:00.000Z',
      effectiveTo: null,
      ...audit(actorId),
    });
  }

  const units = new Set([user.location_code, ...user.department_codes]);
  for (const code of units) {
    if (!unitIds[code]) continue;
    const participationId = idFor(`participation:${user.user_code}:${code}`);
    put(churchPath('participations'), participationId, {
      id: participationId,
      churchId: CHURCH_ID,
      organisationalUnitId: unitIds[code],
      personId: user.personId,
      roleInUnit: user.department_codes.includes(code) ? 'member' : 'participant',
      effectiveFrom: '2026-01-15',
      effectiveTo: null,
      status: 'active',
      history: [
        {
          id: idFor(`participation-history:${user.user_code}:${code}`),
          fromStatus: null,
          toStatus: 'active',
          changedByUserId: actorId,
          effectiveAt: '2026-01-15T00:00:00.000Z',
        },
      ],
      ...audit(actorId),
    });
  }
}

const financeUser = {
  userAccountId: idFor('account:KC-FIN'),
  personId: idFor('person:KC-FIN'),
  organisationUserId: idFor('orguser:KC-FIN'),
  membershipId: idFor('membership:KC-FIN'),
  email: 'finance.officer@example.test',
  phoneE164: '+255700010017',
  displayName: 'Ruth Adeyemi',
};
put('identity/user_accounts', financeUser.userAccountId, {
  id: financeUser.userAccountId,
  email: financeUser.email,
  phoneE164: financeUser.phoneE164,
  status: 'active',
  preferredLocale: 'en',
  twoFactorEnabled: true,
  ...audit(actorId),
});
put('identity/credentials', financeUser.userAccountId, {
  id: financeUser.userAccountId,
  userAccountId: financeUser.userAccountId,
  passwordHash: await hashPin(TEST_PIN),
  twoFactorEnabled: true,
  displayName: financeUser.displayName,
  email: financeUser.email,
  phoneE164: financeUser.phoneE164,
  createdAt: NOW,
  updatedAt: NOW,
  deletedAt: null,
});
put(churchPath('people'), financeUser.personId, {
  id: financeUser.personId,
  churchId: CHURCH_ID,
  displayName: financeUser.displayName,
  fullName: financeUser.displayName,
  dateOfBirth: null,
  gender: null,
  preferredLocale: 'en',
  directoryOptIn: false,
  photoMediaId: null,
  contacts: [
    {
      id: idFor('contact:email:KC-FIN'),
      channel: 'email',
      value: financeUser.email,
      isPrimary: true,
      ...audit(actorId),
    },
    {
      id: idFor('contact:phone:KC-FIN'),
      channel: 'phone',
      value: financeUser.phoneE164,
      isPrimary: true,
      ...audit(actorId),
    },
  ],
  ...audit(actorId),
});
put(churchPath('organisation_users'), financeUser.organisationUserId, {
  id: financeUser.organisationUserId,
  churchId: CHURCH_ID,
  userAccountId: financeUser.userAccountId,
  personId: financeUser.personId,
  status: 'active',
  email: financeUser.email,
  phoneE164: financeUser.phoneE164,
  onboardingCompletedAt: NOW,
  ...audit(actorId),
});
put(churchPath('memberships'), financeUser.membershipId, {
  id: financeUser.membershipId,
  churchId: CHURCH_ID,
  personId: financeUser.personId,
  householdId: null,
  membershipType: 'individual',
  status: 'active',
  effectiveFrom: '2026-01-15',
  effectiveTo: null,
  memberCode: 'KC-FIN',
  displayName: financeUser.displayName,
  history: [],
  ...audit(actorId),
});
put(churchPath('role_assignments'), idFor('assignment:KC-FIN'), {
  id: idFor('assignment:KC-FIN'),
  churchId: CHURCH_ID,
  userAccountId: financeUser.userAccountId,
  roleId: roleIds.finance_officer,
  scopeType: 'church',
  organisationalUnitId: null,
  sourceAppointmentId: null,
  effectiveFrom: '2026-01-15T00:00:00.000Z',
  effectiveTo: null,
  ...audit(actorId),
});
accounts.push({
  userCode: 'KC-FIN',
  displayName: financeUser.displayName,
  email: financeUser.email,
  phoneE164: financeUser.phoneE164,
  sourceRoles: [],
  mappedRole: 'finance_officer',
  twoFactorEnabled: true,
  login: 'email or phone + PIN, then MFA OTP',
});

const householdId = idFor('household:ward-parker');
put(churchPath('households'), householdId, {
  id: householdId,
  churchId: CHURCH_ID,
  label: 'Ward household',
  sharedAddress: null,
  emergencyContactName: 'Isaac Ward',
  emergencyContactPhone: byCode.get('KC-0013').phoneE164,
  members: [
    {
      id: idFor('household-member:KC-0013'),
      personId: byCode.get('KC-0013').personId,
      relationship: 'head',
      isPrimaryContact: true,
      ...audit(actorId),
    },
    {
      id: idFor('household-member:KC-0014'),
      personId: byCode.get('KC-0014').personId,
      relationship: 'spouse',
      isPrimaryContact: false,
      ...audit(actorId),
    },
  ],
  children: [
    {
      id: idFor('household-child:ward-1'),
      name: 'Eden Ward',
      age: 9,
      ...audit(actorId),
    },
  ],
  ...audit(actorId),
});

const positions = [
  { code: 'POS-OWNER', title: 'Organization Owner', unit: 'LEADERSHIP', person: 'KC-0001', occupancy: 'single' },
  { code: 'POS-EXEC', title: 'Executive Director', unit: 'LEADERSHIP', person: 'KC-0002', occupancy: 'single' },
  { code: 'POS-COUNCIL', title: 'Council Member', unit: 'LEADERSHIP', person: null, occupancy: 'multiple' },
  { code: 'POS-PRAYER', title: 'Prayer Department Lead', unit: 'PRAYER', person: 'KC-0009', occupancy: 'single' },
  { code: 'POS-TEACH', title: 'Teaching Department Lead', unit: 'TEACHING', person: 'KC-0010', occupancy: 'single' },
  { code: 'POS-PUB', title: 'Publications Lead', unit: 'PUBLICATIONS', person: 'KC-0011', occupancy: 'single' },
];
const positionIds = {};
for (const position of positions) {
  positionIds[position.code] = idFor(`position:${position.code}`);
  put(churchPath('positions'), positionIds[position.code], {
    id: positionIds[position.code],
    churchId: CHURCH_ID,
    code: position.code,
    title: position.title,
    description: position.title,
    organisationalUnitId: unitIds[position.unit],
    reportsToPositionId: position.code === 'POS-OWNER' ? null : positionIds['POS-OWNER'] ?? null,
    status: 'active',
    occupancyPolicy: position.occupancy,
    ...audit(actorId),
  });
}
positionIds['POS-OWNER'] = idFor('position:POS-OWNER');

const appointments = [
  ['POS-OWNER', 'KC-0001'],
  ['POS-EXEC', 'KC-0002'],
  ['POS-COUNCIL', 'KC-0003'],
  ['POS-COUNCIL', 'KC-0004'],
  ['POS-PRAYER', 'KC-0009'],
  ['POS-TEACH', 'KC-0010'],
  ['POS-PUB', 'KC-0011'],
];
for (const [positionCode, userCode] of appointments) {
  const appointmentId = idFor(`appointment:${positionCode}:${userCode}`);
  const person = byCode.get(userCode);
  put(churchPath('appointments'), appointmentId, {
    id: appointmentId,
    churchId: CHURCH_ID,
    positionId: idFor(`position:${positionCode}`),
    personId: person.personId,
    organisationalUnitId: unitIds[positions.find((p) => p.code === positionCode).unit],
    appointmentKind: 'substantive',
    notes: null,
    appointedByUserId: actorId,
    effectiveFrom: '2026-01-15',
    effectiveTo: null,
    status: 'active',
    history: [
      {
        id: idFor(`appointment-history:${positionCode}:${userCode}`),
        appointmentId,
        changeType: 'appointed',
        changedByUserId: actorId,
        changedAt: NOW,
        reason: null,
      },
    ],
    ...audit(actorId),
  });
}

const programmeId = idFor('programme:congress');
put(churchPath('programmes'), programmeId, {
  id: programmeId,
  churchId: CHURCH_ID,
  ministryUnitId: unitIds.CONGRESS,
  name: 'Congress Gatherings Programme',
  status: 'active',
  ...audit(actorId),
});

const eventTypeIds = {
  sunday_service: idFor('event-type:sunday_service'),
  midweek_service: idFor('event-type:midweek_service'),
  special_event: idFor('event-type:special_event'),
  ministry_meeting: idFor('event-type:ministry_meeting'),
};
for (const [code, name] of [
  ['sunday_service', 'Sunday Service'],
  ['midweek_service', 'Midweek Service'],
  ['special_event', 'Special Event'],
  ['ministry_meeting', 'Ministry Meeting'],
]) {
  put(churchPath('event_types'), eventTypeIds[code], {
    id: eventTypeIds[code],
    churchId: CHURCH_ID,
    code,
    name,
    ...audit(actorId),
  });
}

const eventIds = {};
const registrationsByEvent = new Map();
for (const registration of source.event_registrations) {
  const list = registrationsByEvent.get(registration.event_code) ?? [];
  list.push(registration);
  registrationsByEvent.set(registration.event_code, list);
}
for (const event of source.events) {
  const eventId = idFor(`event:${event.event_code}`);
  eventIds[event.event_code] = eventId;
  const startsAt = new Date(event.start_at).toISOString();
  const endsAt = new Date(event.end_at).toISOString();
  const unit = source.locations.find((l) => l.code === event.location_code);
  put(churchPath('events'), eventId, {
    id: eventId,
    churchId: CHURCH_ID,
    eventTypeId: eventTypeIds.special_event,
    organisationalUnitId: unitIds[event.location_code] ?? null,
    title: event.title,
    description: event.description,
    location: unit?.name ?? event.location_code,
    serviceDate: startsAt.slice(0, 10),
    startsAt,
    endsAt,
    status: 'scheduled',
    posterMediaId: null,
    registrations: (registrationsByEvent.get(event.event_code) ?? []).map((registration) => ({
      id: idFor(`registration:${registration.registration_code}`),
      personId: byCode.get(registration.user_code).personId,
      status: 'registered',
      ...audit(byCode.get(registration.user_code).userAccountId),
    })),
    ...audit(actorId),
  });
}

const mediaIds = {};
for (const document of source.documents) {
  const mediaId = idFor(`media:${document.document_code}`);
  mediaIds[document.document_code] = mediaId;
  const owner = byCode.get(document.owner_user_code);
  put(churchPath('media_assets'), mediaId, {
    id: mediaId,
    churchId: CHURCH_ID,
    storageKey: document.storage_key,
    contentType: 'application/pdf',
    byteSize: null,
    kind: 'document',
    originalFileName: document.file_name,
    contentSha256: null,
    widthPx: null,
    heightPx: null,
    durationSeconds: null,
    processingStatus: 'ready',
    metadata: {
      title: document.title,
      documentType: document.document_type,
      description: document.description,
      status: document.status,
      visibility: document.visibility,
      version: document.version,
      placeholder: true,
    },
    ...audit(owner.userAccountId),
  });
}

const contentTypeMap = {
  devotional: 'devotional',
  daily_verse: 'bible_verse',
  prayer_guide: 'prayer_resource',
};
for (const item of source.pastoral_content) {
  const contentId = idFor(`pastoral:${item.content_code}`);
  const author = byCode.get(item.author_user_code);
  put(churchPath('pastoral_contents'), contentId, {
    id: contentId,
    churchId: CHURCH_ID,
    contentType: contentTypeMap[item.content_type],
    title: item.title,
    summary: item.summary,
    body: item.body,
    bodyFormat: 'plain',
    scriptureReferences: [item.scripture_reference],
    reflectionQuestions: [],
    prayerPoints: [],
    verseText: item.content_type === 'daily_verse' ? item.body : null,
    bibleTranslation: null,
    speakerName: author.display_name,
    sermonDate: null,
    authorLabel: author.display_name,
    estimatedReadMinutes: 3,
    durationSeconds: null,
    coverMediaId: null,
    textBackgroundId: null,
    categoryId: null,
    seriesId: null,
    organisationalUnitId: null,
    authoringUnitId: unitIds.TEACHING,
    eventId: null,
    venueId: null,
    editedAt: null,
    shareEnabled: false,
    primaryLanguage: 'en',
    sourceKind: 'native',
    status: 'published',
    showInHome: true,
    showInSpiritualGrowth: true,
    reactionsEnabled: true,
    commentsEnabled: item.comments_enabled,
    repliesEnabled: item.comments_enabled,
    scheduledPublishAt: null,
    publishedAt: NOW,
    unpublishedAt: null,
    audiences: [
      {
        id: idFor(`pastoral-audience:${item.content_code}`),
        audienceType: 'all_members',
        organisationalUnitId: null,
      },
    ],
    media: [],
    translations: [],
    ministryTags: [],
    versions: [],
    ...audit(author.userAccountId),
  });
}

for (const item of source.announcements) {
  const announcementId = idFor(`announcement:${item.announcement_code}`);
  const author = byCode.get(item.author_user_code);
  const audience =
    item.audience === 'district_representatives'
      ? { audienceType: 'organisational_unit', organisationalUnitId: unitIds.DISTRICT }
      : { audienceType: 'all_members', organisationalUnitId: null };
  put(churchPath('announcements'), announcementId, {
    id: announcementId,
    churchId: CHURCH_ID,
    title: item.title,
    body: item.body,
    status: 'published',
    publishedAt: NOW,
    audiences: [
      {
        id: idFor(`announcement-audience:${item.announcement_code}`),
        announcementId,
        ...audience,
      },
    ],
    reads: [],
    ...audit(author.userAccountId),
  });
}

for (const item of source.community_posts) {
  const author = byCode.get(item.author_user_code);
  put(churchPath('member_posts'), idFor(`post:${item.post_code}`), {
    id: idFor(`post:${item.post_code}`),
    churchId: CHURCH_ID,
    personId: author.personId,
    body: item.body,
    audienceType: 'church',
    organisationalUnitId: null,
    status: 'published',
    declineReason: null,
    holdReason: null,
    publishedAt: NOW,
    editedAt: null,
    media: [],
    ...audit(author.userAccountId),
  });
}

for (const item of source.prayer_requests) {
  const requester = byCode.get(item.submitted_by_user_code);
  put(churchPath('member_service_requests'), idFor(`prayer:${item.request_code}`), {
    id: idFor(`prayer:${item.request_code}`),
    churchId: CHURCH_ID,
    serviceType: 'counselling',
    status: 'acknowledged',
    requesterPersonId: requester.personId,
    requesterUserId: requester.userAccountId,
    assigneePersonId: byCode.get('KC-0009').personId,
    assigneeUserId: byCode.get('KC-0009').userAccountId,
    organisationalUnitId: unitIds.PRAYER,
    title: item.title,
    body: item.description,
    memberNote: item.allow_public_name ? null : 'Name withheld by requester',
    preferredTiming: null,
    visitKind: null,
    letterPurpose: null,
    aidKind: null,
    amountMinor: null,
    currency: null,
    offeredSlots: [],
    selectedSlotId: null,
    scheduledStartsAt: null,
    scheduledEndsAt: null,
    linkedExpenseId: null,
    reviewerNote: 'Mapped from prayer request; prayer-team visibility.',
    reviewedByUserId: byCode.get('KC-0009').userAccountId,
    reviewedAt: NOW,
    departmentDecidedByUserId: null,
    departmentDecidedAt: null,
    ...audit(requester.userAccountId),
  });
}

put(churchPath('audit_events'), idFor('audit:seed'), {
  id: idFor('audit:seed'),
  churchId: CHURCH_ID,
  actorUserId: actorId,
  action: 'seed.kingdom_congress',
  entityType: 'church',
  entityId: CHURCH_ID,
  outcome: 'success',
  metadata: { source: 'kingdom-congress-demo' },
  createdAt: NOW,
});

const supportCaseId = idFor('support-case:content-inspection');
put('platform/support_cases', supportCaseId, {
  id: supportCaseId,
  churchId: CHURCH_ID,
  caseNumber: 'SEED-KC-0001',
  title: 'Demo fixture: content metadata inspection',
  description: 'Open a support session for this demo tenant and inspect the fixture content IDs.',
  status: 'open',
  priority: 'medium',
  severity: 'low',
  reporterUserId: actorId,
  assignedOperatorUserId: null,
  resolvedAt: null,
  ...audit(actorId),
});

const idMap = {
  churchId: CHURCH_ID,
  slug: source.organization.slug,
  roles: roleIds,
  units: unitIds,
  events: eventIds,
  media: mediaIds,
  supportCaseId,
  content: {
    pastoral: Object.fromEntries(source.pastoral_content.map((item) => [
      item.content_code, idFor(`pastoral:${item.content_code}`),
    ])),
    memberPosts: Object.fromEntries(source.community_posts.map((item) => [
      item.post_code, idFor(`post:${item.post_code}`),
    ])),
  },
  users: Object.fromEntries(
    users.map((user) => [
      user.user_code,
      {
        userAccountId: user.userAccountId,
        personId: user.personId,
        email: user.email,
        phoneE164: user.phoneE164,
      },
    ]),
  ),
};

const problems = [];
const documentKeys = new Set();
for (const doc of docs) {
  const key = `${doc.collectionPath}/${doc.documentId}`;
  if (documentKeys.has(key)) problems.push(`duplicate document ${key}`);
  documentKeys.add(key);
  if (doc.collectionPath === 'identity/credentials') {
    if (!/^twigga-scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(doc.fields.passwordHash)) {
      problems.push(`invalid fixture credential hash ${key}`);
    }
    if ('pin' in doc.fields || 'testPin' in doc.fields || 'password' in doc.fields) {
      problems.push(`plaintext credential field ${key}`);
    }
  }
  if (doc.collectionPath.startsWith('identity/') && !String(doc.fields.email).endsWith('@example.test')) {
    problems.push(`non-fixture email ${key}`);
  }
  if (doc.collectionPath.startsWith('churches/') &&
      (!doc.collectionPath.startsWith(`churches/${CHURCH_ID}/`) || doc.fields.churchId !== CHURCH_ID)) {
    problems.push(`tenant mismatch ${key}`);
  }
  if (doc.collectionPath.startsWith('platform/') &&
      (doc.collectionPath !== 'platform/support_cases' || doc.fields.churchId !== CHURCH_ID)) {
    problems.push(`unexpected platform write ${key}`);
  }
}
if (problems.length > 0) {
  throw new Error(problems.join('\n'));
}

mkdirSync(here, { recursive: true });
writeFileSync(join(here, 'documents.json'), JSON.stringify({ churchId: CHURCH_ID, count: docs.length, documents: docs }, null, 2));
writeFileSync(join(here, 'id-map.json'), JSON.stringify(idMap, null, 2));
writeFileSync(
  join(here, 'accounts.json'),
  JSON.stringify(
    {
      churchId: CHURCH_ID,
      slug: source.organization.slug,
      testPin: TEST_PIN,
      note: 'Local test PIN for these demo accounts only. Credential documents store scrypt hashes.',
      accounts,
    },
    null,
    2,
  ),
);
writeFileSync(
  join(here, 'validation.json'),
  JSON.stringify({ documentCount: docs.length, problems, ok: problems.length === 0 }, null, 2),
);
console.log(JSON.stringify({ churchId: CHURCH_ID, documents: docs.length, problems: problems.length }));
