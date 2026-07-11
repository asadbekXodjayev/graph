import { describe, it, expect } from 'vitest';
import {
  RegisterDtoSchema,
  ErrorEnvelopeSchema,
  ErrorCode,
  CreateShareLinkDtoSchema,
  CreateProjectDtoSchema,
} from '../index';

describe('api-contracts', () => {
  it('normalizes email and enforces password length', () => {
    const parsed = RegisterDtoSchema.parse({ email: '  Alice@Example.COM ', password: 'password1' });
    expect(parsed.email).toBe('alice@example.com');
    expect(RegisterDtoSchema.safeParse({ email: 'a@b.co', password: 'short' }).success).toBe(false);
  });

  it('accepts a well-formed error envelope', () => {
    expect(
      ErrorEnvelopeSchema.safeParse({ code: ErrorCode.NotFound, message: 'x', requestId: 'r' }).success,
    ).toBe(true);
    expect(ErrorEnvelopeSchema.safeParse({ code: 'BOGUS', message: 'x', requestId: 'r' }).success).toBe(
      false,
    );
  });

  it('validates share scope + project creation', () => {
    expect(CreateShareLinkDtoSchema.safeParse({ scope: 'edit' }).success).toBe(true);
    expect(CreateShareLinkDtoSchema.safeParse({ scope: 'nope' }).success).toBe(false);
    expect(CreateProjectDtoSchema.safeParse({ title: 'T', pluginId: 'flowchart' }).success).toBe(true);
    expect(CreateProjectDtoSchema.safeParse({ title: '', pluginId: 'flowchart' }).success).toBe(false);
  });
});
