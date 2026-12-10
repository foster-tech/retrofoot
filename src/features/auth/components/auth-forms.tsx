"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { authClient } from "@/infrastructure/auth/client";

import {
  requestPasswordResetSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "../validation";

import styles from "./auth-forms.module.css";

type Feedback = {
  error?: string;
  success?: string;
};

function firstValidationError(error: {
  issues: Array<{ message: string }>;
}): string {
  return error.issues[0]?.message ?? "Revise os dados informados.";
}

function Field({
  autoComplete,
  label,
  minLength,
  name,
  type = "text",
}: {
  autoComplete: string;
  label: string;
  minLength?: number;
  name: string;
  type?: "email" | "password" | "text";
}) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        autoComplete={autoComplete}
        minLength={minLength}
        name={name}
        required
        type={type}
      />
    </label>
  );
}

function FormFeedback({ feedback }: { feedback: Feedback }) {
  if (feedback.error) {
    return (
      <p className={styles.error} role="alert">
        {feedback.error}
      </p>
    );
  }

  if (feedback.success) {
    return (
      <p className={styles.success} role="status">
        {feedback.success}
      </p>
    );
  }

  return null;
}

export function SignUpForm() {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = signUpSchema.safeParse({
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
    });

    if (!result.success) {
      setFeedback({ error: firstValidationError(result.error) });
      return;
    }

    setPending(true);
    setFeedback({});
    const response = await authClient.signUp.email({
      ...result.data,
      callbackURL: "/conta",
    });
    setPending(false);

    if (response.error) {
      setFeedback({ error: "Não foi possível criar a conta com esses dados." });
      return;
    }

    router.replace("/conta");
    router.refresh();
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field autoComplete="name" label="Nome de treinador" name="name" />
      <Field autoComplete="email" label="E-mail" name="email" type="email" />
      <Field
        autoComplete="new-password"
        label="Senha (mínimo de 10 caracteres)"
        minLength={10}
        name="password"
        type="password"
      />
      <FormFeedback feedback={feedback} />
      <button disabled={pending} type="submit">
        {pending ? "Criando..." : "Criar conta"}
      </button>
      <p className={styles.alternative}>
        Já tem conta? <Link href="/entrar">Entrar</Link>
      </p>
    </form>
  );
}

export function SignInForm({ passwordWasReset = false }: { passwordWasReset?: boolean }) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback>(
    passwordWasReset ? { success: "Senha redefinida. Entre novamente." } : {},
  );
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = signInSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });

    if (!result.success) {
      setFeedback({ error: firstValidationError(result.error) });
      return;
    }

    setPending(true);
    setFeedback({});
    const response = await authClient.signIn.email({
      ...result.data,
      callbackURL: "/conta",
      rememberMe: true,
    });
    setPending(false);

    if (response.error) {
      setFeedback({ error: "E-mail ou senha inválidos." });
      return;
    }

    router.replace("/conta");
    router.refresh();
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field autoComplete="email" label="E-mail" name="email" type="email" />
      <Field
        autoComplete="current-password"
        label="Senha"
        name="password"
        type="password"
      />
      <FormFeedback feedback={feedback} />
      <button disabled={pending} type="submit">
        {pending ? "Entrando..." : "Entrar"}
      </button>
      <p className={styles.alternative}>
        <Link href="/recuperar-acesso">Esqueci minha senha</Link>
      </p>
      <p className={styles.alternative}>
        Ainda não tem conta? <Link href="/cadastro">Criar conta</Link>
      </p>
    </form>
  );
}

export function RequestPasswordResetForm() {
  const [feedback, setFeedback] = useState<Feedback>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = requestPasswordResetSchema.safeParse({
      email: form.get("email"),
    });

    if (!result.success) {
      setFeedback({ error: firstValidationError(result.error) });
      return;
    }

    setPending(true);
    setFeedback({});
    const response = await authClient.requestPasswordReset({
      email: result.data.email,
      redirectTo: "/redefinir-senha",
    });
    setPending(false);

    if (response.error) {
      setFeedback({ error: "Não foi possível iniciar a recuperação agora." });
      return;
    }

    setFeedback({
      success:
        "Se o e-mail estiver cadastrado, você receberá um link válido por uma hora.",
    });
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field autoComplete="email" label="E-mail" name="email" type="email" />
      <FormFeedback feedback={feedback} />
      <button disabled={pending} type="submit">
        {pending ? "Enviando..." : "Enviar link de recuperação"}
      </button>
      <p className={styles.alternative}>
        <Link href="/entrar">Voltar para o login</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback>({});
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = resetPasswordSchema.safeParse({
      password: form.get("password"),
      passwordConfirmation: form.get("passwordConfirmation"),
    });

    if (!result.success) {
      setFeedback({ error: firstValidationError(result.error) });
      return;
    }

    setPending(true);
    setFeedback({});
    const response = await authClient.resetPassword({
      newPassword: result.data.password,
      token,
    });
    setPending(false);

    if (response.error) {
      setFeedback({ error: "O link é inválido ou expirou. Solicite um novo." });
      return;
    }

    router.replace("/entrar?reset=success");
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field
        autoComplete="new-password"
        label="Nova senha"
        minLength={10}
        name="password"
        type="password"
      />
      <Field
        autoComplete="new-password"
        label="Confirmar nova senha"
        minLength={10}
        name="passwordConfirmation"
        type="password"
      />
      <FormFeedback feedback={feedback} />
      <button disabled={pending} type="submit">
        {pending ? "Redefinindo..." : "Redefinir senha"}
      </button>
    </form>
  );
}

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.replace("/entrar");
    router.refresh();
  }

  return (
    <button className={styles.signOut} disabled={pending} onClick={signOut} type="button">
      {pending ? "Saindo..." : "Sair"}
    </button>
  );
}
