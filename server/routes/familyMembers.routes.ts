/**
 * Family member dietary profile routes (`/family-members`, `/family-members/:id`) with
 * allergy, restriction, health condition, `autoAdded` provenance, and notes fields.
 * Mounted on `apiRouter` in `server/routes/index.ts` and called by `src/services/api.ts`.
 * Depends on `requireAuth`, `server/db/store.ts`, `server/services/conditions.ts`, and `server/utils/sanitize.ts`.
 */
import { Router, type Response } from 'express';
import { db } from '../db/store.ts';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.ts';
import { getAllHealthConditions } from '../services/conditions.ts';
import type { FamilyMemberGender } from '../types.ts';
import {
  sanitizeAutoAddedRecord,
  sanitizeConditionIds,
  sanitizeOptionalNumber,
  sanitizeString,
  sanitizeStringArray,
} from '../utils/sanitize.ts';

export const familyMembersRouter = Router();

const VALID_CONDITION_ID_SET = new Set(getAllHealthConditions().map((c) => c.id));

export type ParsedMemberPayload =
  | {
      ok: true;
      data: {
        name: string;
        age: number | null;
        gender: FamilyMemberGender | null;
        avatarImage: string | null;
        allergies: string[];
        dietaryRestrictions: string[];
        foodsToAvoid: string[];
        nutritionalPreferences: string[];
        conditions: string[];
        autoAdded: Record<string, string[]>;
        notes: string;
        hasConditionsField: boolean;
        hasAutoAddedField: boolean;
        hasNotesField: boolean;
        hasGenderField: boolean;
        hasAvatarImageField: boolean;
      };
    }
  | { ok: false; statusCode: 400; error: string };

/**
 * Validates and sanitizes a family member create/update request body, rejecting missing
 * names, malformed condition arrays, or unknown condition IDs against `healthConditions.json`.
 *
 * @param rawBody - Untrusted request body object.
 * @returns Validated member fields or a 400 error descriptor.
 */
export function parseAndValidateMemberBody(rawBody: unknown): ParsedMemberPayload {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const name = sanitizeString(body.name, 80);
  if (!name || name.length < 1) {
    return { ok: false, statusCode: 400, error: 'Family member name is required.' };
  }

  const { valid: conditions, unknown, invalidFormat } = sanitizeConditionIds(
    body.conditions,
    VALID_CONDITION_ID_SET
  );
  if (invalidFormat) {
    return { ok: false, statusCode: 400, error: 'conditions must be an array of condition IDs.' };
  }
  if (unknown.length > 0) {
    return {
      ok: false,
      statusCode: 400,
      error: `Unknown health condition ID(s): ${unknown.join(', ')}`,
    };
  }

  const age = sanitizeOptionalNumber(body.age, 0, 130);
  const rawGender = body.gender;
  let gender: FamilyMemberGender | null = null;
  if (typeof rawGender === 'string' && rawGender.trim()) {
    const trimmedGender = rawGender.trim();
    if (
      trimmedGender !== 'female' &&
      trimmedGender !== 'male' &&
      trimmedGender !== 'other' &&
      trimmedGender !== 'prefer_not_to_say'
    ) {
      return { ok: false, statusCode: 400, error: 'gender must be a supported value.' };
    }
    gender = trimmedGender;
  } else if (rawGender !== undefined && rawGender !== null && typeof rawGender !== 'string') {
    return { ok: false, statusCode: 400, error: 'gender must be a supported value.' };
  }
  const rawAvatarImage = body.avatarImage;
  let avatarImage: string | null = null;
  if (rawAvatarImage !== undefined && rawAvatarImage !== null && rawAvatarImage !== '') {
    if (typeof rawAvatarImage !== 'string') {
      return {
        ok: false,
        statusCode: 400,
        error: 'avatarImage must be a JPEG, PNG, or WebP base64 data URL, or null.',
      };
    }
    if (rawAvatarImage.length > 150_000) {
      return { ok: false, statusCode: 400, error: 'avatarImage must not exceed 150,000 characters.' };
    }
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawAvatarImage)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'avatarImage must be a JPEG, PNG, or WebP base64 data URL, or null.',
      };
    }
    avatarImage = rawAvatarImage;
  } else if (rawAvatarImage !== undefined && rawAvatarImage !== null && typeof rawAvatarImage !== 'string') {
    return {
      ok: false,
      statusCode: 400,
      error: 'avatarImage must be a JPEG, PNG, or WebP base64 data URL, or null.',
    };
  }
  const allergies = sanitizeStringArray(body.allergies);
  const dietaryRestrictions = sanitizeStringArray(body.dietaryRestrictions);
  const foodsToAvoid = sanitizeStringArray(body.foodsToAvoid);
  const nutritionalPreferences = sanitizeStringArray(body.nutritionalPreferences);
  const autoAdded = sanitizeAutoAddedRecord(body.autoAdded, VALID_CONDITION_ID_SET);
  const notes = sanitizeString(body.notes, 300);

  return {
    ok: true,
    data: {
      name,
      age: age !== null ? Math.round(age) : null,
      gender,
      avatarImage,
      allergies,
      dietaryRestrictions,
      foodsToAvoid,
      nutritionalPreferences,
      conditions,
      autoAdded,
      notes,
      hasConditionsField: 'conditions' in body,
      hasAutoAddedField: 'autoAdded' in body,
      hasNotesField: 'notes' in body,
      hasGenderField: 'gender' in body,
      hasAvatarImageField: 'avatarImage' in body,
    },
  };
}

/**
 * GET /api/family-members — Protected route (`requireAuth`).
 */
familyMembersRouter.get('/family-members', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const familyId = typeof req.query.familyId === 'string' ? sanitizeString(req.query.familyId, 40) : undefined;
    const members = await db.familyMembers.listByUser(req.user!.userId, familyId);
    res.json({ members });
  } catch (err) {
    console.error('[FamCare] /family-members failed:', err);
    res.status(500).json({ error: 'Failed to load family member profiles.' });
  }
});

/**
 * POST /api/family-members — Protected route (`requireAuth`, family ownership checked).
 */
familyMembersRouter.post('/family-members', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const familyId = sanitizeString(req.body?.familyId, 40);
    const parsed = parseAndValidateMemberBody(req.body);
    if (parsed.ok === false) {
      res.status(parsed.statusCode).json({ error: parsed.error });
      return;
    }

    const ownedFamily = await db.families.findOwnedById(familyId, req.user!.userId);
    if (!ownedFamily) {
      res.status(403).json({ error: 'Invalid or unauthorized family group.' });
      return;
    }

    const member = await db.familyMembers.create({
      familyId: ownedFamily.id,
      userId: req.user!.userId,
      name: parsed.data.name,
      age: parsed.data.age,
      gender: parsed.data.gender,
      avatarImage: parsed.data.avatarImage,
      allergies: parsed.data.allergies,
      dietaryRestrictions: parsed.data.dietaryRestrictions,
      foodsToAvoid: parsed.data.foodsToAvoid,
      nutritionalPreferences: parsed.data.nutritionalPreferences,
      conditions: parsed.data.conditions,
      autoAdded: parsed.data.autoAdded,
      notes: parsed.data.notes,
    });

    res.status(201).json({ member });
  } catch (err) {
    console.error('[FamCare] /family-members failed:', err);
    res.status(500).json({ error: 'Failed to add family member.' });
  }
});

/**
 * PUT /api/family-members/:id — Protected route (`requireAuth`, ownership checked).
 */
familyMembersRouter.put('/family-members/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const parsed = parseAndValidateMemberBody(req.body);
    if (parsed.ok === false) {
      res.status(parsed.statusCode).json({ error: parsed.error });
      return;
    }

    const updates = {
      name: parsed.data.name,
      age: parsed.data.age,
      ...(parsed.data.hasGenderField ? { gender: parsed.data.gender } : {}),
      ...(parsed.data.hasAvatarImageField ? { avatarImage: parsed.data.avatarImage } : {}),
      allergies: parsed.data.allergies,
      dietaryRestrictions: parsed.data.dietaryRestrictions,
      foodsToAvoid: parsed.data.foodsToAvoid,
      nutritionalPreferences: parsed.data.nutritionalPreferences,
      ...(parsed.data.hasConditionsField ? { conditions: parsed.data.conditions } : {}),
      ...(parsed.data.hasAutoAddedField ? { autoAdded: parsed.data.autoAdded } : {}),
      ...(parsed.data.hasNotesField ? { notes: parsed.data.notes } : {}),
    };

    const updated = await db.familyMembers.updateOwned(req.params.id, req.user!.userId, updates);
    if (!updated) {
      res.status(404).json({ error: 'Family member profile not found.' });
      return;
    }

    res.json({ member: updated });
  } catch (err) {
    console.error('[FamCare] /family-members/:id failed:', err);
    res.status(500).json({ error: 'Failed to update family member profile.' });
  }
});

/**
 * DELETE /api/family-members/:id — Protected route (`requireAuth`, ownership checked).
 */
familyMembersRouter.delete('/family-members/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const deleted = await db.familyMembers.deleteOwned(req.params.id, req.user!.userId);
    if (!deleted) {
      res.status(404).json({ error: 'Family member profile not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[FamCare] /family-members/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete family member profile.' });
  }
});
