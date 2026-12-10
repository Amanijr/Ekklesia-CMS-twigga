/**
 * Best-effort email for church registration verify / admin invite.
 * Uses AUTH_SMTP_* when configured; otherwise logs a non-secret notice.
 */

async function sendPlainEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { sendTransactionalEmail } = await import('@/platform/notify/mail');
  const result = await sendTransactionalEmail(input);
  if (result.ok) return { ok: true };
  if (
    result.error === 'smtp_not_configured' ||
    result.error === 'sendly_not_configured'
  ) {
    console.info(
      `[registration-mail] email not configured; skip send to ${input.to.slice(0, 3)}… subject=${input.subject}`,
    );
  }
  return { ok: false, error: result.error };
}

export async function sendRegistrationVerifyEmail(input: {
  to: string;
  verifyUrl: string;
  churchName: string;
}): Promise<void> {
  const result = await sendPlainEmail({
    to: input.to,
    subject: `Verify your church registration — ${input.churchName}`,
    text: [
      `Thank you for applying to register ${input.churchName} on Ekklesia.`,
      '',
      'Confirm your email by opening this link:',
      input.verifyUrl,
      '',
      'If you did not submit this application, you can ignore this message.',
    ].join('\n'),
  });
  if (!result.ok && process.env.NODE_ENV !== 'production') {
    console.info(
      `[registration-mail:dev] verify URL for ${input.to}: ${input.verifyUrl}`,
    );
  }
}

export async function sendAdminInviteEmail(input: {
  to: string;
  inviteUrl: string;
  churchName: string;
}): Promise<void> {
  const result = await sendPlainEmail({
    to: input.to,
    subject: `Activate your church on Ekklesia — ${input.churchName}`,
    text: [
      `Your church ${input.churchName} has been approved and provisioned.`,
      '',
      'Set your administrator PIN and activate the tenant:',
      input.inviteUrl,
      '',
      'This link expires in 7 days.',
    ].join('\n'),
  });
  if (!result.ok && process.env.NODE_ENV !== 'production') {
    console.info(
      `[registration-mail:dev] invite URL for ${input.to}: ${input.inviteUrl}`,
    );
  }
}
