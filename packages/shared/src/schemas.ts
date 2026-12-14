import { z } from 'zod';
import { AVATARS, FORMS_OF_ADDRESS, LABEL_MAX_LENGTH, LANGUAGES, MAX_CHILDREN, NAME_MAX_LENGTH } from './index.ts';

const name = z.string().trim().min(1).max(NAME_MAX_LENGTH);
const label = z.string().trim().min(1).max(LABEL_MAX_LENGTH);

export const childInput = z.object({
  nickname: name,
  address: z.enum(FORMS_OF_ADDRESS),
  avatar: z.enum(AVATARS),
  language: z.enum(LANGUAGES),
  readingLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});
export type ChildInput = z.infer<typeof childInput>;

export const setupOptionsInput = z.object({ code: z.string().min(1).max(40), displayName: name });
export const invitationOptionsInput = z.object({ token: z.string().min(1).max(100), displayName: name.optional() });
export const flowVerifyInput = z.object({ flowId: z.string().min(1).max(100), response: z.unknown() });
export const invitationInput = z.object({ kind: z.enum(['parent', 'passkey']) });
export const pairingInput = z.object({ childIds: z.array(z.string().min(1).max(40)).min(1).max(MAX_CHILDREN), label });
export const pairingRedeemInput = z.object({ code: z.string().min(1).max(40) });

export type InvitationKind = z.infer<typeof invitationInput>['kind'];
