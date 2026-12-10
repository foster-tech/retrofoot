type PasswordResetEmail = {
  recipient: string;
  resetUrl: string;
};

type EmailConfiguration = {
  apiKey?: string;
  from?: string;
};

export async function sendPasswordResetEmail(
  message: PasswordResetEmail,
  configuration: EmailConfiguration = {
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.AUTH_EMAIL_FROM,
  },
): Promise<void> {
  if (!configuration.apiKey || !configuration.from) {
    throw new Error(
      "RESEND_API_KEY and AUTH_EMAIL_FROM must be configured to send password reset emails.",
    );
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${configuration.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: configuration.from,
      to: [message.recipient],
      subject: "Redefinição de senha do RetroFoot",
      text: [
        "Recebemos uma solicitação para redefinir sua senha do RetroFoot.",
        "",
        `Acesse o link a seguir em até uma hora: ${message.resetUrl}`,
        "",
        "Se você não fez esta solicitação, ignore esta mensagem.",
      ].join("\n"),
    }),
  });

  if (!response.ok) {
    throw new Error(`Password reset email provider returned HTTP ${response.status}.`);
  }
}
