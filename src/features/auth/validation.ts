import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email("Informe um e-mail válido.")
      .max(320, "O e-mail deve ter no máximo 320 caracteres."),
  );

const passwordSchema = z
  .string()
  .min(10, "A senha deve ter pelo menos 10 caracteres.")
  .max(128, "A senha deve ter no máximo 128 caracteres.");

export const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome de treinador deve ter pelo menos 2 caracteres.")
    .max(120, "O nome de treinador deve ter no máximo 120 caracteres."),
  email: emailSchema,
  password: passwordSchema,
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe sua senha.").max(128),
});

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: "As senhas não coincidem.",
    path: ["passwordConfirmation"],
  });

export function validateTrainerName(name: unknown): string | null {
  const result = signUpSchema.shape.name.safeParse(name);
  return result.success ? null : result.error.issues[0]?.message ?? "Nome inválido.";
}
