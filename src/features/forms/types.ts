export const formDraftTypes = [
  "VENUE_CREATE",
  "VENUE_EDIT",
  "EVENT_CREATE",
  "EVENT_EDIT",
  "PARTNER_EVENT_CREATE",
  "PARTNER_EVENT_EDIT",
  "BRAND_CREATE",
  "BRAND_EDIT",
  "SOURCE_CREATE",
  "SOURCE_EDIT",
] as const;

export type FormDraftTypeValue = (typeof formDraftTypes)[number];

export type FieldErrors = Record<string, string[]>;

export type FormActionResult<T = unknown> =
  | { success: true; data: T }
  | {
      success: false;
      fieldErrors: FieldErrors;
      formErrors: string[];
      submittedValues?: Record<string, unknown>;
    };

export type DraftSnapshot = {
  id: string;
  payload: Record<string, unknown>;
  version: number;
  updatedAt: string;
  expiresAt: string;
};

export type DraftSaveResult =
  | { success: true; draft: DraftSnapshot }
  | { success: false; reason: "CONFLICT"; serverDraft: DraftSnapshot }
  | { success: false; reason: "UNAVAILABLE"; message: string };
