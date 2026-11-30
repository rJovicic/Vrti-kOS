/**
 * Central error code catalog (api-conventions §4, backlog D1-13).
 *
 * `errorCatalog` lists every code a client can receive — from Edge Functions, Server Actions, mapped PostgREST
 * errors and Auth flows — with its HTTP status. The user-facing text is always the i18n key `errors.<CODE>`
 * (`packages/i18n`), never server prose. `catalog.test.ts` scans the repository so a code used anywhere must exist
 * here and every code here must have a Croatian message.
 */
export const errorCatalog = {
  VALIDATION_FAILED: { status: 400 },
  /** Sign-in e-mail code wrong or expired (Auth verifyOtp). */
  CODE_INVALID: { status: 400 },
  /** TOTP code wrong (Auth MFA verify). */
  MFA_INVALID: { status: 400 },
  AUTH_REQUIRED: { status: 401 },
  /** Session ended or could not be refreshed; the app returns to sign-in (mobile shell, D1-10). */
  AUTH_SESSION_EXPIRED: { status: 401 },
  PERMISSION_DENIED: { status: 403 },
  NOT_FOUND: { status: 404 },
  METHOD_NOT_ALLOWED: { status: 405 },
  CONFLICT: { status: 409 },
  INVITATION_PENDING_EXISTS: { status: 409 },
  /** R-48: a suspended membership is lifted by reactivation, not by a new invitation. */
  MEMBERSHIP_SUSPENDED: { status: 409 },
  /** R-50: the kindergarten reached its invitation limit for the rolling hour. */
  INVITATION_LIMIT_REACHED: { status: 429 },
  /** D2-E (D-36): transfer/withdrawal dates and enrolment period changes never reach into the past. */
  EFFECTIVE_DATE_IN_PAST: { status: 400 },
  HISTORY_IMMUTABLE: { status: 409 },
  /** D2-E (D-35): nothing about a withdrawn child is valid after its last day; it is not transferred again. */
  CHILD_WITHDRAWN: { status: 409 },
  CHILD_NOT_ENROLLED: { status: 409 },
  TRANSFER_SAME_GROUP: { status: 409 },
  TRANSFER_ON_ENROLLMENT_START: { status: 409 },
  GROUP_ARCHIVED: { status: 409 },
  ENROLLMENT_OVERLAP: { status: 409 },
  WITHDRAWAL_HAS_FUTURE_RECORDS: { status: 409 },
  /** D-37: only records that start after today can be cancelled; a restricted link is not cancelled. */
  RECORD_ALREADY_EFFECTIVE: { status: 409 },
  CANCEL_RECORD_REFERENCED: { status: 409 },
  /** Q-T22: only a record that starts today can be cancelled the same day, once, and only without dependent events. */
  CANCEL_TODAY_ONLY: { status: 409 },
  RECORD_ALREADY_CANCELLED: { status: 409 },
  RECORD_HAS_DEPENDENTS: { status: 409 },
  /** D-41b: historical correction (reason code + note, past days only, no hiding of recorded events). */
  CORRECTION_NOTE_INVALID: { status: 400 },
  CORRECTION_PERIOD_INVALID: { status: 400 },
  CORRECTION_NAME_INVALID: { status: 400 },
  CORRECTION_NO_CHANGE: { status: 409 },
  CORRECTION_NOT_HISTORICAL: { status: 409 },
  CORRECTION_CONFLICTS: { status: 409 },
  CORRECTION_NAME_IN_USE: { status: 409 },
  CORRECTION_OUTSIDE_LINK: { status: 409 },
  CORRECTION_OVERLAP: { status: 409 },
  /** D2-F: the guardian record is ended or already attached to an account. */
  GUARDIAN_ALREADY_LINKED: { status: 409 },
  /** D3-A attendance: today only for educators; the order arrival → departure per day; undo within 10 s. */
  ATTENDANCE_TIME_INVALID: { status: 400 },
  ATTENDANCE_STATE_CONFLICT: { status: 409 },
  ATTENDANCE_UNDO_EXPIRED: { status: 409 },
  ATTENDANCE_ALREADY_VOIDED: { status: 409 },
  HANDOVER_INVALID: { status: 400 },
  PUSH_TOKEN_INVALID: { status: 400 },
  MESSAGE_WITHDRAW_EXPIRED: { status: 409 },
  MESSAGE_ALREADY_WITHDRAWN: { status: 409 },
  MESSAGE_CONTENT_INVALID: { status: 400 },
  DAILY_ENTRY_CONTENT_INVALID: { status: 400 },
  ANNOUNCEMENT_STATE_INVALID: { status: 409 },
  ANNOUNCEMENT_AUDIENCE_INVALID: { status: 400 },
  ANNOUNCEMENT_CONTENT_INVALID: { status: 400 },
  IDEMPOTENCY_KEY_REUSED: { status: 409 },
  /** D3-B absences: today or later, at most 30 days ahead and 30 days long; no overlap; cancel days not passed. */
  ABSENCE_DATES_INVALID: { status: 400 },
  ABSENCE_OVERLAP: { status: 409 },
  ABSENCE_ALREADY_CANCELLED: { status: 409 },
  ABSENCE_ALREADY_PAST: { status: 409 },
  RATE_LIMITED: { status: 429 },
  /** ADR-0020 (staging only): the address is not an existing synthetic seed account allowed for demo sign-in. */
  DEMO_SIGN_IN_REFUSED: { status: 403 },
  INTERNAL: { status: 500 },
} as const satisfies Record<string, { status: number }>;

export type ErrorCode = keyof typeof errorCatalog;
export const errorCodes = Object.keys(errorCatalog) as ErrorCode[];

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(errorCatalog, value);
}
export const errorStatus = (code: ErrorCode): number => errorCatalog[code].status;
export const errorMessageKey = (code: ErrorCode): `errors.${ErrorCode}` => `errors.${code}`;

/**
 * Exception names raised by the database (`raise exception '<NAME>'`) and the public code each one maps to.
 * Internal: only `exposedDbErrors` reach a client unchanged; everything else is generalised (SR-API-04).
 */
export const dbErrorCatalog = {
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  ONLY_ORG_ADMIN_MAY_INVITE_ORG_ADMIN: 'PERMISSION_DENIED',
  ONLY_ORG_ADMIN_MAY_CHANGE_ORG_ADMIN: 'PERMISSION_DENIED',
  INVITATION_ONLY_PENDING_CAN_BE_REVOKED: 'PERMISSION_DENIED',
  MEMBERSHIP_SELF_CHANGE_FORBIDDEN: 'PERMISSION_DENIED',
  MEMBERSHIP_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  MEMBERSHIP_ACK_IS_PERSONAL: 'PERMISSION_DENIED',
  TENANT_COLUMNS_IMMUTABLE: 'PERMISSION_DENIED',
  ASSIGNMENT_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  CHILD_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  ENROLLMENT_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  GUARDIAN_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  CHILD_GUARDIAN_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  RESTRICTION_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  PICKUP_IMMUTABLE_COLUMNS: 'PERMISSION_DENIED',
  AUDIT_APPEND_ONLY: 'PERMISSION_DENIED',
  PRIVACY_NOTICE_IMMUTABLE: 'PERMISSION_DENIED',
  PASSWORDS_DISABLED: 'PERMISSION_DENIED',
  EMAIL_NOT_VERIFIED: 'PERMISSION_DENIED',
  ASSIGNMENT_REQUIRES_EDUCATOR: 'VALIDATION_FAILED',
  SUBSTITUTE_REQUIRES_APPROVER: 'VALIDATION_FAILED',
  INVALID_ARGUMENTS: 'VALIDATION_FAILED',
  NOTICE_VERSION_MISMATCH: 'VALIDATION_FAILED',
  MEMBERSHIP_SUSPENDED: 'MEMBERSHIP_SUSPENDED',
  EFFECTIVE_DATE_IN_PAST: 'EFFECTIVE_DATE_IN_PAST',
  HISTORY_IMMUTABLE: 'HISTORY_IMMUTABLE',
  CHILD_WITHDRAWN: 'CHILD_WITHDRAWN',
  CHILD_NOT_ENROLLED: 'CHILD_NOT_ENROLLED',
  TRANSFER_SAME_GROUP: 'TRANSFER_SAME_GROUP',
  TRANSFER_ON_ENROLLMENT_START: 'TRANSFER_ON_ENROLLMENT_START',
  GROUP_ARCHIVED: 'GROUP_ARCHIVED',
  ENROLLMENT_OVERLAP: 'ENROLLMENT_OVERLAP',
  WITHDRAWAL_HAS_FUTURE_RECORDS: 'WITHDRAWAL_HAS_FUTURE_RECORDS',
  RECORD_ALREADY_EFFECTIVE: 'RECORD_ALREADY_EFFECTIVE',
  CANCEL_RECORD_REFERENCED: 'CANCEL_RECORD_REFERENCED',
  CANCEL_TODAY_ONLY: 'CANCEL_TODAY_ONLY',
  RECORD_ALREADY_CANCELLED: 'RECORD_ALREADY_CANCELLED',
  RECORD_HAS_DEPENDENTS: 'RECORD_HAS_DEPENDENTS',
  CORRECTION_NOTE_INVALID: 'CORRECTION_NOTE_INVALID',
  CORRECTION_PERIOD_INVALID: 'CORRECTION_PERIOD_INVALID',
  CORRECTION_NAME_INVALID: 'CORRECTION_NAME_INVALID',
  CORRECTION_NO_CHANGE: 'CORRECTION_NO_CHANGE',
  CORRECTION_NOT_HISTORICAL: 'CORRECTION_NOT_HISTORICAL',
  CORRECTION_CONFLICTS: 'CORRECTION_CONFLICTS',
  CORRECTION_NAME_IN_USE: 'CORRECTION_NAME_IN_USE',
  CORRECTION_OUTSIDE_LINK: 'CORRECTION_OUTSIDE_LINK',
  CORRECTION_OVERLAP: 'CORRECTION_OVERLAP',
  HISTORY_CORRECTION_IMMUTABLE: 'PERMISSION_DENIED',
  GUARDIAN_ALREADY_LINKED: 'GUARDIAN_ALREADY_LINKED',
  ATTENDANCE_APPEND_ONLY: 'PERMISSION_DENIED',
  ATTENDANCE_TIME_INVALID: 'ATTENDANCE_TIME_INVALID',
  ATTENDANCE_STATE_CONFLICT: 'ATTENDANCE_STATE_CONFLICT',
  ATTENDANCE_UNDO_EXPIRED: 'ATTENDANCE_UNDO_EXPIRED',
  ATTENDANCE_ALREADY_VOIDED: 'ATTENDANCE_ALREADY_VOIDED',
  HANDOVER_INVALID: 'HANDOVER_INVALID',
  PUSH_TOKEN_INVALID: 'PUSH_TOKEN_INVALID',
  MESSAGE_WITHDRAW_EXPIRED: 'MESSAGE_WITHDRAW_EXPIRED',
  MESSAGE_ALREADY_WITHDRAWN: 'MESSAGE_ALREADY_WITHDRAWN',
  MESSAGE_CONTENT_INVALID: 'MESSAGE_CONTENT_INVALID',
  DAILY_ENTRY_CONTENT_INVALID: 'DAILY_ENTRY_CONTENT_INVALID',
  ANNOUNCEMENT_STATE_INVALID: 'ANNOUNCEMENT_STATE_INVALID',
  ANNOUNCEMENT_AUDIENCE_INVALID: 'ANNOUNCEMENT_AUDIENCE_INVALID',
  ANNOUNCEMENT_CONTENT_INVALID: 'ANNOUNCEMENT_CONTENT_INVALID',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
  ABSENCE_DATES_INVALID: 'ABSENCE_DATES_INVALID',
  ABSENCE_OVERLAP: 'ABSENCE_OVERLAP',
  ABSENCE_ALREADY_CANCELLED: 'ABSENCE_ALREADY_CANCELLED',
  ABSENCE_ALREADY_PAST: 'ABSENCE_ALREADY_PAST',
} as const satisfies Record<string, ErrorCode>;
export type DbErrorName = keyof typeof dbErrorCatalog;

/** Database exceptions (errcode P0001) whose name is safe to show: raised only after authorization succeeded. */
export const exposedDbErrors = [
  'MEMBERSHIP_SUSPENDED',
  'EFFECTIVE_DATE_IN_PAST',
  'HISTORY_IMMUTABLE',
  'CHILD_WITHDRAWN',
  'CHILD_NOT_ENROLLED',
  'TRANSFER_SAME_GROUP',
  'TRANSFER_ON_ENROLLMENT_START',
  'GROUP_ARCHIVED',
  'ENROLLMENT_OVERLAP',
  'WITHDRAWAL_HAS_FUTURE_RECORDS',
  'RECORD_ALREADY_EFFECTIVE',
  'CANCEL_RECORD_REFERENCED',
  'CANCEL_TODAY_ONLY',
  'RECORD_ALREADY_CANCELLED',
  'RECORD_HAS_DEPENDENTS',
  'CORRECTION_NOTE_INVALID',
  'CORRECTION_PERIOD_INVALID',
  'CORRECTION_NAME_INVALID',
  'CORRECTION_NO_CHANGE',
  'CORRECTION_NOT_HISTORICAL',
  'CORRECTION_CONFLICTS',
  'CORRECTION_NAME_IN_USE',
  'CORRECTION_OUTSIDE_LINK',
  'CORRECTION_OVERLAP',
  'GUARDIAN_ALREADY_LINKED',
  'ATTENDANCE_TIME_INVALID',
  'ATTENDANCE_STATE_CONFLICT',
  'ATTENDANCE_UNDO_EXPIRED',
  'ATTENDANCE_ALREADY_VOIDED',
  'HANDOVER_INVALID',
  'PUSH_TOKEN_INVALID',
  'MESSAGE_WITHDRAW_EXPIRED',
  'MESSAGE_ALREADY_WITHDRAWN',
  'MESSAGE_CONTENT_INVALID',
  'DAILY_ENTRY_CONTENT_INVALID',
  'ANNOUNCEMENT_STATE_INVALID',
  'ANNOUNCEMENT_AUDIENCE_INVALID',
  'ANNOUNCEMENT_CONTENT_INVALID',
  'IDEMPOTENCY_KEY_REUSED',
  'ABSENCE_DATES_INVALID',
  'ABSENCE_OVERLAP',
  'ABSENCE_ALREADY_CANCELLED',
  'ABSENCE_ALREADY_PAST',
] as const satisfies readonly DbErrorName[];

export interface ApiError {
  code: ErrorCode;
  /** i18n key, never server prose. */
  message: `errors.${ErrorCode}`;
  correlationId?: string;
  fields?: Record<string, string>;
}

const envelope = (code: ErrorCode, correlationId?: string): ApiError =>
  correlationId ? { code, message: errorMessageKey(code), correlationId } : { code, message: errorMessageKey(code) };

type PgError = { code?: string; message?: string };

const exposedDbError = (err: PgError): ErrorCode | null =>
  err.code === 'P0001' && (exposedDbErrors as readonly string[]).includes(err.message ?? '')
    ? dbErrorCatalog[err.message as DbErrorName]
    : null;

/**
 * Maps a PostgREST/Postgres error to the public envelope. RLS denials and missing rows map to the
 * same NOT_FOUND response so existence is never revealed (SR-API-04).
 */
export function fromPostgrestError(err: PgError, correlationId?: string): ApiError {
  const exposed = exposedDbError(err);
  if (exposed) return envelope(exposed, correlationId);
  switch (err.code) {
    case '42501': // insufficient_privilege (RLS / grants / guards)
    case 'PGRST116': // no rows for single()
    case '23503': // foreign_key_violation — same response as not found
      return envelope('NOT_FOUND', correlationId);
    case '23505': // unique_violation
    case '23P01': // exclusion_violation
      return envelope('CONFLICT', correlationId);
    case '23514': // check_violation
    case '22P02': // invalid_text_representation
    case '22023': // invalid_parameter_value (INVALID_ARGUMENTS)
      return envelope('VALIDATION_FAILED', correlationId);
    default:
      return envelope('INTERNAL', correlationId);
  }
}

/**
 * invite-member: the invitation row is inserted as the caller (RLS + guard decide). The answer is the same for a
 * kindergarten that does not exist and one the caller may not manage (PERMISSION_DENIED); the specific codes are
 * only possible after the guard authorized the caller.
 * - 23505: one pending invitation per person, role and kindergarten;
 * - no error but no row returned: the guard skipped the insert because the limit was reached (R-50);
 * - P0001 MEMBERSHIP_SUSPENDED (R-48), P0001 GUARDIAN_ALREADY_LINKED (D2-F);
 * - 23503 for a guardian record of another kindergarten: PERMISSION_DENIED (no existence oracle).
 */
export function fromInvitationInsertError(err: PgError | null): ErrorCode {
  if (!err) return 'INVITATION_LIMIT_REACHED';
  if (err.code === '23505') return 'INVITATION_PENDING_EXISTS';
  return exposedDbError(err) ?? 'PERMISSION_DENIED';
}
