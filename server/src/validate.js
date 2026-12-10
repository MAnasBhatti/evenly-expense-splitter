import { z } from 'zod';

export const toMinor = (rupees) => Math.round(Number(rupees) * 100);

export const schemas = {
  register: z.object({
    name: z.string().trim().min(2, 'Name is too short').max(60),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  }),
  login: z.object({
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    password: z.string().min(1, 'Enter your password'),
  }),
  group: z.object({
    name: z.string().trim().min(1, 'Give your group a name').max(60),
    emoji: z.string().trim().max(8).optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
  }),
  addMember: z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') }),
  expense: z.object({
    description: z.string().trim().min(1, 'Add a description').max(120),
    amount: z.coerce.number().positive('Amount must be more than 0').max(100_000_000),
    paidBy: z.coerce.number().int(),
    category: z.enum(['food', 'rent', 'travel', 'utilities', 'groceries', 'shopping', 'fun', 'other']).default('other'),
    splitType: z.enum(['equal', 'exact', 'percent']),
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    participants: z.array(z.object({
      userId: z.coerce.number().int(),
      value: z.coerce.number().min(0).optional(),
    })).min(1, 'Pick at least one person'),
  }),
  settlement: z.object({
    fromUser: z.coerce.number().int().optional(),
    toUser: z.coerce.number().int(),
    amount: z.coerce.number().positive('Amount must be more than 0').max(100_000_000),
    note: z.string().trim().max(140).optional(),
  }),
};

export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const err = new Error(result.error.issues[0]?.message || 'Invalid input');
    err.status = 400;
    throw err;
  }
  return result.data;
}
